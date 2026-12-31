"""Disposable MySQL integration tests for duplicate customer detection and enquiry linking."""
import hashlib
import json
import os
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

from xtapi import app, db, hash_password
from customer_duplicates import normalize_phone, normalize_email

if os.environ.get('XT_ENV') != 'ci':
    raise SystemExit('Duplicate customer integration tests only run with XT_ENV=ci')

password = os.environ['DEV_PASSWORD']
run = uuid.uuid4().hex[:8]
prefix = f'DUP {run} '
staff_password = password + '2'
created_customers = []
created_enquiries = []
second_admin_id = f'dupadmin-{run}'
second_admin_email = f'dupadmin-{run}@example.invalid'
me = staff_id = started = None


def ok(response, expected):
    if response.status_code != expected:
        raise AssertionError(f'{response.request.method} {response.request.path}: '
                             f'expected {expected}, got {response.status_code}: {response.get_data(as_text=True)[:500]}')
    return response


def login(address, secret):
    client = app.test_client()
    ok(client.post('/api/login', json=dict(email=address, password=secret)), 204)
    return client


def mobile(offset):
    number = int(run, 16) % 70_000_000 + 10_000_000 + offset
    return '04' + str(number).zfill(8)


def variant_intl(local):
    return '+61 ' + local[1:4] + ' ' + local[4:7] + ' ' + local[7:]


def check_phone(client, phone='', email='', customer_id=None, expected=200):
    body = dict(phone=phone, email=email)
    if customer_id:
        body['customerId'] = customer_id
    response = ok(client.post('/api/customers/duplicate-check', json=body), expected)
    return response.get_json()


def save_new(client, name, phone, email='', expected=201, **extra):
    body = dict(name=prefix + name, phone=phone, address=f'{run} Duplicate Test Street, Adelaide',
                email=email, notes='Synthetic duplicate detection fixture', **extra)
    response = ok(client.post('/api/customers', json=body), expected)
    data = response.get_json()
    if expected == 201:
        created_customers.append(data['id'])
        assert 'phone_normalized' not in data and 'email_normalized' not in data
    return data


def save_edit(client, customer, phone, email, expected=200, **extra):
    body = dict(customer, phone=phone, email=email, **extra)
    response = ok(client.put('/api/customers/' + customer['id'], json=body), expected)
    data = response.get_json()
    if expected == 200:
        customer.clear()
        customer.update(data)
    return data


def concurrent(calls):
    barrier = threading.Barrier(len(calls))
    def invoke(call):
        client, body = call
        barrier.wait(timeout=10)
        return client.post('/api/customers', json=body)
    with ThreadPoolExecutor(max_workers=len(calls)) as pool:
        return list(pool.map(invoke, calls))


