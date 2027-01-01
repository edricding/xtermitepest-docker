"""Isolated CI integration tests for the five notification types.

Run only after dev.py in a disposable XT_ENV=ci database:
    python notifications_test.py
"""
import io
import json
import os
import subprocess
import sys
from archive import fixture_directory
import uuid
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from werkzeug.security import generate_password_hash

from xtapi import app, db
import notifications

if os.environ.get('XT_ENV') != 'ci':
    raise SystemExit('Notification integration tests only run with XT_ENV=ci')

password = os.environ['DEV_PASSWORD']
original_archive_dir = os.environ.get('XT_ARCHIVE_DIR')
run = uuid.uuid4().hex[:8]
today = notifications.adelaide_today()


def ok(response, status):
    if response.status_code != status:
        request = getattr(response, 'request', None)
        where = f'{request.method} {request.path}' if request else ''
        raise AssertionError(f'{where}: expected {status}, got {response.status_code}: '
                             f'{response.get_data(as_text=True)[:400]}')
    return response


def login(email, current_password=None):
    client = app.test_client()
    ok(client.post('/api/login', json=dict(email=email, password=current_password or password)), 204)
    return client


def who(client):
    return ok(client.get('/api/directory'), 200).json['me']


def picture(fmt='PNG'):
    file = io.BytesIO()
    Image.new('RGB', (200, 500), 'navy').save(file, fmt)
    file.seek(0)
    return file, 'sample.' + fmt.lower()


def summary(client):
    return ok(client.get('/api/notifications/summary'), 200).json


def all_notifications(client, **params):
    page, items = 1, []
    while True:
        query = dict(params, page=page, limit=10)
        result = ok(client.get('/api/notifications', query_string=query), 200).json
        assert result['page'] == page and result['limit'] == 10
        assert len(result['items']) <= 10
        items += result['items']
        if page >= result['pages']:
            return items
        page += 1


def for_subject(client, kind, key, value):
    return [item for item in all_notifications(client, types=kind)
            if item['payload'].get(key) == value]


def unread_for(client, kind, key, value):
    return [item for item in for_subject(client, kind, key, value) if item['unread']]


def pending_for(client, kind, key, value):
    return [item for item in for_subject(client, kind, key, value) if item['resolvedAt'] is None]


def booking_payload(customer, staff, day, time='09:00', pest='Termites', issue='Notification test'):
    return dict(customer=customer, staff=staff, day=str(day), time=time,
                place='Notification Test Site', pest=pest, issue=issue)


def create_booking(client, customer, staff, day, time='09:00', parent=''):
    payload = booking_payload(customer, staff, day, time, issue='Notification test')
    if parent:
        payload['parentVisitId'] = parent
    return ok(client.post('/api/services', json=payload), 201).json


def get_service(client, service_id):
    rows = ok(client.get('/api/services'), 200).json
    row = next((item for item in rows if item['id'] == service_id), None)
    assert row, f'Service {service_id} not visible'
    return row


def create_signed(manager, tech_client, customer, staff, day, time='09:00',
                  items=None, payment='cash', pest='Termites'):
    service = create_booking(manager, customer, staff, day, time)
    report = dict(quoteMode='onsite',diagnosis='Test inspection', work='Test treatment', payment=payment,
                  company=dict(name='Client value is ignored', phone='1', email='a@example.invalid'),
                  items=items or [dict(description='Notification test treatment', qty='1', unit='50.00')])
    draft = ok(tech_client.post(
        f"/api/services/{service['id']}/archive/inspection",
        data=dict(revision=service['revision'], report=json.dumps(report))), 200).json
    signed = ok(tech_client.post(
        f"/api/services/{service['id']}/archive/approve",
        data=dict(qrBox='[20,10,160]', revision=draft['revision'], name='Test Signer',
                  pricingAccepted='yes',consent='I agree to the test terms', signature=picture(), page=picture('JPEG'))), 200).json
    assert signed['inspectionReport']['approval']['name'] == 'Test Signer'
    return signed


def issue_invoice(manager, signed, items=None, issued_on=None, pay_by=None,
                  received='0', discount='0', reason=''):
    url = f"/api/services/{signed['id']}"
    settings = ok(manager.get(url + '/invoice-settings'), 200).json
    ledger = ok(manager.get('/api/ledger'), 200).json
    lines = [dict(item) for item in (items or signed['inspectionReport']['items'])]
    issued_on = issued_on or today
    pay_by = pay_by or issued_on
    bill = dict(invoiceNo=ledger['nextInvoice'], invoiceItems=lines, billTo='Notification Test',
                jobLocation='Notification Test Site', issuedOn=str(issued_on), payBy=str(pay_by),
                issuer=settings['company'], received=received, discount=discount, reason=reason)
    bill.update(settings.get('bank') or {})
    result = ok(manager.post(
        url + '/invoice',
        data=dict(settingsRevision=settings['revision'], qrBox='[20,10,160]',
                  invoice=json.dumps(bill), revision=signed['revision'], page=picture('JPEG'))), 201).json
    return result


def set_summary(client, service, stage, result, plan=''):
    current = get_service(client, service['id'])
    response = client.post(
        f"/api/services/{service['id']}/archive/summary",
        data=dict(revision=current['revision'], stage=stage, result=result, plan=plan, diagnosis='Test inspection', areas='Kitchen',
                  activity='Low', replaceBefore='yes', beforePhotos=picture(), photos=picture()))
    return ok(response, 200).json


