import os
from xtapi import app,db
from werkzeug.security import generate_password_hash

if os.environ.get('XT_ENV') not in ('dev','ci'):
    raise SystemExit('Development only')
password=os.environ['DEV_PASSWORD']
with db() as conn, conn.cursor() as c:
    c.execute("INSERT IGNORE INTO users(id,email,password_hash,name,role,employee_no,avatar) VALUES ('admin','admin@example.invalid',%s,'Local Admin','admin','XT001','boar')",(generate_password_hash(password,method='scrypt:32768:8:1'),))
if os.environ['XT_ENV']=='ci':
    client=app.test_client()
    def check(response, expected):
        if response.status_code!=expected:
            raise RuntimeError((response.status_code,expected))
    check(client.get('/api/auth'),401)
    check(client.post('/api/login',json=dict(email='admin@example.invalid',password=password)),204)
    check(client.get('/api/auth'),204)
    check(client.post('/api/accounts/create',json=dict(email='staff@example.invalid',name='Test',password=password)),204)
    staff=app.test_client()
    check(staff.post('/api/login',json=dict(email='staff@example.invalid',password=password)),204)
    for op in ('reset','delete','edit','status','create'):
        check(staff.post('/api/accounts/'+op,json=dict(id='admin')),403)
    check(staff.post('/api/accounts/change',json=dict(current=password,password=password+'2')),204)
    check(staff.get('/api/auth'),401)
    check(client.post('/api/logout',json={}),204)
    check(client.get('/api/auth'),401)

    sample = dict(name='Test customer',phone='0400000000',address='Test Street',notes='中文备注')
    check(client.get('/api/customers'),401)
    check(staff.post('/api/login',json=dict(email='staff@example.invalid',password=password+'2')),204)
    for key in ('name','phone','address'):
        check(staff.post('/api/customers',json={**sample,key:' '}),400)
    check(staff.post('/api/customers',json={**sample,'avatar':'boar'}),400)
    created = staff.post('/api/customers',json=sample)
    check(created,201)
    record = created.get_json()
    path = '/api/customers/'+record['id']
    check(staff.put(path,json={**record,'address':'New address'}),200)
    check(staff.put(path,json=record),409)
    assert any(c['address']=='New address' and c['notes']==sample['notes'] for c in staff.get('/api/customers').get_json())

    from datetime import datetime, timedelta
    from zoneinfo import ZoneInfo
    day = (datetime.now(ZoneInfo('Australia/Adelaide')).date()+timedelta(days=1)).isoformat()
    tech = staff.get('/api/directory').get_json()['me']
    booking = dict(customer=record['id'],staff=tech,day=day,time='11:59',place='Site',pest='Ants')
    check(client.get('/api/services'),401)
    check(staff.post('/api/services',json={**booking,'staff':'missing'}),400)
    created = staff.post('/api/services',json=booking)
    check(created,201)
    visit = created.get_json()
    path = '/api/services/'+visit['id']
    def slots():
        return client.get('/api/availability').get_json()[day]
    assert slots()==dict(am=False,pm=True)
    change = {**booking,'revision':visit['revision'],'time':'12:00'}
    moved = staff.put(path,json=change)
    check(moved,200)
    assert moved.get_json()['code']==visit['code'] and slots()==dict(am=True,pm=False)
    check(staff.put(path,json=change),409)
    def review(row):
        url = '/api/services/'+row['id']
        approved = staff.put(url,json=dict(action='approve',revision=row['revision']))
        check(approved,200)
        revision = approved.get_json()['revision']
        check(staff.put(url,json={**booking,'revision':revision}),409)
        check(staff.put(url,json=dict(action='summary',stage='followup',revision=revision,result='Monitor')),200)
    review(moved.get_json())
    follow = {**booking,'parentVisitId':visit['id']}
    check(staff.post('/api/services',json=follow),409)
    follow['time']='13:00'
    second = staff.post('/api/services',json=follow)
    check(second,201)
    check(staff.post('/api/services',json=follow),409)
    review(second.get_json())
    check(staff.post('/api/services',json={**follow,'parentVisitId':second.get_json()['id'],'time':'14:00'}),201)
    assert len(staff.get('/api/services').get_json())==3
