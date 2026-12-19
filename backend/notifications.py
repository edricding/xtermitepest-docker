"""In-app notifications: transactional events, private inbox queries and scheduled checks."""
import argparse
import json
import math
import os
import re
import sys
import time
from datetime import date, datetime, time as clock_time, timedelta, timezone
from zoneinfo import ZoneInfo

from flask import abort

ADELAIDE = ZoneInfo('Australia/Adelaide')
KINDS = ('ops.recovered', 'service.assigned', 'inspection.signed', 'followup.required', 'invoice.overdue', 'stock.low','contact.new','ops.server','ops.backup','ops.disk')
ACTIONABLE_KINDS = ('followup.required', 'invoice.overdue', 'stock.low','contact.new','ops.server','ops.backup','ops.disk')
KIND_SQL = "('ops.recovered','service.assigned','inspection.signed','followup.required','invoice.overdue','stock.low','contact.new','ops.server','ops.backup','ops.disk')"
SERVICE_KIND_SQL = "('service.assigned','inspection.signed','followup.required')"
LOCK_NAME = 'xt-notifications'


def adelaide_today():
    return datetime.now(ADELAIDE).date()


def _iso(value):
    if not value:
        return None
    if value.tzinfo:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)
    return value.isoformat(timespec='seconds') + 'Z'


def _json(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(',', ':'))


def _short_plan(value):
    text = ' '.join((value or '').split())
    return text if len(text) <= 240 else text[:239].rstrip() + '…'


def _insert(cur, user_id, kind, event_key, subject_id, payload, update_pending=False):
    """Insert one per-user event. A duplicate never resets read/resolved state."""
    if update_pending:
        cur.execute('SELECT id FROM notifications WHERE user_id=%s AND event_key=%s', (user_id, event_key))
        row = cur.fetchone()
        if row:
            cur.execute("""UPDATE notifications SET payload=%s
                           WHERE id=%s AND resolved_at IS NULL""", (payload, row[0]))
            return 0
    cur.execute("""INSERT INTO notifications(user_id,event_key,kind,subject_id,payload,created_at)
                   VALUES(%s,%s,%s,%s,%s,UTC_TIMESTAMP())
                   ON DUPLICATE KEY UPDATE id=id""",
                (user_id, event_key, kind, subject_id, payload))
    return 1 if cur.rowcount else 0


def _active_admins(cur):
    cur.execute("""SELECT id FROM users WHERE active=1 AND role='admin'
                   AND password_hash IS NOT NULL ORDER BY id""")
    return [row[0] for row in cur.fetchall()]


def _service_recipients(cur, technician_id):
    recipients = set(_active_admins(cur))
    if technician_id:
        cur.execute("""SELECT id FROM users WHERE id=%s AND active=1
                       AND role IN ('admin','staff') AND password_hash IS NOT NULL""",
                    (technician_id,))
        row = cur.fetchone()
        if row:
            recipients.add(row[0])
    return sorted(recipients)


def resolve_subject(cur, kind, subject_id):
    """Resolve pending reminders and make them read; historical payload stays."""
    cur.execute("""UPDATE notifications
                   SET resolved_at=UTC_TIMESTAMP(), read_at=COALESCE(read_at,UTC_TIMESTAMP())
                   WHERE kind=%s AND subject_id=%s AND resolved_at IS NULL""",
                (kind, subject_id))
    return cur.rowcount


def revoke_service_access(cur, user_id, service_id):
    """Remove service notices from a technician who no longer has access."""
    if not user_id:
        return 0
    cur.execute("""DELETE FROM notifications WHERE user_id=%s AND subject_id=%s
                   AND kind IN """ + SERVICE_KIND_SQL, (user_id, service_id))
    return cur.rowcount


