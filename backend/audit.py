"""Read-only administrator audit trail with explicit field allowlists and no external side effects.

Callers record only successful, committed business changes on the same transaction/connection.
The projection is positive (copy allowed fields only); sensitive payloads are never passed in,
then scrubbed. Actor identity always comes from the authenticated server-side account.
"""
import contextvars
import json
import re
import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from flask import abort


LOCAL = ZoneInfo('Australia/Adelaide')
_correlation = contextvars.ContextVar('xt_audit_correlation', default=None)
MODULES = ('accounts', 'customers', 'enquiries', 'services', 'invoices', 'inventory', 'expenses', 'payroll', 'settings')
SYSTEM = dict(id=None, name='System', employeeNumber=None, role='system', avatar='default')


def _scalar(key, value):
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return None


def _project(value, schema):
    """Copy only whitelisted fields, recursively for nested maps/lists."""
    if value is None:
        return None
    if schema is None:
        return _scalar('', value)
    if isinstance(schema, dict):
        if not isinstance(value, dict):
            return None
        result = {}
        for key, child in schema.items():
            if key in value and value[key] is not None:
                projected = _project(value[key], child)
                if projected is not None:
                    result[key] = projected
        return result
    if isinstance(schema, list):
        if not isinstance(value, (list, tuple)) or not schema:
            return []
        result = []
        for item in value:
            projected = _project(item, schema[0])
            if projected is not None:
                result.append(projected)
        return result
    return None


# Every field here is deliberately safe to retain for an administrator audit trail. There are
# no password/hash/token/secret/file/signature/bank-account-full fields in these schemas.
SCHEMAS = {
    'accounts': {
        'license_no': None, 'login_name': None, 'name': None, 'email': None, 'role': None, 'employee_no': None,
        'active': None, 'deleted': None, 'avatar': None, 'password_mode': None, 'password_changed': None,
        'must_change_password': None, 'sessions_revoked': None, 'target_name': None,
        'target_role': None, 'target_employee_no': None, 'password_email_sent': None,
    },
    'customers': {
        'name': None, 'phone': None, 'email': None, 'address': None, 'avatar': None,
        'notes_recorded': None, 'notes_changed': None, 'duplicate_confirmed': None,
        'archived': None, 'matched_customer_ids': [None], 'source_enquiry_id': None,
    },
    'enquiries': {
        'title': None, 'handled': None, 'customer_id': None, 'customer_name': None,
        'phone_provided': None, 'email_provided': None, 'address_provided': None,
        'message_length': None, 'delivery': None, 'source': None,
    },
    'services': {
        'code': None, 'customer_id': None, 'customer_name': None, 'staff_id': None,
        'staff_name': None, 'staff_employee_no': None, 'day': None, 'time': None,
        'place': None, 'pest': None, 'notes_recorded': None, 'notes_changed': None,
        'stage': None, 'parent_id': None, 'parent_code': None,
        'diagnosis': None, 'work': None, 'payment_method': None, 'quote_cents': None,
        'items': [{'description': None, 'qty': None, 'unit_price_cents': None, 'stock_id': None}],
        'signer_name': None, 'signer_role': None, 'signed_at': None,
        'outcome': None, 'result': None, 'next_steps': None,
        'photo_count': None, 'before_photos': None, 'after_photos': None,
        'before_photos_updated': None, 'after_photos_updated': None,
        'unsigned_report_invalidated': None,
    },
    'invoices': {
        'invoice_id': None, 'invoice_number': None, 'service_id': None, 'service_code': None,
        'customer_name': None, 'issued_on': None, 'pay_by': None, 'status': None,
        'total_cents': None, 'paid_cents': None, 'refunded_cents': None, 'discount_cents': None,
        'payment_method': None, 'amount_cents': None, 'business_date': None,
        'restocked': None, 'initial_paid': None,
    },
    'inventory': {
        'product_id': None, 'name': None, 'brand': None, 'notes_recorded': None,
        'notes_changed': None, 'category': None, 'unit': None, 'sale_price_cents': None,
        'unit_cost_cents': None, 'stock_value_cents': None, 'quantity': None,
        'low_stock_threshold': None, 'archived': None, 'movement_type': None,
        'quantity_delta': None, 'quantity_balance': None, 'cost_cents': None,
        'stock_value_change_cents': None, 'unit_price_cents': None,
        'sale_unit_cents': None, 'revenue_cents': None, 'movement_id': None,
        'invoice_id': None, 'invoice_number': None, 'service_id': None, 'service_code': None,
    },
    'expenses': {
        'expense_id': None, 'category': None, 'amount_cents': None, 'incurred': None,
        'paid': None, 'status': None, 'employee_id': None, 'employee_name': None,
        'service_id': None, 'service_code': None, 'notes_recorded': None, 'notes_changed': None,
        'attachment_present': None, 'attachment_changed': None, 'void_reason': None,
    },
    'payroll': {
        'payroll_id': None, 'number': None, 'kind': None, 'employee_id': None,
        'employee_name': None, 'employee_no': None, 'period_start': None, 'period_end': None,
        'payable_cents': None, 'paid_cents': None, 'status': None, 'notes_recorded': None,
        'notes_changed': None, 'items': [{'kind': None, 'amount_cents': None, 'hours': None, 'hourly_rate_cents': None}],
        'payment_date': None, 'payment_method': None, 'payment_reference_recorded': None,
        'voucher_present': None, 'adjustment_amount_cents': None, 'reversed_reason': None,
    },
    'settings': {
        'module': None, 'enabled': None, 'name': None, 'license_no': None, 'abn': None, 'phone': None,
        'email': None, 'invoice_terms': None, 'bank_name': None, 'bsb': None,
        'bank_number_last4': None, 'bank_account_changed': None, 'smtp_name': None, 'smtp_reply': None, 'smtp_recipient': None,
        'smtp_host': None, 'smtp_port': None, 'smtp_username': None, 'smtp_sender': None,
        'smtp_credentials_updated': None,
    },
}


