"""Isolated CI coverage for read-only Audit logs, whitelists, server filters and transaction safety."""
import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from zoneinfo import ZoneInfo

import audit
import mailer
from xtapi import app, db

if os.environ.get('XT_ENV') != 'ci':
    raise SystemExit('Audit integration tests only run with XT_ENV=ci')

password = os.environ['DEV_PASSWORD']
run = uuid.uuid4().hex[:8]
LOCAL = ZoneInfo('Australia/Adelaide')
SENSITIVE_KEYS = {
    'password', 'password_hash', 'passwordHash', 'temp_password', 'temporary_password',
    'token', 'token_hash', 'session', 'session_id', 'cookie', 'secret', 'api_key', 'apiKey',
    'recaptcha_secret', 'recaptcha_token', 'bank_number', 'bankNumber', 'credit_card',
    'signature', 'signature_image', 'signatureImage', 'pdf', 'pdf_data', 'pdfUrl', 'transport',
    'authorization', 'request_body', 'object_key', 'private_url', 'signed_url',
}


def ok(response, expected):
    if response.status_code != expected:
        raise AssertionError(f'{response.request.method} {response.request.path}: expected '
                             f'{expected}, got {response.status_code}: {response.get_data(as_text=True)[:300]}')
    return response


def login(address, secret):
    client = app.test_client()
    ok(client.post('/api/login', json=dict(email=address, password=secret)), 204)
    return client


def query(sql, params=()):
    with db() as conn, conn.cursor() as cur:
        cur.execute(sql, params)
        return cur.fetchall()


def scalar(sql, params=()):
    rows = query(sql, params)
    return rows[0][0] if rows else None


def check_customer_archive(manager, staff, created):
    uid = created['id']
    url = '/api/customers/'+uid+'/archive'
    body = dict(confirmed=True, revision=created['revision'])
    ok(staff.post(url, json=body), 403)
    ok(manager.post(url, json=dict(body, confirmed=False)), 400)
    ok(manager.post(url, json=dict(body, revision='stale')), 409)
    try:
        with patch.object(audit, 'record', side_effect=RuntimeError('audit insert failed')):
            assert manager.post(url, json=body).status_code == 500
    except RuntimeError as error:
        assert str(error) == 'audit insert failed'
    assert scalar('SELECT archived FROM customers WHERE id=%s', (uid,)) == 0
    for _ in range(2):
        ok(manager.post(url, json=body), 204)
    rows = ok(manager.get('/api/customers'), 200).get_json()
    assert next(c for c in rows if c['id'] == uid)['archived'] is True
    assert scalar("SELECT COUNT(*) FROM audit_logs WHERE module='customers' AND action='archived' "
                  "AND entity_id=%s AND JSON_EXTRACT(after_data,'$.archived')=true", (uid,)) == 1


