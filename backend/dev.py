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
    cfg=client.get('/api/settings').json
    anon=app.test_client()
    check(anon.get('/api/settings'),401)
    check(staff.put('/api/settings/company',json={}),403)
    def setting(section,**fields):
        response=client.put('/api/settings/'+section,json=dict(revision=cfg['revision'],**fields))
        check(response,200)
        cfg.update(response.json)
    stale=cfg['revision']
    setting('company',name='Test business',phone='0400000000',abn='12345678901',email='test@example.invalid',terms='14')
    check(client.put('/api/settings/company',json=dict(revision=stale)),409)
    check(client.put('/api/settings/bank',json=dict(revision=cfg['revision'],bsb='0')),400)
    setting('bank',bankName='Fixture',bsb='000000',bankNumber='00000000')
    setting('home',module='availability',active='no')
    public=anon.get('/api/site').json
    assert set(public)=={'company','modules'} and public['modules']['availability'] is False
    assert public['company']==cfg['company'] and 'bank' not in staff.get('/api/settings').json
    assert cfg['invoiceTerms']==14 and cfg['bank']['bsb']=='000000'
    setting('home',module='availability',active='yes')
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
        import io,json,tempfile
        from PIL import Image
        def picture(fmt='PNG'):
            file=io.BytesIO()
            Image.new('RGB',(200,500),'white').save(file,fmt)
            file.seek(0)
            return file,'sample.'+fmt
        check(staff.put(url,json=dict(action='approve',revision=row['revision'])),400)
        with tempfile.TemporaryDirectory() as root:
            os.environ['XT_ARCHIVE_DIR']=root
            report=dict(diagnosis='Test',work='Test',company=dict(name='Test',phone='1',email='a@example.invalid'),
                        items=[dict(description='Treatment',qty='2',unit='1.20')],payment='cash' if row['id']==visit['id'] else 'transfer')
            draft=staff.post(url+'/archive/inspection',data=dict(revision=row['revision'],report=json.dumps(report),photos=picture()))
            check(draft,200)
            assert draft.json['quote']=='2.40'
            sign=dict(qrBox='[20,10,160]',revision=draft.json['revision'],name='Test',consent='Test')
            check(staff.post(url+'/archive/approve',data=sign),400)
            from unittest.mock import patch
            with patch('archive.put',side_effect=[None, OSError('test upload error')]):
                with patch.dict(app.config, TESTING=True):
                    try:
                        staff.post(url+'/archive/approve',data=dict(**sign,signature=picture(),page=picture('JPEG')))
                    except OSError:
                        pass
                    else:
                        raise AssertionError('Expected upload failure')
            import secrets
            report_token=secrets.token_urlsafe(24)
            with patch('archive.secrets.token_urlsafe',return_value=report_token):
                approved=staff.post(url+'/archive/approve',data=dict(**sign,signature=picture(),page=picture('JPEG')))
            check(approved,200)
            check(staff.post(url+'/archive/approve',data=sign),409)
            check(client.get(approved.json['pdfUrl']),401)
            check(client.get(approved.json['inspectionQr']),401)
            check(staff.get(approved.json['inspectionQr']),200)
            link='/api/pdf/'+report_token
            original=staff.get(approved.json['pdfUrl']).data
            assert client.get(link).data==original
            assert client.get(link+'?download=1').headers['Content-Disposition'].startswith('attachment')
            check(client.get('/api/pdf/'+secrets.token_urlsafe(24)),404)
            assert staff.get(approved.json['pdfUrl']).data.startswith(b'%PDF')
            check(staff.get(approved.json['inspectionReport']['approval']['image']),200)
            check(staff.get(approved.json['photoUrls']['before'][0]),200)
            if row['id']==visit['id']:
                admin=app.test_client()
                check(admin.post('/api/login',json=dict(email='admin@example.invalid',password=password)),204)
                def ledger():
                    return admin.get('/api/ledger').json
                def stock():
                    return ledger()['inventory'][0]
                product=dict(op='new',type='consumable',name='Gel',unit='can',price='10',cost='2',qty='2')
                check(staff.post('/api/products',json=product),403)
                check(admin.post('/api/products',json=product),200)
                x=stock()
                receipt=dict(op='receive',id=x['id'],revision=x['revision'],qty='2',cost='4')
                check(admin.post('/api/products',json=receipt),200)
                check(admin.post('/api/products',json=receipt),409)
                assert stock()['value']==1200
                today=datetime.now(ZoneInfo('Australia/Adelaide')).date()
                number='INV-'+today.strftime('%Y%m%d')+'-'
                line=dict(description='Gel',stockId=x['id'],qty='2',unit='10')
                bill=dict(invoiceNo=number+'0001',invoiceItems=[line],billTo='Test',jobLocation='Site',
                          issuedOn=str(today),payBy=str(today),issuer=cfg['company'],
                          received='0',discount='1',reason='Test')
                def issue():
                    return staff.post(url+'/invoice',data=dict(settingsRevision=cfg['revision'],qrBox='[20,10,160]',invoice=json.dumps(bill),revision=approved.json['revision'],page=picture('JPEG')))
                assert 'bank' not in staff.get(url+'/invoice-settings').json
                assert draft.json['inspectionReport']['company']==cfg['company']
                bill['issuer']={**cfg['company'],'name':'Changed'}
                check(issue(),409)
                bill['issuer']=cfg['company']
                line['qty']='5'
                check(issue(),409)
                line['qty']='2'
                line['unit']='1'
                check(issue(),409)
                line['unit']='10'
                with patch('archive.put',side_effect=OSError('simulated invoice upload failure')):
                    with patch.dict(app.config,TESTING=True):
                        try:
                            issue()
                        except OSError:
                            pass
                        else:
                            raise AssertionError('Expected invoice upload failure')
                assert stock()['qty']==4 and not ledger()['bills']
                invoice_token=secrets.token_urlsafe(24)
                with patch('archive.secrets.token_urlsafe',return_value=invoice_token):
                    result=issue()
                check(result,201)
                check(issue(),409)
                assert stock()['qty']==2 and stock()['value']==600
                assert result.json['cents']==1900 and ledger()['movements'][0]['revenue']==1900
                assert staff.get(result.json['invoicePdf']).data.startswith(b'%PDF')
                check(client.get(result.json['invoicePdf']),401)
                invoice_link='/api/pdf/'+invoice_token
                check(staff.get(result.json['invoiceQr']),200)
                assert client.get(invoice_link).data==staff.get(result.json['invoicePdf']).data!=original
                def update(state,expected,restock="yes"):
                    return staff.post('/api/invoices/status',json=dict(number=bill['invoiceNo'],state=state,expected=expected,restock=restock))
                check(update('paid','open'),204)
                check(update('paid','open'),409)
                assert stock()['qty']==2
                check(update('cancelled','paid',''),400)
                check(client.get(invoice_link),200)
                check(update('cancelled','paid'),204)
                check(client.get(invoice_link),404)
                check(client.get(link),200)
                check(update('cancelled','paid'),409)
                assert stock()['qty']==4 and stock()['value']==1200
                bill.update(invoiceNo=number+'0002',received='19')
                check(issue(),201)
                assert stock()['qty']==2 and len(ledger()['bills'])==2
                check(staff.get(result.json['invoicePdf']),200)
                check(update('cancelled','paid','no'),204)
                assert stock()['qty']==2 and stock()['value']==600
                assert ledger()['movements'][0]['type']=='consumed'
                bill.update(invoiceNo=number+'0003',received='5')
                check(issue(),201)
                assert stock()['qty']==0
                check(update('cancelled','open','yes'),204)
                assert stock()['qty']==2 and stock()['value']==600
            else:
                scoped=staff.get(url+'/invoice-settings').json
                assert scoped['bank']==cfg['bank']
                today=datetime.now(ZoneInfo('Australia/Adelaide')).date()
                bill=dict(**scoped['bank'],issuer=scoped['company'],invoiceNo='INV-'+today.strftime('%Y%m%d')+'-0004',
                          invoiceItems=report['items'],billTo='Test',jobLocation='Site',issuedOn=str(today),payBy=str(today),received='0',discount='0')
                def transfer():
                    return staff.post(url+'/invoice',data=dict(settingsRevision=scoped['revision'],qrBox='[20,10,160]',invoice=json.dumps(bill),revision=approved.json['revision'],page=picture('JPEG')))
                bill['bsb']='111111'
                check(transfer(),409)
                bill.update(scoped['bank'])
                check(transfer(),201)
            revision=approved.json['revision']
            check(staff.put(url,json={**booking,'revision':revision}),409)
            summary=staff.post(url+'/archive/summary',data=dict(revision=revision,stage='followup',result='Monitor',photos=picture()))
            check(summary,200)
            check(staff.get(summary.json['photoUrls']['after'][0]),200)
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