def validate_schema(schema):
    """Catch accidental secret fields, including nested line items, before serving."""
    if isinstance(schema, list):
        for child in schema:
            validate_schema(child)
    elif isinstance(schema, dict):
        for key, child in schema.items():
            if key not in {'password_mode', 'password_changed', 'must_change_password',
                           'password_email_sent', 'smtp_credentials_updated', 'bank_number_last4',
                           'bank_account_changed', 'sessions_revoked'}:
                compact = re.sub('[^a-z0-9]', '', key.lower())
                if re.search('password|secret|token|apikey|cookie|session|credential|signature|banknumber|accountnumber|signedurl|privateurl|objectkey|authorization|requestbody|pdf|hash', compact):
                    raise ValueError('Unsafe audit schema field: ' + key)
            validate_schema(child)


def init_app(app):
    validate_schema(SCHEMAS)
    @app.before_request
    def begin_audit_correlation():
        _correlation.set(str(uuid.uuid4()))

    @app.teardown_request
    def end_audit_correlation(_error=None):
        _correlation.set(None)


def correlation_id(explicit=None):
    return str(explicit or _correlation.get() or uuid.uuid4())


def actor_snapshot(cur, actor_id):
    """Always resolve the actor from the database, never from request-supplied identity."""
    if actor_id is None:
        return dict(SYSTEM)
    cur.execute('SELECT id,name,employee_no,role,avatar FROM users WHERE id=%s', (str(actor_id),))
    row = cur.fetchone()
    if not row:
        raise RuntimeError('Audit actor does not exist')
    return dict(id=row[0], name=row[1] or '', employeeNumber=row[2], role=row[3], avatar=row[4] or 'default')