def main():
    manager = login('admin@example.invalid', password)
    from audit import validate_schema
    for field in ('smtpPassword', 'bank_number', 'access_token', 'objectKey'):
        try:
            validate_schema({'items': [{field: None}]})
        except ValueError:
            continue
        raise AssertionError(field)
    ok(manager.get('/api/audit-logs?to=9999-12-31'), 400)
    anonymous = app.test_client()
    ok(anonymous.get('/api/audit-logs'), 401)
    ok(anonymous.get('/api/audit-logs/1'), 401)

    # A successful default-email account insert is audited before SMTP. If delivery raises,
    # both the account and its draft audit event must roll back together.
    probe_name = f'Audit Rollback Probe {run}'
    probe_email = f'audit-rollback-{run}@example.invalid'
    try:
        with patch.object(mailer, 'send_temporary_password', side_effect=RuntimeError('delivery probe')):
            response = manager.post('/api/accounts/create', json=dict(
                name=probe_name, email=probe_email, role='staff', passwordMode='default'))
            status = response.status_code
    except RuntimeError as error:
        assert str(error) == 'delivery probe'
        status = 500
    assert status >= 500
    assert scalar('SELECT COUNT(*) FROM users WHERE email=%s', (probe_email,)) == 0
    assert scalar('SELECT COUNT(*) FROM audit_logs WHERE summary LIKE %s', ('%'+probe_name+'%',)) == 0

    # Create a real staff operator with a known custom password. Its changes prove that only
    # safe flags are stored, real authenticated identity is used and deleted actors survive.
    staff_name = f'Audit Operator {run}'
    renamed = f'Audit Operator Renamed {run}'
    staff_email = f'audit-operator-{run}@example.invalid'
    initial = 'AuditInit-'+run+'-Pass!'
    changed = 'AuditNext-'+run+'-Pass!'
    reset = 'AuditReset-'+run+'-Pass!'
    ok(manager.post('/api/accounts/create', json=dict(
        name=staff_name, email=staff_email, role='staff', avatar='male-young',
        passwordMode='custom', password=initial, confirm=initial)), 204)
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT id FROM users WHERE email=%s', (staff_email,))
        staff_id = cur.fetchone()[0]
    staff = login(staff_email, initial)
    ok(manager.get('/api/audit-logs/1'), 200)
    ok(anonymous.get('/api/document'), 401)
    ok(staff.get('/api/document'), 403)
    ok(manager.get('/api/document?lang=fr'), 400)
    en = ok(manager.get('/api/document'), 200)
    zh = ok(manager.get('/api/document?lang=zh'), 200)
    assert en.cache_control.no_store and zh.cache_control.no_store
    assert en.json['version'] == zh.json['version']
    assert len(en.json['chapters']) == len(zh.json['chapters']) >= 22
    for left, right in zip(en.json['chapters'], zh.json['chapters']):
        assert left['route'] == right['route'] and left['title'] != right['title']
        assert len(left['steps']) == len(right['steps']) > 0
        assert all(a and b and a != b for a,b in zip(left['steps'],right['steps']))
    ok(staff.get('/api/audit-logs'), 403)
    ok(staff.get('/api/audit-logs/1'), 403)
    ok(staff.post('/api/accounts/change', json=dict(current=initial, password=changed, confirm=changed)), 204)
    staff = login(staff_email, changed)
    ok(manager.post('/api/accounts/reset', json=dict(
        id=staff_id, passwordMode='custom', password=reset, confirm=reset)), 204)
    staff = login(staff_email, reset)
    ok(manager.post('/api/accounts/edit', json=dict(
        id=staff_id, name=renamed, email=staff_email, avatar='male-young')), 204)

    customer_name = f'Audit Customer {run}'
    customer_email = f'audit-customer-{run}@example.invalid'
    notes_one = 'Sensitive customer note '+run+' never-log-one'
    notes_two = 'Updated sensitive customer note '+run+' never-log-two'
    phone_one = '04'+f'{int(run,16) % 100000000:08d}'
    phone_two = '05'+f'{int(run[::-1],16) % 100000000:08d}'
    payload = dict(name=customer_name, phone=phone_one, email=customer_email,
                   address='1 Audit Lane '+run, notes=notes_one, avatar='default')
    created = ok(manager.post('/api/customers', json=payload), 201).get_json()
    # The same revision with no business change is a successful request but not a second log.
    ok(manager.put('/api/customers/'+created['id'], json=dict(payload, revision=created['revision'])), 200)
    assert scalar("SELECT COUNT(*) FROM audit_logs WHERE module='customers' AND action='updated' AND entity_id=%s",
                  (created['id'],)) == 0
    # If writing the audit row fails, the customer update itself must roll back.
    changed_payload = dict(payload, phone=phone_two, notes=notes_two, revision=created['revision'])
    try:
        with patch.object(audit, 'record', side_effect=RuntimeError('audit insert failed')):
            response = manager.put('/api/customers/'+created['id'], json=changed_payload)
            status = response.status_code
    except RuntimeError as error:
        assert str(error) == 'audit insert failed'
        status = 500
    assert status >= 500
    assert scalar('SELECT phone FROM customers WHERE id=%s', (created['id'],)) == phone_one
    assert scalar("SELECT COUNT(*) FROM audit_logs WHERE module='customers' AND action='updated' AND entity_id=%s",
                  (created['id'],)) == 0
    saved_customer = ok(manager.put('/api/customers/'+created['id'], json=changed_payload), 200).get_json()
    check_customer_archive(manager, staff, saved_customer)
    edited = ok(manager.put('/api/customers/'+created['id'],
                            json=dict(changed_payload, archived=False, revision=saved_customer['revision'])), 200).get_json()
    assert edited['archived'] is True
    ok(staff.post('/api/logout', json={}), 204)
    ok(manager.post('/api/accounts/status', json=dict(id=staff_id, active='no')), 204)
    ok(manager.post('/api/accounts/status', json=dict(id=staff_id, active='yes')), 204)
    ok(manager.post('/api/accounts/delete', json=dict(id=staff_id)), 204)

    # The deleted operator remains filterable by immutable ID and carries the original snapshots.
    actor_result = ok(manager.get(f'/api/audit-logs?actor={staff_id}&q={run}&limit=100'), 200).get_json()
    assert actor_result['items'] and all(item['actor']['id'] == staff_id for item in actor_result['items'])
    assert any(item['actor']['name'] == renamed for item in actor_result['items'])
    assert any(actor['id'] == staff_id for actor in actor_result['actors'])
    assert any(item['action'] == 'logged_in' for item in actor_result['items'])
    customer_events = ok(manager.get(f'/api/audit-logs?q={run}&modules=customers&limit=100'),200).get_json()
    changed_row = next(item for item in customer_events['items'] if item['module'] == 'customers' and item['action'] == 'updated')
    detail = ok(manager.get('/api/audit-logs/'+str(changed_row['id'])), 200).get_json()
    assert detail['beforeData'] == {'phone': phone_one}
    assert detail['afterData']['phone'] == phone_two and detail['afterData']['notes_changed'] is True
    assert notes_one not in json.dumps(detail) and notes_two not in json.dumps(detail)
    assert 'avatar' in detail['actor']
    deleted = ok(manager.get(f'/api/audit-logs?q={run}&modules=accounts&actions=deleted&limit=100'), 200).get_json()
    assert deleted['total'] == 1
    deleted_detail = ok(manager.get('/api/audit-logs/'+str(deleted['items'][0]['id'])), 200).get_json()
    assert deleted_detail['afterData']['deleted'] is True
    assert deleted_detail['beforeData']['name'] == renamed

    # Multi-module and multi-action filters are server-side AND/OR groups with bound values.
    multi = ok(manager.get(f'/api/audit-logs?q={run}&modules=accounts,customers&actions=created,updated&limit=100'), 200).get_json()
    assert {item['module'] for item in multi['items']} == {'accounts', 'customers'}
    assert {item['action'] for item in multi['items']} <= {'created', 'updated'}
    assert {item['module'] for item in multi['items']} == {'accounts', 'customers'}
    assert not any(item['module'] not in ('accounts', 'customers') for item in multi['items'])

    # Password events store flags/target metadata only, never a password or hash.
    password_events = ok(manager.get(f'/api/audit-logs?q={run}&modules=accounts&actions=password_changed,password_reset&limit=100'), 200).get_json()['items']
    assert {item['action'] for item in password_events} == {'password_changed', 'password_reset'}
    password_full = [ok(manager.get('/api/audit-logs/'+str(item['id'])), 200).get_json() for item in password_events]
    password_json = json.dumps(password_full)
    for secret in (initial, changed, reset):
        assert secret not in password_json
    changed_event = next(item for item in password_events if item['action'] == 'password_changed')
    assert changed_event['actor']['id'] == staff_id and changed_event['summary']

    # Settings allowlist: bank accounts retain only last four digits, SMTP credentials are a flag.
    settings = ok(manager.get('/api/settings'), 200).get_json()
    old_number = (settings.get('bank') or {}).get('bankNumber', '')
    new_number = '9988'+f'{int(run,16) % 100000000:08d}'
    ok(manager.put('/api/settings/bank', json=dict(revision=settings['revision'], bankName='Audit Bank '+run,
                                                      bsb='123456', bankNumber=new_number)), 200)
    bank_before = scalar("SELECT COUNT(*) FROM audit_logs WHERE module='settings' AND action='bank_updated'")
    bank = ok(manager.get(f'/api/audit-logs?q={new_number[-4:]}&modules=settings&actions=bank_updated&limit=100'), 200).get_json()['items']
    bank = [item for item in bank if item['actor']['id'] == 'admin']
    bank_detail = ok(manager.get('/api/audit-logs/'+str(bank[0]['id'])), 200).get_json()
    bank_json = json.dumps(bank_detail)
    assert new_number not in bank_json and (not old_number or old_number not in bank_json)
    assert bank_detail['afterData']['bank_number_last4'] == new_number[-4:]
    assert bank_detail['afterData']['bank_account_changed'] is True and bank_detail['reason'] == ''
    refreshed = ok(manager.get('/api/settings'), 200).get_json()
    ok(manager.put('/api/settings/bank', json=dict(revision=refreshed['revision'], bankName='Audit Bank '+run,
                                                      bsb='123456', bankNumber=new_number)), 200)
    assert scalar("SELECT COUNT(*) FROM audit_logs WHERE module='settings' AND action='bank_updated'") == bank_before

    # The central projection is positive-only, including nested arrays and nested maps.
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        same = audit.record(cur, 'admin', 'services', 'inspection_saved', 'test', None, 'same',
                            'same','相同', before={'diagnosis':'unchanged'}, after={'diagnosis':'unchanged'})
        assert same is None
        unsafe = {'diagnosis':'Safe inspection note','password':'raw-secret','token':'raw-token',
                  'bank_number':'123456789012','signature_image':'data:image/png;base64,AAAA',
                  'metadata':{'cookie':'raw-cookie','api_key':'raw-api-key','safe':'must-not-copy'},
                  'items':[{'description':'Safe line','qty':2,'unit_price_cents':12345,'stock_id':'safe-stock',
                            'secret':'nested-secret','metadata':{'cookie':'nested-cookie','token':'nested-token'}}]}
        audit_id = audit.record(cur, 'admin', 'services', 'inspection_saved', 'test', 'projection-'+run,
                                'Projection probe', '白名单投影测试', '投影测试', after=unsafe)
        cur.execute('SELECT after_data FROM audit_logs WHERE id=%s', (audit_id,))
        stored_text = cur.fetchone()[0]
        stored = json.loads(stored_text)
        assert set(stored) == {'diagnosis', 'items'}
        assert stored['items'] == [{'description':'Safe line','qty':2,'unit_price_cents':12345,'stock_id':'safe-stock'}]
        for raw in ('raw-secret','raw-token','raw-cookie','raw-api-key','nested-secret','nested-cookie','data:image','123456789012'):
            assert raw not in stored_text
        conn.rollback()

    # Server pagination: only the requested page is returned and the whitelist-sized page options work.
    page_prefix = 'AUDIT_PAGE_'+run
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        page_ids = []
        for index in range(125):
            page_ids.append(audit.record(cur, 'admin', 'settings', 'company_updated', 'settings', 'company', 'company',
                                         f'{page_prefix}_{index:03d}', f'{page_prefix}_{index:03d}',
                                         after={'invoice_terms': index + 1}))
        conn.commit()
    try:
        first = ok(manager.get('/api/audit-logs?q='+page_prefix), 200).get_json()
        assert (first['total'], first['page'], first['limit'], first['pages'], len(first['items'])) == (125, 1, 20, 7, 20)
        assert [item['id'] for item in first['items']] == list(reversed(page_ids))[:20]
        second = ok(manager.get('/api/audit-logs?q='+page_prefix+'&page=2'), 200).get_json()
        assert [item['id'] for item in second['items']] == list(reversed(page_ids))[20:40]
        fifty = ok(manager.get('/api/audit-logs?q='+page_prefix+'&limit=50'), 200).get_json()
        assert (fifty['limit'], fifty['pages'], len(fifty['items'])) == (50, 3, 50)
        hundred = ok(manager.get('/api/audit-logs?q='+page_prefix+'&limit=100&page=2'), 200).get_json()
        assert (hundred['limit'], hundred['pages'], len(hundred['items'])) == (100, 2, 25)
        ok(manager.get('/api/audit-logs?limit=25'), 400)
        ok(manager.get('/api/audit-logs?page=0'), 400)
        ok(manager.get('/api/audit-logs?from=2026-10-04&to=2026-10-03'), 400)
        ok(manager.get('/api/audit-logs?from=not-a-date'), 400)
        assert ok(manager.post('/api/audit-logs', json={}), 405)
        assert ok(manager.delete('/api/audit-logs/1'), 405)
    finally:
        if page_ids:
            with db() as conn, conn.cursor() as cur:
                conn.begin()
                cur.execute('DELETE FROM audit_logs WHERE id IN ('+','.join(['%s']*len(page_ids))+')', page_ids)
                conn.commit()

    # Adelaide DST start 2026-10-04: local midnight boundaries include 23 hours that day.
    day = datetime(2026, 10, 4, tzinfo=LOCAL)
    start_utc = day.astimezone(timezone.utc).replace(tzinfo=None)
    end_utc = (day+timedelta(days=1)).astimezone(timezone.utc).replace(tzinfo=None)
    dst_prefix = 'AUDIT_DST_'+run
    boundary_times = [start_utc-timedelta(seconds=1), start_utc, end_utc-timedelta(seconds=1), end_utc]
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        dst_ids = []
        for index, stamp in enumerate(boundary_times):
            row_id = audit.record(cur, 'admin', 'settings', 'company_updated', 'settings', 'company', 'company',
                                  f'{dst_prefix}_{index}', f'{dst_prefix}_{index}', after={'invoice_terms': index})
            cur.execute('UPDATE audit_logs SET occurred_at=%s WHERE id=%s', (stamp, row_id))
            dst_ids.append(row_id)
        conn.commit()
    try:
        dst = ok(manager.get(f'/api/audit-logs?q={dst_prefix}&from=2026-10-04&to=2026-10-04&limit=100'), 200).get_json()
        assert [item['id'] for item in dst['items']] == [dst_ids[2], dst_ids[1]]
        assert dst['items'][0]['occurredAt'] == (end_utc-timedelta(seconds=1)).strftime('%Y-%m-%dT%H:%M:%SZ')
        assert dst['items'][1]['occurredAt'] == start_utc.strftime('%Y-%m-%dT%H:%M:%SZ')
        assert (end_utc-start_utc) == timedelta(hours=23)
        next_day = ok(manager.get(f'/api/audit-logs?q={dst_prefix}&from=2026-10-05&to=2026-10-05&limit=100'), 200).get_json()
        assert [item['id'] for item in next_day['items']] == [dst_ids[3]]
        previous_day = ok(manager.get(f'/api/audit-logs?q={dst_prefix}&from=2026-10-03&to=2026-10-03&limit=100'), 200).get_json()
        assert [item['id'] for item in previous_day['items']] == [dst_ids[0]]
        ok(manager.get('/api/audit-logs?from=2026-10-04&to=2026-10-04&page=1&limit=20'), 200)
    finally:
        with db() as conn, conn.cursor() as cur:
            conn.begin()
            cur.execute('DELETE FROM audit_logs WHERE id IN ('+','.join(['%s']*len(dst_ids))+')', dst_ids)
            conn.commit()

    # Existing dev/regression actions: an invoice's automatic stock issue shares its correlation
    # and operator, while all persisted change payloads use the positive key allowlist.
    linked = scalar("""SELECT COUNT(*) FROM audit_logs i JOIN audit_logs s
        ON s.correlation_id=i.correlation_id AND s.actor_id=i.actor_id
        AND s.module='inventory' AND s.action='stock_issued'
        WHERE i.module='invoices' AND i.action='created'
        AND JSON_UNQUOTE(JSON_EXTRACT(s.after_data,'$.invoice_id'))=JSON_UNQUOTE(JSON_EXTRACT(i.after_data,'$.invoice_id'))""")
    assert linked and linked > 0
    forbidden = scalar('SELECT COUNT(*) FROM audit_logs WHERE module NOT IN ('+','.join(['%s']*len(audit.MODULES))+')',
                       tuple(audit.MODULES))
    assert forbidden == 0
    for before_text, after_text in query('SELECT before_data,after_data FROM audit_logs WHERE before_data IS NOT NULL OR after_data IS NOT NULL'):
        for serialized in (before_text, after_text):
            if not serialized:
                continue
            value = json.loads(serialized) if isinstance(serialized, str) else serialized
            stack = [value]
            while stack:
                part = stack.pop()
                if isinstance(part, dict):
                    assert not (set(part) & SENSITIVE_KEYS), f'unsafe key {set(part) & SENSITIVE_KEYS}'
                    stack.extend(part.values())
                elif isinstance(part, list):
                    stack.extend(part)
    for secret in (initial, changed, reset, notes_one, notes_two, new_number):
        needle = '%'+secret+'%'
        assert scalar("""SELECT COUNT(*) FROM audit_logs WHERE CONCAT_WS(' ',COALESCE(summary,''),COALESCE(summary_zh,''),
            COALESCE(reason,''),COALESCE(CAST(before_data AS CHAR),''),COALESCE(CAST(after_data AS CHAR),'')) LIKE %s""", (needle,)) == 0

    total_events = scalar('SELECT COUNT(*) FROM audit_logs')
    print(f'PASS audit logs ({run}): admin-only read APIs, field whitelist/nested redaction, real actor snapshots after '
          f'delete, transactions and rollback, no-change suppression, multi filters, 20/50/100 pagination, '
          f'Adelaide DST boundaries, invoice/stock correlation, {total_events} audit events present')


if __name__ == '__main__':
    main()