def check_pest_report(manager, assigned, other, service):
    import io
    path = '/api/services/'+service['id']+'/pest-report'
    ok(other.get(path),403)
    ok(other.post(path,data={'action':'draft'}),403)
    meta = ok(assigned.get(path),200).json
    assert not meta['issued'] and meta['client']['address']==service['place']
    source = meta['source']
    assert source['pest'] == service['pest']
    assert source['inspection'] == service['diagnosis'] and source['proposal'] == service['work']
    assert source['items'] == [item['description'] for item in service['quoteItems']]
    assert set(source['photos']) == {'before','after'}
    draft = json.dumps(dict(id=service['id'],client=meta['client'],products=[],photos=[],
                            pests=[],jobTypes=['Ants'],findings='Test work')).encode()
    def submit(action,version,raw):
        field = 'draft' if action=='draft' else 'pdf'
        return assigned.post(path,data={'action':action,'version':version,'revision':meta['revision'],
                                        field:(io.BytesIO(raw),'report')})
    ok(submit('draft','',b''),400)
    version = ok(assigned.post(path,json=dict(action='draft',version='',revision=meta['revision'],
                                              draft=draft.decode())),200).json['version']
    assert ok(submit('draft',version,draft),200).json['version']==version
    ok(submit('draft','',draft),409)
    assert ok(manager.get(path),200).json['report']['findings']=='Test work'
    ok(submit('issue',version,b'%PDF-1.3 invalid %%EOF'),400)
    out = io.BytesIO()
    Image.new('RGB',(100,100),'white').save(out,'PDF')
    issued = ok(submit('issue',version,out.getvalue()),200).json['version']
    ok(submit('issue',version,out.getvalue()),409)  # lost response, same issue again
    endpoint = f"/api/services/{service['id']}/files/{issued}/deliver"
    ok(other.post(endpoint,json={'action':'share'}),403)
    ok(manager.post(endpoint.replace(issued,version),json={'action':'share'}),404)
    link = ok(manager.post(endpoint,json={'action':'share'}),200).json['path']
    assert ok(app.test_client().get(link),200).data == out.getvalue()
    from unittest.mock import patch
    with patch('mailer.configuration',return_value={'sender':'test@example.invalid','host':'localhost','port':25,'username':'','password':''}), patch('mailer._deliver') as send:
        ok(assigned.post(endpoint,json={'action':'email','recipient':'demo@example.invalid'}),204)
        assert next(send.call_args.args[1].iter_attachments()).get_payload(decode=True)==out.getvalue()
    assert ok(manager.get(path+'?pdf=1'),200).data==out.getvalue()
    ok(other.get(path+'?pdf=1'),403)
    ok(submit('draft',version,draft),409)
    void = dict(action='void', version=issued, revision=meta['revision'], confirmed='yes', reason='Correction')
    ok(other.post(path,data=void),403)
    ok(assigned.post(path,data=dict(void,reason='  ')),400)
    ok(assigned.post(path,data=dict(void,confirmed='no')),400)
    ok(assigned.post(path,data=void),200)
    ok(manager.post(path,data=void),409)
    ok(app.test_client().get(link),404)
    ok(manager.post(endpoint,json={'action':'share'}),404)
    old = path+'?voided='+issued
    ok(other.get(old),403)
    assert ok(manager.get(old),200).data == out.getvalue()
    assert ok(assigned.get(path),200).json['history'][0]['reason']=='Correction'
    new = ok(submit('draft',issued,draft),200).json['version']
    assert ok(submit('issue',new,out.getvalue()),200).json['version'] != issued
    ok(manager.post(path,data=void),409)
    assert ok(manager.get(old),200).data == out.getvalue()
    print('Pest report access, draft, conflict, PDF and lock PASS')


def check_rebook(manager,staff,customer,technician,other,day):
    for date in ('2027-10-03','2027-04-04'):
        bad=booking_payload(customer,technician,date,'02:30')
        assert ok(manager.post('/api/services',json=bad),400).json['error']=='adelaide_clock_change'
        ok(manager.post('/api/services',json=dict(bad,time='03:00')),201)
    for outcome in ('followup','revisit'):
        parent=create_signed(manager,staff,customer,technician,day)
        set_summary(staff,parent,outcome,'Test','Return')
        uid=parent['id']
        body=dict(booking_payload(customer,other,day+timedelta(days=1)),parentVisitId=uid,bookingType=outcome)
        child=ok(manager.post('/api/services',json=body),201).json
        assert get_service(staff,uid)['scheduledElsewhere']
        cancel=dict(operation='cancel',confirmed='yes',reason='Unavailable',revision=child['revision'])
        ok(manager.post('/api/services/'+child['id']+'/manage',json=cancel),204)
        assert not get_service(staff,uid).get('scheduledElsewhere')
        assert len(pending_for(staff,'followup.required','serviceId',uid))==1
        replacement=ok(manager.post('/api/services',json=body),201).json
        assert replacement['id']!=child['id'] and get_service(manager,child['id'])['parentVisitId']==uid
        assert not pending_for(staff,'followup.required','serviceId',uid)
        ok(manager.post('/api/services',json=body),409)


def check_management(manager,staff,other,customer,technician,day):
    v=create_booking(manager,customer,technician,day)
    url='/api/services/'+v['id']
    def change(client,row,op,status,**extra):
        body=dict(operation=op,revision=row['revision'],confirmed='yes',reason='Schedule test')
        ok(client.post(url+'/manage',json={**body,**extra}),status)
        return get_service(manager,v['id'])
    for action in ('reschedule','hold','cancel'):
        change(other,v,action,403)
        change(staff,v,action,400,reason=' ')
        change(staff,v,action,400,confirmed='no')
    change(manager,v,'cancel',400,reason='  ')
    change(manager,v,'cancel',400,confirmed='no')
    moved=change(staff,v,'reschedule',204,day=str(day),time='14:30')
    assert moved['time']=='14:30' and moved['code']==v['code']
    with db() as conn,conn.cursor() as cur:
        cur.execute('SELECT id,name FROM users WHERE id IN (%s,%s)',(technician,who(manager)))
        names=dict(cur.fetchall())
    assert moved['managementActor']==names[technician]
    first_hold=change(staff,moved,'hold',204)
    assert first_hold['managementActor']==names[technician]
    restored=change(manager,first_hold,'resume',204)
    held=change(manager,restored,'hold',204)
    assert held['managementActor']==names[who(manager)]
    change(staff,held,'resume',403)
    change(manager,moved,'cancel',409)
    change(manager,held,'reschedule',409,day=str(day),time='12:30')
    ok(staff.post(url+'/archive/inspection',data=dict(revision=held['revision'])),409)
    ok(manager.put(url,json=dict(action='booking',revision=held['revision'])),409)
    resumed=change(manager,held,'resume',204)
    assert resumed['management']=='rescheduled' and resumed['stage']==v['stage']
    assert resumed['managementActor']==names[technician]
    cancelled=change(staff,resumed,'cancel',204)
    assert cancelled['managementActor']==names[technician]
    with db() as conn,conn.cursor() as cur:
        cur.execute("SELECT operation,actor_id,reason,before_at,after_at,created_at FROM service_actions WHERE service_id=%s ORDER BY id",(v['id'],))
        events=cur.fetchall()
        assert [e[0] for e in events]==['reschedule','hold','resume','hold','resume','cancel']
        assert [e[1] for e in events]==[technician,technician,who(manager),who(manager),who(manager),technician]
        assert all(e[2]=='Schedule test' and all(e[3:]) for e in events)
        assert events[0][3]!=events[0][4]
    assert cancelled['management']=='cancelled'
    change(manager,cancelled,'resume',409)