def service_assigned(cur, service_id, actor_id, initial, version):
    cur.execute("""SELECT s.technician_id,s.code,c.name,s.appointment,s.pest
                   FROM services s JOIN customers c ON c.id=s.customer_id WHERE s.id=%s""",
                (service_id,))
    row = cur.fetchone()
    if not row or not row[0]:
        return 0
    technician_id, code, customer_name, appointment, pest = row
    if initial and technician_id == actor_id:
        return 0
    payload = _json(dict(serviceId=service_id, code=code, customerName=customer_name,
                         day=appointment.strftime('%Y-%m-%d'), time=appointment.strftime('%H:%M'), pest=pest))
    return _insert(cur, technician_id, 'service.assigned',
                   f'service.assigned:{service_id}:{version}', service_id, payload)


def inspection_signed(cur, service_id, inspection_id):
    cur.execute("""SELECT s.technician_id,s.code,c.name,a.signed_at,i.quote_cents
                   FROM inspections i JOIN approvals a ON a.inspection_id=i.id
                   JOIN services s ON s.id=i.service_id JOIN customers c ON c.id=s.customer_id
                   WHERE i.id=%s AND i.service_id=%s""", (inspection_id, service_id))
    row = cur.fetchone()
    if not row:
        return 0
    technician_id, code, customer_name, signed_at, quote_cents = row
    payload = _json(dict(serviceId=service_id, code=code, customerName=customer_name,
                         signedAt=_iso(signed_at), quoteCents=int(quote_cents or 0)))
    event_key = f'inspection.signed:{inspection_id}'
    inserted = 0
    for user_id in _service_recipients(cur, technician_id):
        inserted += _insert(cur, user_id, 'inspection.signed', event_key, service_id, payload)
    return inserted


def sync_service_followup(cur, service_id):
    """Align pending follow-up reminders with the current outcome and assignment.

    Called after a review update, after a child is created and by the periodic
    check. Pending copies share one cycle version, so text edits only refresh
    their payload. Once none remain, the next entry into follow-up increments
    the version and produces new event keys.
    """
    cur.execute('SELECT id FROM services WHERE id=%s FOR UPDATE', (service_id,))
    if not cur.fetchone():
        return 0
    cur.execute("""SELECT s.code,c.name,s.technician_id,s.followup_version,s.stage,
                          f.outcome,f.next_steps
                   FROM services s JOIN customers c ON c.id=s.customer_id
                   LEFT JOIN final_reviews f ON f.service_id=s.id WHERE s.id=%s""", (service_id,))
    row = cur.fetchone()
    if not row:
        return 0
    code, customer_name, technician_id, version, stage, outcome, next_steps = row
    version = int(version or 0)
    cur.execute('SELECT id FROM services WHERE parent_id=%s LIMIT 1', (service_id,))
    has_child = cur.fetchone() is not None
    eligible = stage in ('followup', 'revisit') and outcome in ('followup', 'revisit') and not has_child
    if not eligible:
        resolve_subject(cur, 'followup.required', service_id)
        return 0
    cur.execute("""SELECT id FROM notifications WHERE kind='followup.required'
                   AND subject_id=%s AND resolved_at IS NULL FOR UPDATE""", (service_id,))
    pending = bool(cur.fetchall())
    if version < 1:
        version = 1
        cur.execute('UPDATE services SET followup_version=%s WHERE id=%s', (version, service_id))
    elif not pending:
        version += 1
        cur.execute('UPDATE services SET followup_version=%s WHERE id=%s', (version, service_id))
    cur.execute("""SELECT pest FROM services WHERE id=%s""", (service_id,))
    pest = cur.fetchone()[0]
    payload = _json(dict(serviceId=service_id, code=code, customerName=customer_name,
                         pest=pest, plan=_short_plan(next_steps)))
    event_key = f'followup.required:{service_id}:{version}'
    if pending:
        cur.execute("""UPDATE notifications SET payload=%s WHERE kind='followup.required'
                       AND subject_id=%s AND resolved_at IS NULL""", (payload, service_id))
    inserted = 0
    for user_id in _service_recipients(cur, technician_id):
        inserted += _insert(cur, user_id, 'followup.required', event_key, service_id, payload)
    return inserted