def main():
    global me, staff_id, started
    # Pure normalization tests first; these need no database data.
    for raw in ('0433 123 456', '0433123456', '+61 433 123 456', '+61433123456',
                '0061 433 123 456', '(04) 3312-3456', '+61 (0)433 123 456'):
        assert normalize_phone(raw) == '+61433123456', raw
    for raw in ('08 7123 4567', '0871234567', '+61 8 7123 4567', '+61871234567', '(08) 7123-4567'):
        assert normalize_phone(raw) == '+61871234567', raw
    assert normalize_phone('+1 (415) 555-2671') == '+14155552671'
    assert normalize_phone('1300 123 456') == '+611300123456'
    for raw in ('', '   ', 'abc', '12345', '+61 123', '04 12', '+1²³456789', '041234567８'):
        assert normalize_phone(raw) is None, raw
    assert normalize_email('  Case.User@Example.Invalid  ') == 'case.user@example.invalid'
    assert normalize_email('  ') is None

    anonymous = app.test_client()
    denied = ok(anonymous.post('/api/customers/duplicate-check',
                               json=dict(phone=mobile(1), email='private@example.invalid')), 401)
    assert b'private' not in denied.data and b'matches' not in denied.data
    admin = login('admin@example.invalid', password)
    staff = login('staff@example.invalid', staff_password)
    me = admin.get('/api/directory').get_json()['me']
    staff_id = staff.get('/api/directory').get_json()['me']
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT UTC_TIMESTAMP()')
        started = cur.fetchone()[0]
        cur.execute('''INSERT INTO users(id,email,password_hash,name,role,active,employee_no)
                       VALUES(%s,%s,%s,%s,'admin',1,%s)''',
                    (second_admin_id, second_admin_email, hash_password('Duplicate Admin Pass 123'),
                     'Duplicate Admin ' + run, 'DA' + run[-8:]))
        cur.execute('SELECT id FROM users WHERE email IN (%s,%s)',
                    ('other@example.invalid', 'staff@example.invalid'))
        known = {row[0] for row in cur.fetchall()}
    assert len(known) == 2
    admin2 = login(second_admin_email, 'Duplicate Admin Pass 123')

    a_phone, b_phone = mobile(1), mobile(2)
    a_email = f'Case.A-{run}@Example.Invalid'
    b_email = f'case.b-{run}@example.invalid'
    blank = save_new(admin, 'No phone', '   ')
    assert blank['phone']==''
    save_edit(admin,blank,mobile(71),'')
    assert blank['phone']==mobile(71)
    save_edit(admin,blank,'','')
    assert blank['phone']==''
    a = save_new(admin2, 'A Original', a_phone, a_email)
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT phone,email,phone_normalized,email_normalized FROM customers WHERE id=%s', (a['id'],))
        raw_phone, raw_email, normalized_phone, normalized_email = cur.fetchone()
        assert raw_phone == a_phone and raw_email == a_email
        assert normalized_phone == '+61' + a_phone[1:]
        assert normalized_email == a_email.lower()

    assert not check_phone(admin2, '', a_email.replace('Case', 'Casé'))['matches']
    ok(admin2.post('/api/customers/duplicate-check', json={'email': 'İ'*246+'@a.test'}), 422)
    for raw in (a_phone, variant_intl(a_phone), '+61' + a_phone[1:], f'({a_phone[:2]}) {a_phone[2:6]} {a_phone[6:]}'):
        result = check_phone(admin2, raw, '')
        assert [m['id'] for m in result['matches']] == [a['id']], raw
        assert result['matches'][0]['matched'] == ['phone']
        assert result['confirmationToken'] and result['expiresAt']
    result = check_phone(admin2, mobile(99), f'  {a_email.upper()}  ')
    assert result['matches'][0]['id'] == a['id'] and result['matches'][0]['matched'] == ['email']
    both = check_phone(admin, variant_intl(a_phone), a_email.upper())
    assert both['matches'][0]['matched'] == ['phone', 'email']
    none = check_phone(admin, mobile(98), '')
    assert none['matches'] == [] and none['confirmationToken'] is None
    assert check_phone(admin, 'not a phone', '  ', expected=200)['matches'] == []

    # Email-only duplicate still requires confirmation; another customer then gives a second match.
    email_only = save_new(admin, 'Email Only', mobile(3), a_email.upper(), expected=409)
    assert email_only['error'] == 'duplicate_customers' and email_only['matches'][0]['matched'] == ['email']
    b_base = save_new(admin, 'B Before Two Match', b_phone, b_email)
    two_keys = check_phone(admin, variant_intl(a_phone), b_email.upper())
    assert len(two_keys['matches']) == 2, two_keys
    by_id = {m['id']: m for m in two_keys['matches']}
    assert by_id[a['id']]['matched'] == ['phone'] and by_id[b_base['id']]['matched'] == ['email']
    c = save_new(admin, 'C Both Shared', variant_intl(a_phone), b_email.upper(),
                 duplicateConfirmationToken=two_keys['confirmationToken'], duplicateReason='Two shared contacts confirmed')
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT matched_customer_ids FROM customer_duplicate_confirmations WHERE customer_id=%s', (c['id'],))
        assert set(json.loads(cur.fetchone()[0])) == {a['id'], b_base['id']}

    # Unconfirmed direct API create is rejected; admin2 confirms an email duplicate with a new mobile.
    unconfirmed = dict(name=prefix + 'B Second admin Confirmed', phone=mobile(10),
                       address='12 Synthetic Street', email=a_email.upper())
    conflict = ok(admin2.post('/api/customers', json=unconfirmed), 409).get_json()
    assert conflict['error'] == 'duplicate_customers' and {m['id'] for m in conflict['matches']} == {a['id']}
    admin_token = conflict['confirmationToken']
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM customers WHERE name=%s', (unconfirmed['name'],))
        assert cur.fetchone()[0] == 0
    # A token belongs to the actor who requested it. Second admin receives a separate email-cased challenge.
    ok(admin.post('/api/customers', json=dict(unconfirmed,
        duplicateConfirmationToken=admin_token, duplicateReason='Shared email only admin')), 409)
    staff_token = check_phone(admin2, unconfirmed['phone'], unconfirmed['email'])['confirmationToken']
    ok(admin2.post('/api/customers', json=dict(unconfirmed,
        duplicateConfirmationToken=staff_token, duplicateReason='   ')), 400)
    ok(admin2.post('/api/customers', json=dict(unconfirmed,
        duplicateConfirmationToken=staff_token, duplicateReason='x' * 501)), 400)
    b = save_new(admin2, 'B Second admin Confirmed', unconfirmed['phone'], unconfirmed['email'],
                 duplicateConfirmationToken=staff_token, duplicateReason='  Family shares this email  ')
    assert b['phone'] == unconfirmed['phone'] and b['email'] == unconfirmed['email'].upper()
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT phone_normalized,email_normalized FROM customers WHERE id=%s', (b['id'],))
        assert cur.fetchone() == ('+61' + unconfirmed['phone'][1:], a_email.lower())
        cur.execute('''SELECT actor_id,reason,action,matched_customer_ids FROM customer_duplicate_confirmations
                       WHERE customer_id=%s''', (b['id'],))
        audit = cur.fetchall()
        assert len(audit) == 1 and audit[0][0] == second_admin_id and audit[0][1] == 'Family shares this email'
        assert audit[0][2] == 'create' and json.loads(audit[0][3]) == [a['id']]
        cur.execute('SELECT used_at FROM customer_duplicate_challenges WHERE token_hash=%s',
                    (hashlib.sha256(staff_token.encode()).digest(),))
        assert cur.fetchone()[0] is not None
    ok(admin2.post('/api/customers', json=dict(unconfirmed,
        duplicateConfirmationToken=staff_token, duplicateReason='Replay must fail')), 409)
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM customers WHERE name=%s', (unconfirmed['name'],))
        assert cur.fetchone()[0] == 1
    # Expired or unknown tokens are conflicts, never a permanent bypass.
    expiring = check_phone(admin, a_phone, '')
    with db() as conn, conn.cursor() as cur:
        cur.execute("""UPDATE customer_duplicate_challenges SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 SECOND
                       WHERE token_hash=%s""", (hashlib.sha256(expiring['confirmationToken'].encode()).digest(),))
    expired = save_new(admin, 'Expired Challenge', a_phone, '',
                       duplicateConfirmationToken=expiring['confirmationToken'], duplicateReason='Too late', expected=409)
    assert expired['error'] == 'duplicate_customers' and expired['confirmationToken'] != expiring['confirmationToken']
    save_new(admin, 'Unknown Challenge', a_phone, '',
             duplicateConfirmationToken='not-a-real-token-but-long-enough-value', duplicateReason='Bypass?', expected=409)

    # Editing excludes self: D is unique to itself, then D moves onto A's number and back to B's number.
    d_phone, d_email = mobile(4), f'case.d-{run}@example.invalid'
    d = save_new(admin, 'D Edit Target', d_phone, d_email)
    own = check_phone(admin, d_phone.upper(), d_email.upper(), d['id'])
    assert own['matches'] == [] and own['confirmationToken'] is None
    edit_check = check_phone(admin, variant_intl(a_phone), d_email, d['id'])
    phone_a_matches = {a['id'], c['id']}
    assert {m['id'] for m in edit_check['matches']} == phone_a_matches and edit_check['action'] == 'edit'
    save_edit(admin, d, variant_intl(a_phone), d_email, expected=409)
    save_edit(admin, d, a_phone, d_email, duplicateConfirmationToken=edit_check['confirmationToken'],
              duplicateReason='Wrong format after detection', expected=409)
    # A changed raw phone invalidates a token even when it normalizes to the same AU number.
    # A fresh challenge for the exact submitted raw value then succeeds.
    edit_check2 = check_phone(admin, variant_intl(a_phone), d_email, d['id'])
    save_edit(admin, d, variant_intl(a_phone), d_email, duplicateConfirmationToken=edit_check2['confirmationToken'],
              duplicateReason='Updated to shared phone')
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT action,actor_id,matched_customer_ids FROM customer_duplicate_confirmations WHERE customer_id=%s', (d['id'],))
        action, actor, matched = cur.fetchone()
        assert action == 'edit' and actor == me and set(json.loads(matched)) == phone_a_matches

    # Change from a token for B's phone to A's normalized phone must reject the old confirmation.
    change_token = check_phone(admin, variant_intl(b_phone), d_email, d['id'])['confirmationToken']
    changed = save_edit(admin, d, variant_intl(a_phone), d_email,
                        duplicateConfirmationToken=change_token, duplicateReason='Input changed', expected=409)
    assert {m['id'] for m in changed['matches']} == phone_a_matches and changed['confirmationToken'] != change_token
    fresh = check_phone(admin, variant_intl(b_phone), d_email, d['id'])
    save_edit(admin, d, variant_intl(b_phone), d_email, duplicateConfirmationToken=fresh['confirmationToken'],
              duplicateReason='Confirmed current shared phone')

    # A match that appears after confirmation requires a fresh challenge bound to the larger result set.
    x_phone = mobile(5)
    x = save_new(admin, 'X First Match', x_phone, f'case.x-{run}@example.invalid')
    e = save_new(admin, 'E Stale Confirmation', mobile(6), f'case.e-{run}@example.invalid')
    old = check_phone(admin, variant_intl(x_phone), '', e['id'])
    assert [m['id'] for m in old['matches']] == [x['id']]
    z_email = f'case.z-{run}@example.invalid'
    z_token = check_phone(admin, variant_intl(x_phone), z_email)['confirmationToken']
    z = save_new(admin, 'Z Arrives Later', variant_intl(x_phone), z_email,
                 duplicateConfirmationToken=z_token, duplicateReason='Concurrent shared line')
    stale = save_edit(admin, e, variant_intl(x_phone), f'case.e-{run}@example.invalid',
                      duplicateConfirmationToken=old['confirmationToken'], duplicateReason='Old result only', expected=409)
    assert {m['id'] for m in stale['matches']} == {x['id'], z['id']}
    assert stale['confirmationToken'] != old['confirmationToken']
    save_edit(admin, e, variant_intl(x_phone), f'case.e-{run}@example.invalid',
              duplicateConfirmationToken=stale['confirmationToken'], duplicateReason='Reviewed both matches')
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT matched_customer_ids FROM customer_duplicate_confirmations WHERE customer_id=%s ORDER BY id DESC LIMIT 1', (e['id'],))
        assert set(json.loads(cur.fetchone()[0])) == {x['id'], z['id']}

    # Two employees create the same brand-new normalized number at once: one wins, the other is told.
    race_phone = mobile(7)
    first, second = app.test_client(), app.test_client()
    for client in (first, second):
        ok(client.post('/api/login', json=dict(email='admin@example.invalid', password=password)), 204)
    race = [dict(name=prefix + 'Race One', phone=variant_intl(race_phone), address='Race Street'),
            dict(name=prefix + 'Race Two', phone=race_phone, address='Race Street')]
    responses = concurrent([(first, race[0]), (second, race[1])])
    assert sorted(r.status_code for r in responses) == [201, 409], [r.status_code for r in responses]
    for response in responses:
        if response.status_code == 201:
            created_customers.append(response.get_json()['id'])
        else:
            assert response.get_json()['error'] == 'duplicate_customers'
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM customers WHERE phone_normalized=%s', ('+61' + race_phone[1:],))
        assert cur.fetchone()[0] == 1

    # Two valid tokens for a shared existing number cannot both create: the second sees a new match.
    confirmed_phone = mobile(8)
    base = save_new(admin, 'Confirmed Base', confirmed_phone, f'case.base-{run}@example.invalid')
    racers = []
    for n, client in enumerate((first, second)):
        token = check_phone(client, variant_intl(confirmed_phone), '')['confirmationToken']
        racers.append((client, dict(name=prefix + 'Confirmed Race ' + str(n), phone=variant_intl(confirmed_phone),
                                    address='Race Street', duplicateConfirmationToken=token,
                                    duplicateReason='Concurrent confirmed create')))
    responses = concurrent(racers)
    assert sorted(r.status_code for r in responses) == [201, 409], [r.status_code for r in responses]
    for response in responses:
        if response.status_code == 201:
            created_customers.append(response.get_json()['id'])
        else:
            conflict = response.get_json()
            assert conflict['error'] == 'duplicate_customers'
            assert {m['id'] for m in conflict['matches']} == {base['id'], next(r.get_json()['id'] for r in responses if r.status_code == 201)}
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM customers WHERE phone_normalized=%s', ('+61' + confirmed_phone[1:],))
        assert cur.fetchone()[0] == 2

    # Enquiry linking: choose an existing matched customer, second confirmation server-bound, no overwrites.
    shared_phone = mobile(9)
    p1 = save_new(admin, 'P1 Enquiry Match', shared_phone, f'case.p1-{run}@example.invalid')
    p2_email = f'case.p2-{run}@example.invalid'
    token = check_phone(admin, variant_intl(shared_phone), p2_email)['confirmationToken']
    p2 = save_new(admin, 'P2 Enquiry Match', variant_intl(shared_phone), p2_email,
                  duplicateConfirmationToken=token, duplicateReason='Same household line')
    eid = str(uuid.uuid4())
    created_enquiries.append(eid)
    handled_at = '2026-12-19 01:02:03'
    with db() as conn, conn.cursor() as cur:
        cur.execute('''INSERT INTO enquiries(id,title,phone,email,address,message,created_at,handled_at,handled_by,delivery)
                       VALUES(%s,'Synthetic Enquiry',%s,'','', 'Synthetic enquiry link test',UTC_TIMESTAMP(),%s,%s,'pending')''',
                    (eid, variant_intl(shared_phone), handled_at, me))
    data_before = {x['id']: x for x in admin.get('/api/customers').get_json() if x['id'] in (p1['id'], p2['id'], a['id'])}
    path = '/api/enquiries/' + eid + '/link'
    ok(staff.post(path, json=dict(customerId=p1['id'], confirm='yes')), 403)
    ok(anonymous.post(path, json=dict(customerId=p1['id'], confirm='yes')), 401)
    ok(admin.post(path, json=dict(customerId=p1['id'])), 400)
    ok(admin.post(path, json=dict(customerId=a['id'], confirm='yes')), 409)
    targets = {p1['id'], p2['id']}
    barrier = threading.Barrier(2)
    def link_worker(client, target):
        barrier.wait(timeout=10)
        return client.post(path, json=dict(customerId=target, confirm='yes'))
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(link_worker, admin, p1['id']), pool.submit(link_worker, admin2, p2['id'])]
        links = [f.result() for f in futures]
    assert sorted(r.status_code for r in links) == [200, 409], [(r.status_code, r.get_data(as_text=True)[:200]) for r in links]
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT customer_id,handled_at,handled_by,delivery FROM enquiries WHERE id=%s', (eid,))
        linked, still_handled, handler, delivery = cur.fetchone()
        assert linked in targets
        assert str(still_handled) == handled_at and handler == me and delivery == 'pending'
        cur.execute('SELECT title,phone,email,address FROM enquiries WHERE id=%s', (eid,))
        enquiry_row = cur.fetchone()
        assert enquiry_row == ('Synthetic Enquiry', variant_intl(shared_phone), '', '')
    after = {x['id']: x for x in admin.get('/api/customers').get_json() if x['id'] in targets}
    assert after == {k: v for k, v in data_before.items() if k in targets}
    repeated = ok(admin.post(path, json=dict(customerId=p2['id'] if linked == p1['id'] else p1['id'], confirm='yes')), 409).get_json()
    assert repeated['error'] == 'enquiry_already_linked'
    assert ok(admin.post('/api/enquiries/' + str(uuid.uuid4()) + '/link',
                         json=dict(customerId=p1['id'], confirm='yes')), 404)

    # A brand-new duplicate customer created from another enquiry links that enquiry in the same transaction.
    eid2 = str(uuid.uuid4())
    created_enquiries.append(eid2)
    with db() as conn, conn.cursor() as cur:
        cur.execute('''INSERT INTO enquiries(id,title,phone,email,address,message,created_at,delivery)
                       VALUES(%s,'Synthetic Enquiry Create',%s,'','','Synthetic duplicate create',UTC_TIMESTAMP(),'pending')''',
                    (eid2, shared_phone))
    from_enquiry = check_phone(admin, variant_intl(shared_phone), '')
    new_from_enquiry = save_new(admin, 'Created From Enquiry', variant_intl(shared_phone), '',
                                enquiryId=eid2, duplicateConfirmationToken=from_enquiry['confirmationToken'],
                                duplicateReason='Different person at the shared enquiry number')
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT customer_id,handled_at,handled_by FROM enquiries WHERE id=%s', (eid2,))
        assert cur.fetchone() == (new_from_enquiry['id'], None, None)
        cur.execute('SELECT reason,matched_customer_ids FROM customer_duplicate_confirmations WHERE customer_id=%s', (new_from_enquiry['id'],))
        reason, ids = cur.fetchone()
        assert reason.startswith('Different person') and {p1['id'], p2['id']} <= set(json.loads(ids))
    again = ok(admin.post('/api/enquiries/' + eid2 + '/link', json=dict(customerId=p1['id'], confirm='yes')), 409).get_json()
    assert again['error'] == 'enquiry_already_linked'
    ok(admin.post('/api/customers', json=dict(name=prefix + 'Enquiry Replay', phone=shared_phone,
       address='Street', enquiryId=eid2, duplicateConfirmationToken=from_enquiry['confirmationToken'],
       duplicateReason='Replay')), 409)
    print(f'PASS customer duplicate integration tests ({run}): AU normalization, protected detection, '
          'actor/input/match-bound confirmation, audit, create/edit, two matches, stale/change/replay rejects, '
          'concurrent create and confirmed create, admin/staff, enquiry link race/no overwrite/state preserved')