def main():
    # Unauthenticated access must fail before any notification data is queried.
    anonymous = app.test_client()
    ok(anonymous.get('/api/notifications/summary'), 401)
    ok(anonymous.get('/api/notifications'), 401)
    ok(anonymous.post('/api/notifications/read-all', json={}), 401)
    ok(anonymous.post('/api/notifications/123/read', json={}), 401)

    manager = login('admin@example.invalid')
    admin_id = who(manager)
    assert admin_id == 'admin'
    second_admin_email = f'notif-admin-{run}@example.invalid'
    second_admin_id = str(uuid.uuid4())
    inactive_admin_id = str(uuid.uuid4())
    numeric_run = int(run, 16)
    with db() as conn, conn.cursor() as cur:
        for uid, email, name, no, active in (
                (second_admin_id, second_admin_email, 'Notification Admin', 'XT' + str(numeric_run * 10 + 1), 1),
                (inactive_admin_id, f'notif-inactive-{run}@example.invalid', 'Inactive Admin',
                 'XT' + str(numeric_run * 10 + 2), 0)):
            cur.execute("""INSERT INTO users(id,email,password_hash,name,role,active,employee_no,avatar)
                           VALUES(%s,%s,%s,%s,'admin',%s,%s,'default')""",
                        (uid, email, generate_password_hash(password, method='scrypt:32768:8:1'),
                         name, active, no))
    second_admin = login(second_admin_email)

    staff = {}
    for label in ('a', 'b', 'c'):
        email = f'notif-{label}-{run}@example.invalid'
        ok(manager.post('/api/accounts/create', json=dict(
            name=f'Notification Staff {label.upper()}', email=email, role='staff',
            passwordMode='custom', password=password, confirm=password)), 204)
        staff[label] = dict(client=login(email), email=email)
        staff[label]['id'] = who(staff[label]['client'])
    a, b, c = (staff[key]['client'] for key in ('a', 'b', 'c'))
    a_id, b_id, c_id = (staff[key]['id'] for key in ('a', 'b', 'c'))
    assert len({a_id, b_id, c_id, admin_id, second_admin_id}) == 5

    customer = ok(manager.post('/api/customers', json=dict(
        name=f'Notification Customer {run}', phone=f'04{int(run,16)%100000000:08d}',
        address=f'{run} Test Street, Adelaide', notes='Notification test customer')), 201).json
    customer_id = customer['id']
    future = today + timedelta(days=30)

    # Self-assignment notifies the assigned administrator once, even after an edit.
    own = create_booking(manager, customer_id, admin_id, future, '08:30')
    own_id = own['id']
    notices = for_subject(manager, 'service.assigned', 'serviceId', own_id)
    assert len(notices) == 1 and notices[0]['unread']
    assert not for_subject(second_admin, 'service.assigned', 'serviceId', own_id)
    edit = dict(booking_payload(customer_id, admin_id, future, '08:30'),
                issue='Updated note', action='booking', revision=own['revision'])
    ok(manager.put(f'/api/services/{own_id}', json=edit), 200)
    assert [n['id'] for n in for_subject(manager, 'service.assigned', 'serviceId', own_id)] == [notices[0]['id']]

    # A. Assignment, note edits, reassignment and reassignment back.
    assert summary(a)['unread'] == 0 and summary(b)['unread'] == 0
    service_a = create_booking(manager, customer_id, a_id, future, '09:00')
    s1_id = service_a['id']
    first_a = for_subject(a, 'service.assigned', 'serviceId', s1_id)
    assert len(first_a) == 1 and first_a[0]['unread'] and first_a[0]['state'] == 'info'
    payload = first_a[0]['payload']
    assert payload == dict(serviceId=s1_id, code=service_a['code'],
                           customerName=customer['name'], day=str(future), time='09:00', pest='Termites')
    assert summary(a)['unread'] == 1 and summary(b)['unread'] == 0
    assert for_subject(manager, 'service.assigned', 'serviceId', s1_id) == []
    assert for_subject(b, 'service.assigned', 'serviceId', s1_id) == []
    assert ok(b.post(f"/api/notifications/{first_a[0]['id']}/read", json={}), 404)
    assert summary(a)['unread'] == 1

    edited = dict(booking_payload(customer_id, a_id, future, '09:00'), issue='A different note',
                  action='booking', revision=service_a['revision'])
    service_a = ok(manager.put(f"/api/services/{s1_id}", json=edited), 200).json
    assert [row['id'] for row in for_subject(a, 'service.assigned', 'serviceId', s1_id)] == [first_a[0]['id']]
    assert summary(a)['unread'] == 1

    reassigned_b = dict(booking_payload(customer_id, b_id, future, '09:00'), issue='A different note',
                        action='booking', revision=service_a['revision'])
    service_b = ok(manager.put(f"/api/services/{s1_id}", json=reassigned_b), 200).json
    assert all(row['id'] != s1_id for row in ok(a.get('/api/services'), 200).json)
    assert for_subject(a, 'service.assigned', 'serviceId', s1_id) == []
    ok(a.post(f"/api/notifications/{first_a[0]['id']}/read", json={}), 404)
    ok(a.get(f"/api/services/{s1_id}/invoice-settings"), 403)
    b_assigned = for_subject(b, 'service.assigned', 'serviceId', s1_id)
    assert len(b_assigned) == 1 and b_assigned[0]['id'] != first_a[0]['id'] and b_assigned[0]['unread']
    assert for_subject(manager, 'service.assigned', 'serviceId', s1_id) == []

    reassigned_a = dict(booking_payload(customer_id, a_id, future, '09:00'), issue='A different note',
                        action='booking', revision=service_b['revision'])
    service_a = ok(manager.put(f"/api/services/{s1_id}", json=reassigned_a), 200).json
    ok(manager.put(f"/api/services/{s1_id}", json=reassigned_a), 409)
    assert summary(b)['unread'] == 0 and for_subject(b, 'service.assigned', 'serviceId', s1_id) == []
    third_a = for_subject(a, 'service.assigned', 'serviceId', s1_id)
    assert len(third_a) == 1 and third_a[0]['id'] not in (first_a[0]['id'], b_assigned[0]['id'])
    assert third_a[0]['unread'] and summary(a)['unread'] == 1

    # Staff cannot book for themselves or another technician.
    before = summary(a)['unread']
    for technician in (a_id,b_id):
        ok(a.post('/api/services',json=booking_payload(customer_id,technician,future,'10:00')),403)
    assert summary(a)['unread'] == before
    employee_created = create_booking(manager, customer_id, b_id, future, '10:30')
    assert all(row['id'] != employee_created['id'] for row in ok(a.get('/api/services'), 200).json)
    assert for_subject(a, 'service.assigned', 'serviceId', employee_created['id']) == []
    created_for_b = for_subject(b, 'service.assigned', 'serviceId', employee_created['id'])
    assert len(created_for_b) == 1 and created_for_b[0]['unread']
    assert created_for_b[0]['payload']['code'] == employee_created['code']

    # Notification insert failure rolls back the booking transaction.
    services_before = len(ok(manager.get('/api/services'), 200).json)
    b_before = len(all_notifications(b, types='service.assigned'))
    with patch('notifications.service_assigned', side_effect=RuntimeError('notification insert failed')):
        with patch.dict(app.config, TESTING=True):
            try:
                manager.post('/api/services', json=booking_payload(customer_id, b_id, future, '11:00'))
            except RuntimeError:
                pass
            else:
                raise AssertionError('Expected notification insert failure')
    assert len(ok(manager.get('/api/services'), 200).json) == services_before
    assert len(all_notifications(b, types='service.assigned')) == b_before

    # B. Signed report notifications, retries, upload failure and admin/tech dedupe.
    report = dict(quoteMode='onsite',diagnosis='Test inspection', work='Test treatment', payment='cash',
                  company=dict(name='Ignored', phone='1', email='a@example.invalid'),
                  items=[dict(description='Notification test treatment', qty='1', unit='50.00')])
    draft = ok(a.post(f'/api/services/{s1_id}/archive/inspection',
                      data=dict(revision=service_a['revision'], report=json.dumps(report))), 200).json
    sign = dict(qrBox='[20,10,160]', revision=draft['revision'], name='Test Signer',
                pricingAccepted='yes',consent='I agree to the test terms')
    with patch('remote_sign.build', side_effect=OSError('simulated PDF archive failure')):
        with patch.dict(app.config, TESTING=True):
            try:
                a.post(f'/api/services/{s1_id}/archive/approve',
                       data=dict(sign, signature=picture(), page=picture('JPEG')))
            except OSError:
                pass
            else:
                raise AssertionError('Expected archive failure')
    assert for_subject(a, 'inspection.signed', 'serviceId', s1_id) == []
    assert for_subject(manager, 'inspection.signed', 'serviceId', s1_id) == []
    assert get_service(a, s1_id)['stage'] == 'unsigned'
    ok(a.get(f'/api/services/{s1_id}/pest-report'),409)
    ok(a.post(f'/api/services/{s1_id}/invoice',data=dict(revision=get_service(a,s1_id)['revision'])),409)

    signed_a = ok(a.post(f'/api/services/{s1_id}/archive/approve',
                         data=dict(sign, signature=picture(), page=picture('JPEG'))), 200).json
    for client in (a, manager, second_admin):
        rows = for_subject(client, 'inspection.signed', 'serviceId', s1_id)
        assert len(rows) == 1 and rows[0]['unread'] and rows[0]['state'] == 'info'
        signed_payload = rows[0]['payload']
        assert signed_payload['code'] == service_a['code'] and signed_payload['customerName'] == customer['name']
        assert signed_payload['quoteCents'] == 5000 and signed_payload['signedAt'].endswith('Z')
    assert for_subject(b, 'inspection.signed', 'serviceId', s1_id) == []
    ok(a.post(f'/api/services/{s1_id}/archive/approve',
              data=dict(sign, signature=picture(), page=picture('JPEG'))), 409)
    for client in (a, manager, second_admin):
        assert len(for_subject(client, 'inspection.signed', 'serviceId', s1_id)) == 1

    dedupe_signed = create_signed(manager, second_admin, customer_id, second_admin_id, future, '11:30', pest='Spiders')
    for client in (manager, second_admin):
        assert len(for_subject(client, 'inspection.signed', 'serviceId', dedupe_signed['id'])) == 1
    assert for_subject(a, 'inspection.signed', 'serviceId', dedupe_signed['id']) == []

    # C. Follow-up notifications, text edits, closure, a new round and a child order.
    ok(a.get('/api/services/'+signed_a['id']+'/pest-report'),200)
    mobile = app.test_client()
    ok(mobile.post('/api/login',json=dict(email=staff['a']['email'],password=password,mode='field')),204)
    mobile_path = '/api/services/'+signed_a['id']+'/pest-report'
    ok(mobile.get(mobile_path),200)
    ok(mobile.post(mobile_path,data={'action':'upload'}),409)
    ok(mobile.post(mobile_path,data={'action':'draft'}),409)
    before_admin2 = summary(second_admin)['unread']
    s1_summary = set_summary(a, signed_a, 'followup', 'Treatment complete; monitor',
                             'Apply bait in two weeks')
    check_pest_report(manager,a,b,get_service(manager,signed_a["id"]))
    assert next(v for v in ok(mobile.get('/api/services'),200).json if v['id']==signed_a['id'])['pestIssuedAt']
    assert ok(mobile.get(mobile_path+'?pdf=1'),200).data.startswith(b'%PDF')
    ok(b.get(mobile_path+'?pdf=1',headers={'X-Field-Workspace':'manage'}),403)
    first_follow = {}
    for client in (a, manager, second_admin):
        rows = pending_for(client, 'followup.required', 'serviceId', s1_id)
        assert len(rows) == 1 and rows[0]['state'] == 'pending' and rows[0]['unread']
        assert rows[0]['payload']['plan'] == 'Apply bait in two weeks'
        assert rows[0]['payload']['customerName'] == customer['name']
        assert rows[0]['payload']['pest'] == 'Termites'
        first_follow[client] = rows[0]
    assert for_subject(b, 'followup.required', 'serviceId', s1_id) == []
    assert summary(second_admin)['unread'] == before_admin2 + 1

    s1_summary = set_summary(a, signed_a, 'followup', 'Treatment complete; monitor',
                             'Apply bait in three weeks')
    for client, old in first_follow.items():
        rows = pending_for(client, 'followup.required', 'serviceId', s1_id)
        assert len(rows) == 1 and rows[0]['id'] == old['id']
        assert rows[0]['payload']['plan'] == 'Apply bait in three weeks'
    admin_follow = first_follow[manager]
    ok(manager.post(f"/api/notifications/{admin_follow['id']}/read", json={}), 204)
    still_read = next(item for item in pending_for(manager, 'followup.required', 'serviceId', s1_id)
                      if item['id'] == admin_follow['id'])
    assert still_read['readAt'] and still_read['unread'] is False and still_read['resolvedAt'] is None
    s1_summary = set_summary(a, signed_a, 'followup', 'Treatment complete; monitor',
                             'Apply bait in four weeks')
    refreshed = next(item for item in pending_for(manager, 'followup.required', 'serviceId', s1_id)
                     if item['id'] == admin_follow['id'])
    assert refreshed['readAt'] and refreshed['payload']['plan'] == 'Apply bait in four weeks'

    set_summary(a, signed_a, 'closed', 'Completed')
    for client, old in first_follow.items():
        rows = for_subject(client, 'followup.required', 'serviceId', s1_id)
        row = next(item for item in rows if item['id'] == old['id'])
        assert row['resolvedAt'] is not None and row['readAt'] is not None and row['state'] == 'resolved'
    assert summary(second_admin)['unread'] == before_admin2
    assert pending_for(a, 'followup.required', 'serviceId', s1_id) == []

    set_summary(a, signed_a, 'followup', 'Follow-up needed again', 'Second round plan')
    second_round = {}
    for client in (a, manager, second_admin):
        rows = pending_for(client, 'followup.required', 'serviceId', s1_id)
        assert len(rows) == 1 and rows[0]['id'] != first_follow[client]['id']
        assert rows[0]['unread'] and rows[0]['payload']['plan'] == 'Second round plan'
        second_round[client] = rows[0]

    linked = dict(booking_payload(customer_id, a_id, future + timedelta(days=1)),
                  parentVisitId=s1_id)
    ok(manager.post('/api/services', json=dict(linked, bookingType='new')), 400)
    ok(manager.post('/api/services', json=dict(linked, bookingType='revisit')), 409)
    child = ok(manager.post('/api/services', json=dict(linked, bookingType='followup')), 201).json
    for client in (a, manager, second_admin):
        assert pending_for(client, 'followup.required', 'serviceId', s1_id) == []
        row = next(item for item in for_subject(client, 'followup.required', 'serviceId', s1_id)
                   if item['id'] == second_round[client]['id'])
        assert row['resolvedAt'] is not None
    ok(manager.post(f'/api/services/{s1_id}/archive/summary', data=dict(
        revision=get_service(manager, s1_id)['revision'], stage='closed', result='Locked',
        photos=picture())), 409)

    # Sign the actual child created above, then review it.
    report = dict(quoteMode='onsite',diagnosis='Child inspection', work='Child treatment', payment='cash',
                  company=dict(name='Ignored', phone='1', email='a@example.invalid'),
                  items=[dict(description='Child treatment', qty='1', unit='60.00')])
    child_draft = ok(a.post(f'/api/services/{child["id"]}/archive/inspection',
                            data=dict(revision=child['revision'], report=json.dumps(report))), 200).json
    child_signed = ok(a.post(f'/api/services/{child["id"]}/archive/approve', data=dict(
        qrBox='[20,10,160]', revision=child_draft['revision'], name='Child Signer',
        pricingAccepted='yes',consent='I agree', signature=picture(), page=picture('JPEG'))), 200).json
    path = '/api/services/'+child_signed['id']+'/pest-report'
    meta = ok(mobile.get(path),200).json
    def upload(client,raw,name='final.pdf'):
        return client.post(path,data=dict(action='upload',version=meta['version'],revision=meta['revision'],
                                         pdf=(io.BytesIO(raw),name)))
    final = io.BytesIO()
    Image.new('RGB',(120,90),'white').save(final,'PDF')
    raw = final.getvalue()
    ok(upload(b,raw),403)
    ok(upload(mobile,b'%PDF-invalid %%EOF'),400)
    ok(upload(mobile,raw,'file.png'),400)
    from pypdf import PdfWriter
    from pypdf.generic import ArrayObject, NameObject, NullObject, DictionaryObject
    writer = PdfWriter()
    first = writer.add_blank_page(300,400)
    writer.add_blank_page(300,400)
    def with_open(value):
        writer.root_object[NameObject('/OpenAction')] = value
        stream = io.BytesIO()
        writer.write(stream)
        return stream.getvalue()
    unsafe = with_open(DictionaryObject({NameObject('/S'):NameObject('/JavaScript')}))
    assert ok(upload(mobile,unsafe),400).json['pdfError'] == 'restricted'
    raw = with_open(ArrayObject([first.indirect_reference,NameObject('/FitH'),NullObject()]))
    assert ok(upload(mobile,raw),200).json['issued']
    assert ok(manager.get(path+'?pdf=1'),200).data == raw
    assert ok(mobile.get(path),200).json['issued']
    ok(upload(manager,raw),409)
    set_summary(a, child_signed, 'followup', 'Child needs follow-up', 'Child follow-up plan')

    for client in (a, manager, second_admin):
        rows = pending_for(client, 'followup.required', 'serviceId', child['id'])
        assert len(rows) == 1 and rows[0]['unread'] and rows[0]['id'] != second_round[client]['id']
        assert rows[0]['payload']['plan'] == 'Child follow-up plan'
    assert for_subject(b, 'followup.required', 'serviceId', child['id']) == []

    # D. Overdue invoices: partial payment, idempotent checks, read != resolved, payment and void.
    overdue_one = create_signed(manager, a, customer_id, a_id, future, '12:00')
    invoice_one = issue_invoice(manager, overdue_one, issued_on=today - timedelta(days=10),
                                pay_by=today - timedelta(days=5), received='5')
    invoice_one_id = next(row['invoiceId'] for row in ok(manager.get('/api/ledger'), 200).json['bills']
                          if row['invoiceNo'] == invoice_one['invoiceNo'])
    assert invoice_one['cents'] == 5000 and invoice_one['paidCents'] == 500 and invoice_one['paymentState'] == 'open'
    assert for_subject(manager, 'invoice.overdue', 'invoiceId', invoice_one_id) == []
    assert for_subject(second_admin, 'invoice.overdue', 'invoiceId', invoice_one_id) == []

    def db_state():
        with db() as conn, conn.cursor() as cur:
            cur.execute('SELECT id,quantity,stock_value FROM products ORDER BY id')
            stock = cur.fetchall()
            cur.execute('SELECT number,status,paid_cents,voided_at FROM invoices ORDER BY number')
            invoices = cur.fetchall()
            cur.execute('SELECT invoice_id,amount_cents FROM payments ORDER BY id')
            payments = cur.fetchall()
            cur.execute("SELECT COUNT(*) FROM invoice_voids")
            voids = cur.fetchone()[0]
        return stock, invoices, payments, voids

    stock_before, invoices_before, payments_before, voids_before = db_state()
    script = str(Path(__file__).with_name('notifications.py'))
    processes = [subprocess.Popen([sys.executable, script, 'check'], stdout=subprocess.PIPE,
                                  stderr=subprocess.PIPE, text=True) for _ in range(2)]
    outputs = [process.communicate(timeout=60) for process in processes]
    assert all(process.returncode == 0 for process in processes), outputs
    assert any('Notification check complete' in out or 'skipped' in out for out, _ in outputs)

    for client in (manager, second_admin):
        rows = for_subject(client, 'invoice.overdue', 'invoiceId', invoice_one_id)
        assert len(rows) == 1 and rows[0]['unread'] and rows[0]['state'] == 'pending'
        data = rows[0]
        assert data['payload']['invoiceNo'] == invoice_one['invoiceNo']
        assert data['payload']['serviceCode'] == overdue_one['code']
        assert data['payload']['customerName'] == customer['name']
        assert data['payload']['outstandingCents'] == 4500
        assert data['payload']['dueDate'] == str(today - timedelta(days=5))
        assert data['overdueDays'] == 5
    assert for_subject(a, 'invoice.overdue', 'invoiceId', invoice_one_id) == []
    assert db_state() == (stock_before, invoices_before, payments_before, voids_before)
    assert notifications.run_checks() == dict(overdue=0, low_stock=0, followup=0)
    for client in (manager, second_admin):
        assert len(for_subject(client, 'invoice.overdue', 'invoiceId', invoice_one_id)) == 1
    assert db_state() == (stock_before, invoices_before, payments_before, voids_before)

    unread_before = summary(manager)['unread']
    overdue_notice = for_subject(manager, 'invoice.overdue', 'invoiceId', invoice_one_id)[0]
    ok(manager.post(f"/api/notifications/{overdue_notice['id']}/read", json={}), 204)
    after_read = for_subject(manager, 'invoice.overdue', 'invoiceId', invoice_one_id)[0]
    assert after_read['readAt'] and after_read['unread'] is False
    assert after_read['resolvedAt'] is None and after_read['state'] == 'pending'
    assert summary(manager)['unread'] == unread_before - 1
    assert next(row for row in ok(manager.get('/api/ledger'), 200).json['bills']
                if row['invoiceNo'] == invoice_one['invoiceNo'])['paymentState'] == 'open'

    ok(manager.post('/api/invoices/status', json=dict(
        number=invoice_one['invoiceNo'], state='paid', expected='open', expectedPaid='500', restock='yes')), 204)
    for client in (manager, second_admin):
        row = for_subject(client, 'invoice.overdue', 'invoiceId', invoice_one_id)[0]
        assert row['resolvedAt'] is not None and row['readAt'] is not None and row['state'] == 'resolved'
    assert notifications.run_checks() == dict(overdue=0, low_stock=0, followup=0)
    for client in (manager, second_admin):
        rows = for_subject(client, 'invoice.overdue', 'invoiceId', invoice_one_id)
        assert len(rows) == 1 and rows[0]['resolvedAt'] is not None
    assert for_subject(a, 'invoice.overdue', 'invoiceId', invoice_one_id) == []

    overdue_two = create_signed(manager, a, customer_id, a_id, future, '13:00')
    invoice_two = issue_invoice(manager, overdue_two, issued_on=today - timedelta(days=8),
                                pay_by=today - timedelta(days=2), received='0')
    invoice_two_id = next(row['invoiceId'] for row in ok(manager.get('/api/ledger'), 200).json['bills']
                          if row['invoiceNo'] == invoice_two['invoiceNo'])
    notifications.run_checks()
    for client in (manager, second_admin):
        assert len(pending_for(client, 'invoice.overdue', 'invoiceId', invoice_two_id)) == 1
    ok(manager.post('/api/invoices/status', json=dict(
        number=invoice_two['invoiceNo'], state='cancelled', expected='open', restock='yes')), 204)
    for client in (manager, second_admin):
        assert pending_for(client, 'invoice.overdue', 'invoiceId', invoice_two_id) == []
    notifications.run_checks()
    for client in (manager, second_admin):
        rows = for_subject(client, 'invoice.overdue', 'invoiceId', invoice_two_id)
        assert len(rows) == 1 and rows[0]['resolvedAt'] is not None

    already_paid = create_signed(manager, a, customer_id, a_id, future, '13:30')
    paid_invoice = issue_invoice(manager, already_paid, issued_on=today - timedelta(days=6),
                                 pay_by=today - timedelta(days=1), received='50')
    assert paid_invoice['paymentState'] == 'paid'
    paid_invoice_id = next(row['invoiceId'] for row in ok(manager.get('/api/ledger'), 200).json['bills']
                           if row['invoiceNo'] == paid_invoice['invoiceNo'])
    cancelled_before_check = create_signed(manager, a, customer_id, a_id, future, '14:00')
    cancelled_invoice = issue_invoice(manager, cancelled_before_check, issued_on=today - timedelta(days=6),
                                      pay_by=today - timedelta(days=1), received='0')
    cancelled_invoice_id = next(row['invoiceId'] for row in ok(manager.get('/api/ledger'), 200).json['bills']
                                if row['invoiceNo'] == cancelled_invoice['invoiceNo'])
    ok(manager.post('/api/invoices/status', json=dict(
        number=cancelled_invoice['invoiceNo'], state='cancelled', expected='open', restock='yes')), 204)
    notifications.run_checks()
    for client in (manager, second_admin):
        assert for_subject(client, 'invoice.overdue', 'invoiceId', paid_invoice_id) == []
        assert for_subject(client, 'invoice.overdue', 'invoiceId', cancelled_invoice_id) == []

    # E. Low-stock thresholds on consumables only, alert cycles, resolution and threshold edits.
    base_product = dict(op='new', type='consumable', name=f'Notification Gel {run}', brand='TestBrand',
                        unit='box', price='10', cost='2', qty='0', lowStockThreshold='10')
    for bad in ('-1', '1.5', 'abc', '4294967296'):
        ok(manager.post('/api/products', json=dict(base_product, lowStockThreshold=bad)), 400)
    ok(manager.post('/api/products', json=dict(base_product, type='equipment')), 400)
    product_id = ok(manager.post('/api/products', json=dict(
        base_product, qty='12', notes='Notification test product')), 200).json['id']

    def stock_item(qty='3'):
        return dict(description=f'TestBrand · Notification Gel {run}', stockId=product_id, qty=qty, unit='10')

    def product_row():
        return next(row for row in ok(manager.get('/api/ledger'), 200).json['inventory']
                    if row['id'] == product_id)

    assert product_row()['lowStockThreshold'] == 10 and product_row()['qty'] == 12
    for client in (manager, second_admin, a, b):
        assert for_subject(client, 'stock.low', 'productId', product_id) == []

    first_stock_invoice = create_signed(manager, a, customer_id, a_id, future, '14:30', items=[stock_item()])
    issue_invoice(manager, first_stock_invoice)
    assert product_row()['qty'] == 9
    for client in (manager, second_admin):
        rows = pending_for(client, 'stock.low', 'productId', product_id)
        assert len(rows) == 1 and rows[0]['unread'] and rows[0]['state'] == 'pending'
        assert rows[0]['payload'] == dict(productId=product_id, name=f'Notification Gel {run}',
                                            brand='TestBrand', unit='box', qty=9, threshold=10)
    low_first = {client: pending_for(client, 'stock.low', 'productId', product_id)[0]
                 for client in (manager, second_admin)}
    for client in (a, b):
        assert for_subject(client, 'stock.low', 'productId', product_id) == []

    second_stock_invoice = create_signed(manager, a, customer_id, a_id, future, '14:30', items=[stock_item('2')])
    issue_invoice(manager, second_stock_invoice)
    assert product_row()['qty'] == 7
    for client in (manager, second_admin):
        rows = pending_for(client, 'stock.low', 'productId', product_id)
        assert len(rows) == 1 and rows[0]['id'] == low_first[client]['id']
        assert rows[0]['payload']['qty'] == 7
        assert rows[0]['unread'] is True

    current = product_row()
    ok(manager.post('/api/products', json=dict(op='receive', id=product_id, revision=current['revision'],
                                               qty='13', cost='2')), 200)
    assert product_row()['qty'] == 20
    for client in (manager, second_admin):
        assert pending_for(client, 'stock.low', 'productId', product_id) == []
        old = next(row for row in for_subject(client, 'stock.low', 'productId', product_id)
                   if row['id'] == low_first[client]['id'])
        assert old['resolvedAt'] is not None and old['readAt'] is not None

    third_stock_invoice = create_signed(manager, a, customer_id, a_id, future, '14:30',
        items=[dict(description=f'TestBrand · Notification Gel {run}', stockId=product_id, qty='10', unit='10')])
    issue_invoice(manager, third_stock_invoice)
    assert product_row()['qty'] == 10
    for client in (manager, second_admin):
        rows = pending_for(client, 'stock.low', 'productId', product_id)
        assert len(rows) == 1 and rows[0]['id'] != low_first[client]['id'] and rows[0]['payload']['qty'] == 10
    low_second = {client: pending_for(client, 'stock.low', 'productId', product_id)[0]
                  for client in (manager, second_admin)}

    def edit_product(threshold):
        row = product_row()
        return manager.post('/api/products', json=dict(
            op='edit', id=product_id, revision=row['revision'], name=row['name'], brand=row['brand'],
            notes=row['notes'], price='10', lowStockThreshold=threshold))

    ok(edit_product('5'), 200)
    for client in (manager, second_admin):
        assert pending_for(client, 'stock.low', 'productId', product_id) == []
    ok(edit_product('10'), 200)
    for client in (manager, second_admin):
        rows = pending_for(client, 'stock.low', 'productId', product_id)
        assert len(rows) == 1 and rows[0]['id'] != low_second[client]['id']
    row = product_row()
    ok(manager.post('/api/products', json=dict(op='archive', id=product_id, revision=row['revision'])), 200)
    for client in (manager, second_admin):
        assert pending_for(client, 'stock.low', 'productId', product_id) == []

    zero_id = ok(manager.post('/api/products', json=dict(
        op='new', type='consumable', name=f'Notification Zero {run}', brand='', unit='box',
        price='5', cost='1', qty='0', lowStockThreshold='0')), 200).json['id']

    def zero_row():
        return next(row for row in ok(manager.get('/api/ledger'), 200).json['inventory'] if row['id'] == zero_id)

    for client in (manager, second_admin):
        rows = pending_for(client, 'stock.low', 'productId', zero_id)
        assert len(rows) == 1 and rows[0]['payload']['threshold'] == 0 and rows[0]['payload']['qty'] == 0
    zero_first = {client: pending_for(client, 'stock.low', 'productId', zero_id)[0]
                  for client in (manager, second_admin)}

    def edit_zero(threshold):
        row = zero_row()
        return manager.post('/api/products', json=dict(
            op='edit', id=zero_id, revision=row['revision'], name=row['name'], brand='',
            notes='', price='5', lowStockThreshold=threshold))

    ok(edit_zero(''), 200)
    for client in (manager, second_admin):
        assert pending_for(client, 'stock.low', 'productId', zero_id) == []
    ok(edit_zero('0'), 200)
    for client in (manager, second_admin):
        rows = pending_for(client, 'stock.low', 'productId', zero_id)
        assert len(rows) == 1 and rows[0]['id'] != zero_first[client]['id']
    row = zero_row()
    ok(manager.post('/api/products', json=dict(op='archive', id=zero_id, revision=row['revision'])), 200)

    # F. Read state, read-all isolation and persistence. Marking read never resolves business.
    b_baseline = create_booking(manager, customer_id, b_id, future, '15:00')
    a_before, b_before, c_before = summary(a)['unread'], summary(b)['unread'], summary(c)['unread']
    c_one = create_booking(manager, customer_id, c_id, future, '15:10')
    c_two = create_booking(manager, customer_id, c_id, future, '15:20')
    assert summary(c)['unread'] == c_before + 2
    latest_c = summary(c)['recent'][0]
    ok(c.post(f"/api/notifications/{latest_c['id']}/read", json={}), 204)
    assert summary(c)['unread'] == c_before + 1
    assert next(item for item in all_notifications(c) if item['id'] == latest_c['id'])['readAt'] is not None
    ok(c.post(f"/api/notifications/{latest_c['id']}/read", json={}), 204)
    ok(c.post('/api/notifications/read-all', json={}), 204)
    assert summary(c)['unread'] == 0
    c_items = all_notifications(c)
    assert all(item['readAt'] is not None and item['unread'] is False for item in c_items)
    assert all(item['resolvedAt'] is None and item['state'] == 'info'
               for item in c_items if item['type'] == 'service.assigned')
    assert summary(a)['unread'] == a_before and summary(b)['unread'] == b_before
    assert all(item['payload'].get('serviceId') not in (c_one['id'], c_two['id']) for item in all_notifications(a))
    assert all(item['payload'].get('serviceId') not in (c_one['id'], c_two['id']) for item in all_notifications(b))

    # Combined API filters, search, stable ordering and pagination.
    first_page = ok(manager.get('/api/notifications', query_string=dict(limit=10)), 200).json
    assert len(first_page['items']) == 10 and first_page['total'] > 10
    assert first_page['pages'] == (first_page['total'] + 9) // 10 and first_page['page'] == 1
    second_page = ok(manager.get('/api/notifications', query_string=dict(limit=10, page=2)), 200).json
    assert not {row['id'] for row in first_page['items']} & {row['id'] for row in second_page['items']}
    ordered = first_page['items'] + second_page['items']
    assert [(row['createdAt'], row['id']) for row in ordered] == sorted(
        [(row['createdAt'], row['id']) for row in ordered], reverse=True)
    ok(manager.get('/api/notifications', query_string=dict(limit=11)), 400)
    ok(manager.get('/api/notifications', query_string=dict(page=0)), 400)
    ok(manager.get('/api/notifications', query_string=dict(types='unknown.kind')), 400)
    ok(manager.get('/api/notifications', query_string=dict(read='maybe')), 400)
    ok(manager.get('/api/notifications', query_string=dict(state='maybe')), 400)
    ok(manager.get('/api/notifications', query_string=dict(**{'from': '2026/01/01'})), 400)
    ok(manager.get('/api/notifications', query_string=dict(**{'from': str(today), 'to': str(today - timedelta(days=1))})), 400)

    filtered = ok(manager.get('/api/notifications', query_string=dict(
        types='invoice.overdue,inspection.signed', read='read', limit=10)), 200).json
    assert filtered['items'] and all(row['type'] in ('invoice.overdue', 'inspection.signed')
                                     and row['readAt'] for row in filtered['items'])
    pending = all_notifications(manager, state='pending')
    assert pending and all(row['state'] == 'pending' and row['resolvedAt'] is None for row in pending)
    resolved = all_notifications(manager, state='resolved')
    assert resolved and all(row['state'] == 'resolved' and row['resolvedAt'] for row in resolved)
    info = all_notifications(manager, state='info')
    assert info and all(row['type'] in ('service.assigned', 'inspection.signed') for row in info)
    assert all(row['state'] != 'pending' for row in info)
    found = ok(manager.get('/api/notifications', query_string=dict(q=invoice_one['invoiceNo'])), 200).json
    assert found['total'] == 1 and found['items'][0]['payload']['invoiceId'] == invoice_one_id
    combined = ok(manager.get('/api/notifications', query_string=dict(
        q=f'Notification Gel {run}', types='stock.low', state='resolved')), 200).json
    assert combined['items'] and all(row['type'] == 'stock.low' and row['resolvedAt'] for row in combined['items'])
    same_day = ok(manager.get('/api/notifications', query_string=dict(
        **{'from': str(today), 'to': str(today)}, limit=10)), 200).json
    assert same_day['total'] > 0

    # G. Admin-only types never leak to staff; admin inboxes remain separate; disabled session is revoked.
    for client in (a, b, c):
        kinds = {row['type'] for row in all_notifications(client)}
        assert kinds <= {'service.assigned', 'inspection.signed', 'followup.required'}
    a_ids = {row['id'] for row in all_notifications(a)}
    b_ids = {row['id'] for row in all_notifications(b)}
    assert a_ids and b_ids and not a_ids & b_ids
    ok(manager.post(f"/api/notifications/{next(iter(a_ids))}/read", json={}), 404)
    ok(second_admin.post(f"/api/notifications/{next(iter(a_ids))}/read", json={}), 404)
    ignored = ok(a.get('/api/notifications', query_string=dict(user_id=b_id, limit=10)), 200).json
    assert ignored['total'] == len(all_notifications(a))
    assert {row['id'] for row in ignored['items']} <= a_ids
    assert ignored['unread'] == summary(a)['unread']
    admin_ids = {row['id'] for row in all_notifications(manager)}
    admin2_ids = {row['id'] for row in all_notifications(second_admin)}
    assert admin_ids and admin2_ids and not admin_ids & admin2_ids
    ok(second_admin.post(f"/api/notifications/{next(iter(admin_ids))}/read", json={}), 404)
    ok(a.post(f"/api/notifications/{next(iter(admin_ids))}/read", json={}), 404)
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM notifications WHERE user_id=%s', (inactive_admin_id,))
        assert cur.fetchone()[0] == 0
    ok(manager.post('/api/accounts/status', json=dict(id=c_id, active='no')), 204)
    ok(c.get('/api/notifications/summary'), 401)
    ok(c.get('/api/notifications'), 401)
    ok(c.post('/api/notifications/read-all', json={}), 401)

    # A second connection collects payment between candidate scan and lock.
    # Repeating a stale snapshot here used to produce a false overdue alert.
    race_service = create_signed(manager, a, customer_id, a_id, future, '17:45')
    race_bill = issue_invoice(manager, race_service, issued_on=today - timedelta(days=6),
                              pay_by=today - timedelta(days=2))
    scan = notifications.sync_overdue
    paid_during_scan = []
    def interleave(cur):
        execute = cur.execute
        def before_lock(sql, args=None):
            if sql.startswith('SELECT id FROM invoices WHERE id=') and args[0] == race_bill['invoiceId']:
                ok(manager.post('/api/invoices/status', json=dict(
                    number=race_bill['invoiceNo'], state='paid', expected='open')), 204)
                paid_during_scan.append(True)
            return execute(sql, args)
        with patch.object(cur, 'execute', before_lock):
            return scan(cur)
    with patch.object(notifications, 'sync_overdue', interleave):
        notifications.run_checks()
    assert paid_during_scan == [True]
    assert not for_subject(manager, 'invoice.overdue', 'invoiceId', race_bill['invoiceId'])
    ok(manager.get('/api/notifications?to=9999-12-31'), 400)
    ok(manager.get('/api/notifications?from=0001-01-01'), 400)

    # Host outage replay, duplicate delivery and staff isolation.
    events = [dict(issue=k, started=1750000000, incident=uuid.uuid4().hex, value=88)
              for k in ('server', 'backup', 'disk')]
    def deliver():
        with db() as conn, conn.cursor() as cur:
            conn.begin()
            notifications.monitor_events(cur, events)
            conn.commit()
    deliver()
    deliver()
    for event in events:
        kind = 'ops.' + event['issue']
        assert len(pending_for(manager, kind, 'issue', event['issue'])) == 1
        assert not all_notifications(a, types=kind)
        event['ended'] = 1750000300
    deliver()
    deliver()
    for event in events:
        assert not pending_for(manager, 'ops.' + event['issue'], 'issue', event['issue'])
        assert len(unread_for(manager, 'ops.recovered', 'issue', event['issue'])) == 1
    assert not all_notifications(a, types='ops.recovered')

    # Existing product/stock permissions remain unchanged: staff cannot list movement details.
    staff_ledger = ok(a.get('/api/ledger'), 200).json
    assert staff_ledger['movements'] == []
    assert all(set(row) == {'id', 'name', 'brand', 'type', 'unit', 'qty', 'price'}
               for row in staff_ledger['inventory'])
    check_management(manager,a,b,customer_id,a_id,future)
    check_rebook(manager,a,customer_id,a_id,b_id,future)
    print(f'PASS notification integration tests ({run}): assignment, signed, follow-up, overdue, '
          'low stock, read state, filters, permissions, idempotency and rollback')


if __name__ == '__main__':
    with fixture_directory() as archive_root:
        os.environ['XT_ARCHIVE_DIR'] = archive_root
        try:
            main()
        finally:
            if original_archive_dir is None:
                os.environ.pop('XT_ARCHIVE_DIR', None)
            else:
                os.environ['XT_ARCHIVE_DIR'] = original_archive_dir