def sync_product(cur, product_id):
    """Raise, refresh or resolve the low-stock alert for one product."""
    cur.execute("""SELECT name,brand,unit,quantity,low_stock_threshold,archived,
                          category,low_stock_version FROM products WHERE id=%s FOR UPDATE""",
                (product_id,))
    row = cur.fetchone()
    if not row:
        return 0
    name, brand, unit, quantity, threshold, archived, category, version = row
    quantity = int(quantity or 0)
    version = int(version or 0)
    cur.execute("""SELECT id FROM notifications WHERE kind='stock.low'
                   AND subject_id=%s AND resolved_at IS NULL FOR UPDATE""", (product_id,))
    pending = bool(cur.fetchall())
    low = category == 'consumable' and not archived and threshold is not None and quantity <= int(threshold)
    if not low:
        if pending:
            resolve_subject(cur, 'stock.low', product_id)
        return 0
    if not pending:
        version += 1
        cur.execute('UPDATE products SET low_stock_version=%s WHERE id=%s', (version, product_id))
    elif version < 1:
        version = 1
        cur.execute('UPDATE products SET low_stock_version=%s WHERE id=%s', (version, product_id))
    payload = _json(dict(productId=product_id, name=name or '', brand=brand or '', unit=unit or '',
                         qty=quantity, threshold=int(threshold)))
    event_key = f'stock.low:{product_id}:{version}'
    if pending:
        cur.execute("""UPDATE notifications SET payload=%s WHERE kind='stock.low'
                       AND subject_id=%s AND resolved_at IS NULL""", (payload, product_id))
    inserted = 0
    for user_id in _active_admins(cur):
        inserted += _insert(cur, user_id, 'stock.low', event_key, product_id, payload)
    return inserted


def sync_overdue(cur, today=None):
    """Create/refresh overdue reminders and resolve invoices that are no longer overdue."""
    today = today or adelaide_today()
    cur.execute("""SELECT i.id FROM invoices i
                   WHERE (i.status='open' AND COALESCE(i.paid_cents,0)<COALESCE(i.total_cents,0)
                          AND i.due_at IS NOT NULL AND i.due_at<%s)
                      OR EXISTS(SELECT 1 FROM notifications n WHERE n.subject_id=i.id
                                AND n.kind='invoice.overdue' AND n.resolved_at IS NULL)
                   ORDER BY i.id""", (today.isoformat(),))
    invoice_ids = [row[0] for row in cur.fetchall()]
    admins = _active_admins(cur)
    inserted = 0
    for invoice_id in invoice_ids:
        cur.execute('SELECT id FROM invoices WHERE id=%s FOR UPDATE', (invoice_id,))
        if not cur.fetchone():
            continue
        cur.execute("""SELECT i.id,i.number,i.service_id,i.status,i.total_cents,i.paid_cents,
                              i.due_at,s.code,c.name
                       FROM invoices i JOIN services s ON s.id=i.service_id
                       JOIN customers c ON c.id=s.customer_id WHERE i.id=%s""", (invoice_id,))
        row = cur.fetchone()
        if not row:
            continue
        _, number, service_id, status, total, paid, due_at, code, customer_name = row
        outstanding = int(total or 0) - int(paid or 0)
        overdue = status == 'open' and outstanding > 0 and due_at is not None and due_at.date() < today
        if not overdue:
            resolve_subject(cur, 'invoice.overdue', invoice_id)
            continue
        payload = _json(dict(invoiceId=invoice_id, invoiceNo=number, serviceId=service_id,
                             serviceCode=code, customerName=customer_name,
                             outstandingCents=outstanding, dueDate=due_at.date().isoformat()))
        event_key = f'invoice.overdue:{invoice_id}'
        for user_id in admins:
            inserted += _insert(cur, user_id, 'invoice.overdue', event_key, invoice_id, payload, update_pending=True)
    return inserted