def cleanup():
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        cur.execute('SELECT id FROM customers WHERE name LIKE %s', (prefix + '%',))
        ids = [row[0] for row in cur.fetchall()]
        if ids:
            marks = ','.join(['%s'] * len(ids))
            cur.execute(f'DELETE FROM customer_duplicate_confirmations WHERE customer_id IN ({marks})', ids)
        cur.execute('DELETE FROM customer_duplicate_confirmations WHERE actor_id=%s', (second_admin_id,))
        if started is not None:
            cur.execute('DELETE FROM customer_duplicate_challenges WHERE actor_id IN (%s,%s,%s) AND created_at>=%s',
                        (me, staff_id, second_admin_id, started))
        for eid in created_enquiries:
            cur.execute('DELETE FROM enquiries WHERE id=%s', (eid,))
        if ids:
            marks = ','.join(['%s'] * len(ids))
            cur.execute(f'DELETE FROM customers WHERE id IN ({marks})', ids)
        cur.execute('DELETE FROM sessions WHERE user_id=%s', (second_admin_id,))
        cur.execute('DELETE FROM users WHERE id=%s', (second_admin_id,))
        conn.commit()


if __name__ == '__main__':
    try:
        main()
    finally:
        try:
            cleanup()
        except Exception as exc:
            print('cleanup failed:', type(exc).__name__, str(exc)[:200])
            raise
