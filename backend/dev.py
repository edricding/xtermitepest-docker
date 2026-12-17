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