def sync_low_stock(cur):
    cur.execute("""SELECT id FROM products WHERE archived=0 AND category='consumable'
                   AND low_stock_threshold IS NOT NULL AND quantity<=low_stock_threshold
                   UNION
                   SELECT subject_id FROM notifications WHERE kind='stock.low'
                   AND resolved_at IS NULL AND subject_id IS NOT NULL""")
    product_ids = sorted(row[0] for row in cur.fetchall())
    inserted = 0
    for product_id in product_ids:
        cur.execute('SELECT id FROM products WHERE id=%s FOR UPDATE', (product_id,))
        if cur.fetchone():
            inserted += sync_product(cur, product_id)
        else:
            resolve_subject(cur, 'stock.low', product_id)
    return inserted


def sync_followups(cur):
    cur.execute("""SELECT s.id FROM services s
                   LEFT JOIN final_reviews f ON f.service_id=s.id
                   WHERE s.stage IN ('followup','revisit') AND f.outcome IN ('followup','revisit')
                     AND NOT EXISTS(SELECT 1 FROM services child WHERE child.parent_id=s.id)
                   UNION
                   SELECT subject_id FROM notifications WHERE kind='followup.required'
                   AND resolved_at IS NULL AND subject_id IS NOT NULL""")
    service_ids = sorted(row[0] for row in cur.fetchall())
    inserted = 0
    for service_id in service_ids:
        cur.execute('SELECT id FROM services WHERE id=%s FOR UPDATE', (service_id,))
        if cur.fetchone():
            inserted += sync_service_followup(cur, service_id)
        else:
            resolve_subject(cur, 'followup.required', service_id)
    return inserted


def _visible(uid, role):
    sql = (f"n.user_id=%s AND n.kind IN {KIND_SQL} AND ("
           f"%s='admin' OR (n.kind IN {SERVICE_KIND_SQL} AND EXISTS ("
           "SELECT 1 FROM services visible_service WHERE visible_service.id=n.subject_id "
           "AND visible_service.technician_id=%s)))")
    return sql, (uid, role, uid)


def _serialize(row, today):
    notification_id, kind, payload, created_at, read_at, resolved_at = row
    try:
        payload = json.loads(payload) if isinstance(payload, (str, bytes, bytearray)) else payload
    except (TypeError, ValueError):
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    state = 'resolved' if resolved_at else ('pending' if kind in ACTIONABLE_KINDS else 'info')
    item = dict(id=int(notification_id), type=kind, payload=payload,
                createdAt=_iso(created_at), readAt=_iso(read_at), resolvedAt=_iso(resolved_at),
                unread=read_at is None, state=state)
    if kind == 'invoice.overdue':
        try:
            due = date.fromisoformat(str(payload.get('dueDate', '')))
            item['overdueDays'] = max(0, (today - due).days)
        except ValueError:
            item['overdueDays'] = 0
    return item


def _unread_count(cur, uid, role):
    where, params = _visible(uid, role)
    cur.execute(f"""SELECT COUNT(*) FROM notifications n WHERE {where}
                    AND n.resolved_at IS NULL AND n.read_at IS NULL""", params)
    return int(cur.fetchone()[0])


def summary(cur, uid, role):
    today = adelaide_today()
    where, params = _visible(uid, role)
    cur.execute(f"""SELECT n.id,n.kind,n.payload,n.created_at,n.read_at,n.resolved_at
                    FROM notifications n WHERE {where} AND n.resolved_at IS NULL
                    ORDER BY n.created_at DESC,n.id DESC LIMIT 5""", params)
    rows = cur.fetchall()
    return dict(unread=_unread_count(cur, uid, role),
                recent=[_serialize(row, today) for row in rows])