def _changed(before, after):
    """When both snapshots are provided, retain the union of actually changed fields only."""
    if before is None or after is None:
        return before, after
    keys = list(dict.fromkeys([*before.keys(), *after.keys()]))
    left, right = {}, {}
    for key in keys:
        old, new = before.get(key), after.get(key)
        if old != new:
            if key in before:
                left[key] = old
            if key in after:
                right[key] = new
    return left, right


def record(cur, actor_id, module, action, entity_type, entity_id, entity_label,
           summary, summary_zh, before=None, after=None, reason=None, correlation=None):
    """Insert one whitelisted event in the caller's current transaction.

    actor_id must be the server-authenticated user ID; None means an explicit System event.
    Any exception is intentionally propagated so the caller's business transaction rolls back.
    """
    if module not in SCHEMAS:
        raise ValueError('Unknown audit module')
    actor = actor_snapshot(cur, actor_id)
    before = _project(before, SCHEMAS[module]) if before is not None else None
    after = _project(after, SCHEMAS[module]) if after is not None else None
    before, after = _changed(before, after)
    if before is not None or after is not None:
        # A supplied snapshot with no actual whitelisted difference is not an audit event.
        if (before or after) == {} or (before is None and after == {}):
            return None
    reason = (reason or '').strip()[:500] or None
    def enc(value):
        return None if value is None else json.dumps(value, ensure_ascii=False, separators=(',', ':'))
    cur.execute("""INSERT INTO audit_logs
        (occurred_at,actor_id,actor_name,actor_employee_number,actor_role,actor_avatar,module,action,
         entity_type,entity_id,entity_label,summary,summary_zh,before_data,after_data,reason,correlation_id)
        VALUES(UTC_TIMESTAMP(),%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (actor['id'],actor['name'][:160],None if actor['employeeNumber'] is None else str(actor['employeeNumber'])[:32],
         actor['role'][:32],actor.get('avatar') or 'default',module,action,(entity_type or '')[:64],None if entity_id is None else str(entity_id)[:128],
         (entity_label or '')[:255],summary[:500],summary_zh[:500],enc(before),enc(after),reason,
         correlation_id(correlation)))
    return cur.lastrowid


def _local_day(value, label):
    try:
        parsed = date.fromisoformat(value)
    except (ValueError, TypeError):
        abort(400)
    if parsed.isoformat() != value or parsed.year < 1000 or parsed == date.max:
        abort(400)
    return parsed


def _utc_boundary(day):
    return datetime.combine(day, time.min, LOCAL).astimezone(timezone.utc).replace(tzinfo=None)


def _filters(args):
    clauses, params = [], []
    q = (args.get('q') or '').strip()
    if q:
        if len(q) > 160 or any(ord(ch) < 32 for ch in q):
            abort(400)
        haystack = """CONCAT_WS(' ',COALESCE(actor_name,''),COALESCE(actor_employee_number,''),COALESCE(actor_role,''),
            COALESCE(entity_label,''),COALESCE(entity_id,''),module,action,COALESCE(summary,''),COALESCE(summary_zh,''),
            COALESCE(reason,''),COALESCE(JSON_UNQUOTE(before_data),''),COALESCE(JSON_UNQUOTE(after_data),''))"""
        clauses.append('LOCATE(%s,' + haystack + ')>0')
        params.append(q)
    actor = (args.get('actor') or '').strip()
    if actor:
        if actor == 'system':
            clauses.append("actor_role='system' AND actor_id IS NULL")
        else:
            if len(actor) > 64:
                abort(400)
            clauses.append('actor_id=%s')
            params.append(actor)
    for key, column in (('modules', 'module'), ('actions', 'action')):
        raw = (args.get(key) or '').strip()
        if raw:
            values = list(dict.fromkeys(part.strip() for part in raw.split(',') if part.strip()))
            if not values or len(values) > 30 or any(len(v) > 64 for v in values):
                abort(400)
            clauses.append(column + ' IN (' + ','.join(['%s'] * len(values)) + ')')
            params.extend(values)
    start = end = None
    if args.get('from'):
        start = _local_day(args['from'], 'from')
    if args.get('to'):
        end = _local_day(args['to'], 'to')
    if start and end and start > end:
        abort(400)
    if start:
        clauses.append('occurred_at>=%s'); params.append(_utc_boundary(start))
    if end:
        clauses.append('occurred_at<%s'); params.append(_utc_boundary(end + timedelta(days=1)))
    return (' WHERE ' + ' AND '.join(clauses)) if clauses else '', params


def _iso(value):
    return value.strftime('%Y-%m-%dT%H:%M:%SZ')


def _loaded(value):
    if value is None:
        return None
    if isinstance(value, str):
        try:
            return json.loads(value)
        except ValueError:
            return None
    return value


def _base(row):
    uid, occurred, actor_id, actor_name, actor_no, actor_role, actor_avatar, module, action, entity_type, entity_id, label, summary, summary_zh, reason, correlation = row
    return dict(id=int(uid), occurredAt=_iso(occurred),
                actor=dict(id=actor_id, name=actor_name, employeeNumber=actor_no, role=actor_role, avatar=actor_avatar),
                module=module, action=action, entityType=entity_type, entityId=entity_id or '',
                entityLabel=label, summary=summary, summaryZh=summary_zh or summary, reason=reason or '',
                correlationId=correlation)


LIST_COLUMNS = '''id,occurred_at,actor_id,actor_name,actor_employee_number,actor_role,actor_avatar,
    module,action,entity_type,entity_id,entity_label,summary,summary_zh,reason,correlation_id'''


def list_logs(cur, args):
    where, params = _filters(args)
    limit = args.get('limit', '20')
    if limit not in ('20', '50', '100'):
        abort(400)
    limit = int(limit)
    page_arg = args.get('page', '1')
    if not re.fullmatch(r'[1-9][0-9]{0,7}', page_arg):
        abort(400)
    cur.execute('SELECT COUNT(*) FROM audit_logs' + where, params)
    total = int(cur.fetchone()[0])
    pages = max(1, (total + limit - 1) // limit)
    page = min(int(page_arg), pages)
    cur.execute('SELECT ' + LIST_COLUMNS + ' FROM audit_logs' + where +
                ' ORDER BY occurred_at DESC,id DESC LIMIT %s OFFSET %s', params + [limit, (page - 1) * limit])
    items = [_base(row) for row in cur.fetchall()]
    cur.execute("""SELECT a.actor_id,a.actor_name,a.actor_employee_number,a.actor_role
        FROM audit_logs a JOIN (SELECT actor_id,MAX(id) mid FROM audit_logs GROUP BY actor_id) latest
        ON a.id=latest.mid ORDER BY a.actor_name,a.actor_id""")
    actors = [dict(id=aid,name=name,employeeNumber=no,role=role) for aid,name,no,role in cur.fetchall() if aid is not None]
    cur.execute("SELECT 1 FROM audit_logs WHERE actor_id IS NULL AND actor_role='system' LIMIT 1")
    if cur.fetchone():
        actors.append(dict(SYSTEM))
    cur.execute('SELECT DISTINCT module FROM audit_logs ORDER BY module')
    modules = [row[0] for row in cur.fetchall()]
    cur.execute('SELECT DISTINCT module,action FROM audit_logs ORDER BY module,action')
    actions = [dict(module=m, action=a) for m,a in cur.fetchall()]
    return dict(items=items, page=page, limit=limit, pages=pages, total=total,
                actors=actors, modules=modules, actions=actions)


def get_log(cur, audit_id):
    cur.execute('SELECT ' + LIST_COLUMNS + ',before_data,after_data FROM audit_logs WHERE id=%s', (audit_id,))
    row = cur.fetchone()
    if not row:
        abort(404)
    item = _base(row[:16])
    item.update(beforeData=_loaded(row[16]), afterData=_loaded(row[17]))
    return item