def _search_clause():
    fields = ('code', 'customerName', 'invoiceNo', 'serviceCode', 'brand', 'name', 'pest', 'plan', 'dueDate')
    parts = ["COALESCE(n.kind,'')"]
    parts += [f"COALESCE(JSON_UNQUOTE(JSON_EXTRACT(n.payload,'$.{field}')),'')" for field in fields]
    return "LOCATE(LOWER(%s),LOWER(CONCAT_WS(' '," + ','.join(parts) + ")))>0"


def list_notifications(cur, uid, role, args):
    where, params = _visible(uid, role)
    query = (args.get('q') or '').strip()
    if len(query) > 100:
        abort(400)
    if query:
        where += ' AND ' + _search_clause()
        params += (query,)
    types_arg = (args.get('types') or '').strip()
    if types_arg:
        types = list(dict.fromkeys(part.strip() for part in types_arg.split(',') if part.strip()))
        if not types or any(kind not in KINDS for kind in types):
            abort(400)
        where += ' AND n.kind IN (' + ','.join(['%s'] * len(types)) + ')'
        params += tuple(types)
    read_state = (args.get('read') or 'all').strip()
    if read_state == 'unread':
        where += ' AND n.read_at IS NULL'
    elif read_state == 'read':
        where += ' AND n.read_at IS NOT NULL'
    elif read_state != 'all':
        abort(400)
    status = (args.get('state') or 'all').strip()
    if status == 'pending':
        where += " AND n.resolved_at IS NULL AND n.kind IN ('followup.required','invoice.overdue','stock.low','contact.new','ops.server','ops.backup','ops.disk')"
    elif status == 'resolved':
        where += ' AND n.resolved_at IS NOT NULL'
    elif status == 'info':
        where += " AND n.resolved_at IS NULL AND n.kind IN ('service.assigned','inspection.signed','ops.recovered')"
    elif status != 'all':
        abort(400)
    limits = {}
    for key in ('from', 'to'):
        value = (args.get(key) or '').strip()
        if value:
            if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
                abort(400)
            try:
                limits[key] = date.fromisoformat(value)
            except ValueError:
                abort(400)
    if limits.get('from') and limits.get('to') and limits['from'] > limits['to']:
        abort(400)
    for key, operator in (('from', '>='), ('to', '<')):
        if key in limits:
            if limits[key].year < 1000 or (key == 'to' and limits[key] == date.max):
                abort(400)
            day = limits[key] + timedelta(days=1) if key == 'to' else limits[key]
            local = datetime.combine(day, clock_time.min, tzinfo=ADELAIDE).astimezone(timezone.utc)
            where += f' AND UNIX_TIMESTAMP(n.created_at){operator}%s'
            params += (int(local.timestamp()),)
    try:
        limit = int(args.get('limit', 10))
        page = int(args.get('page', 1))
    except (TypeError, ValueError):
        abort(400)
    if not 1 <= limit <= 10 or page < 1:
        abort(400)
    cur.execute(f'SELECT COUNT(*) FROM notifications n WHERE {where}', params)
    total = int(cur.fetchone()[0])
    pages = max(1, math.ceil(total / limit))
    page = min(page, pages)
    cur.execute(f"""SELECT n.id,n.kind,n.payload,n.created_at,n.read_at,n.resolved_at
                    FROM notifications n WHERE {where}
                    ORDER BY n.created_at DESC,n.id DESC LIMIT %s OFFSET %s""",
                params + (limit, (page - 1) * limit))
    today = adelaide_today()
    return dict(items=[_serialize(row, today) for row in cur.fetchall()],
                page=page, limit=limit, pages=pages, total=total,
                unread=_unread_count(cur, uid, role))


def mark_read(cur, uid, role, notification_id):
    where, params = _visible(uid, role)
    cur.execute(f"""SELECT n.id FROM notifications n WHERE {where} AND n.id=%s
                    FOR UPDATE""", params + (notification_id,))
    if not cur.fetchone():
        abort(404)
    cur.execute("""UPDATE notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP())
                   WHERE id=%s AND user_id=%s""", (notification_id, uid))


def mark_all_read(cur, uid, role):
    where, params = _visible(uid, role)
    cur.execute(f"""UPDATE notifications n SET n.read_at=UTC_TIMESTAMP()
                    WHERE {where} AND n.read_at IS NULL AND n.resolved_at IS NULL""", params)


def run_checks(conn=None):
    """Run periodic checks under one advisory lock. Safe across processes/restarts."""
    own = conn is None
    if own:
        from xtapi import db
        conn = db()
    try:
        with conn.cursor() as cur:
            cur.execute('SELECT GET_LOCK(%s,0)', (LOCK_NAME,))
            if cur.fetchone()[0] != 1:
                return dict(skipped=True)
            try:
                result = {}
                for name, check in (('overdue', sync_overdue), ('low_stock', sync_low_stock),
                                    ('followup', sync_followups)):
                    # A payment, restock or child booking may commit after the
                    # candidate scan but before we acquire the business row lock.
                    cur.execute('SET TRANSACTION ISOLATION LEVEL READ COMMITTED')
                    conn.begin()
                    try:
                        result[name] = check(cur)
                        conn.commit()
                    except Exception:
                        conn.rollback()
                        raise
                return result
            finally:
                try:
                    cur.execute('SELECT RELEASE_LOCK(%s)', (LOCK_NAME,))
                except Exception:
                    pass
    finally:
        if own:
            conn.close()


def monitor_events(cur, events):
    """Trusted host CLI only. Each completed interval can be replayed after an outage."""
    admins = _active_admins(cur)
    for event in events:
        issue, incident = event['issue'], event['incident']
        if issue not in ('server', 'backup', 'disk') or not re.fullmatch('[0-9a-f]{32}', incident):
            raise ValueError('Invalid monitor event')
        kind = 'ops.' + issue
        payload = dict(issue=issue, startedAt=_iso(datetime.fromtimestamp(event['started'], timezone.utc)))
        if issue == 'server' and event.get('gap') is True:
            payload['monitorGap'] = True
        if issue == 'disk':
            payload['usedPercent'] = int(event['value'])
        for uid in admins:
            _insert(cur, uid, kind, kind + ':' + incident, incident, _json(payload), update_pending=True)
        if 'ended' in event:
            resolve_subject(cur, kind, incident)
            payload['endedAt'] = _iso(datetime.fromtimestamp(event['ended'], timezone.utc))
            for uid in admins:
                _insert(cur, uid, 'ops.recovered', 'ops.recovered:' + incident, incident, _json(payload))


def main(argv=None):
    parser = argparse.ArgumentParser(description='X Termite notification checks')
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('monitor', help='consume local VM incidents on stdin')
    commands.add_parser('check', help='run one idempotent reconciliation pass')
    watch = commands.add_parser('watch', help='repeat the check in a lightweight loop')
    watch.add_argument('--interval', type=int,
                       default=int(os.environ.get('XT_NOTIFICATIONS_INTERVAL', '300')))
    args = parser.parse_args(argv)
    if args.action == 'monitor':
        from xtapi import db
        with db() as conn, conn.cursor() as cur:
            conn.begin()
            monitor_events(cur, json.load(sys.stdin))
            conn.commit()
        print('OK')
        return 0
    if args.action == 'check':
        result = run_checks()
        if result.get('skipped'):
            print('Notification check skipped: another run holds the lock', flush=True)
        else:
            print('Notification check complete: ' + ', '.join(f'{key}={value}' for key, value in result.items()),
                  flush=True)
        return 0
    interval = max(30, args.interval)
    while True:
        time.sleep(interval)
        try:
            result = run_checks()
            if result.get('skipped'):
                print('Notification check skipped: another run holds the lock', flush=True)
            else:
                print('Notification check complete: ' + ', '.join(f'{key}={value}' for key, value in result.items()),
                      flush=True)
        except Exception as error:
            print(f'Notification check failed: {type(error).__name__}: {error}', file=sys.stderr, flush=True)


if __name__ == '__main__':
    raise SystemExit(main())
