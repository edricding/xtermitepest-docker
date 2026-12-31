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
    from unittest.mock import patch
    from pymysql.err import OperationalError
    with patch('xtapi.db',side_effect=[OperationalError(1040,'busy'),db()]) as connect:
        check(client.get('/api/auth'),401)
        assert connect.call_count==2
    with patch('xtapi.db',side_effect=OperationalError(1040,'busy')) as connect:
        check(client.get('/api/auth'),503)
        assert connect.call_count==4
    check(client.get('/api/auth'),401)
    check(client.post('/api/login',json=dict(email='admin@example.invalid',password=password)),204)
    check(client.get('/api/auth'),204)
    check(client.post('/api/accounts/create',json=dict(email='staff@example.invalid',name='Test',role='staff',passwordMode='custom',password=password,confirm=password)),204)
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
    setting('home',module='enquiries',active='no')
    assert anon.get('/api/site').json['modules']['enquiries'] is False
    check(anon.get('/api/contact'),403)
    check(anon.post('/api/contact',json=dict(title='Test',phone='0400000000',token='test')),403)
    setting('home',module='enquiries',active='yes')
    for op in ('reset','delete','edit','status','create'):
        check(staff.post('/api/accounts/'+op,json=dict(id='admin')),403)
    check(staff.post('/api/accounts/change',json=dict(current=password,password=password+'2')),204)
    check(staff.get('/api/auth'),401)
    check(client.post('/api/accounts/create',json=dict(email='other@example.invalid',name='Other',role='staff',passwordMode='custom',password=password,confirm=password)),204)
    other=app.test_client()
    check(other.post('/api/login',json=dict(email='other@example.invalid',password=password)),204)
    check(client.post('/api/logout',json={}),204)
    check(client.get('/api/auth'),401)

    sample = dict(name='Test customer',phone='0400000000',address='Test Street',notes='中文备注')
    check(client.get('/api/customers'),401)
    check(staff.post('/api/login',json=dict(email='staff@example.invalid',password=password+'2')),204)
    booking_admin=app.test_client()
    check(booking_admin.post('/api/login',json=dict(email='admin@example.invalid',password=password)),204)
    check(staff.get('/api/customers'),403)
    check(staff.post('/api/customers',json=sample),403)
    check(staff.post('/api/customers/duplicate-check',json=sample),403)
    for key in ('name','address'):
        check(booking_admin.post('/api/customers',json={**sample,key:' '}),400)
    check(booking_admin.post('/api/customers',json={**sample,'avatar':'boar'}),400)
    created = booking_admin.post('/api/customers',json=sample)
    check(created,201)
    record = created.get_json()
    path = '/api/customers/'+record['id']
    check(booking_admin.put(path,json={**record,'address':'New address'}),200)
    check(booking_admin.put(path,json=record),409)
    assert any(c['address']=='New address' and c['notes']==sample['notes'] for c in booking_admin.get('/api/customers').get_json())

    from datetime import datetime, timedelta
    from zoneinfo import ZoneInfo
    day = (datetime.now(ZoneInfo('Australia/Adelaide')).date()+timedelta(days=1)).isoformat()
    tech = staff.get('/api/directory').get_json()['me']
    booking = dict(customer=record['id'],staff=tech,day=day,time='11:59',place='Site',pest='Ants')
    check(client.get('/api/services'),401)
    check(staff.post('/api/services',json=booking),403)
    check(staff.put(path,json=record),403)
    check(booking_admin.post('/api/services',json={**booking,'staff':'missing'}),400)
    created = booking_admin.post('/api/services',json=booking)
    check(created,201)
    visit = created.get_json()
    path = '/api/services/'+visit['id']
    def slots():
        return client.get('/api/availability').get_json()[day]
    assert slots()==dict(am=False,pm=True)
    change = {**booking,'revision':visit['revision'],'time':'12:00'}
    check(staff.put(path,json=change),403)
    contact=staff.get('/api/services').json[0]['assignedContact']
    assert contact['id']==record['id'] and 'notes' not in contact
    check(other.put(path,json=change),403)
    check(staff.put(path,json={**change,'staff':'admin'}),403)
    assert other.get('/api/services').json==[]
    assert 'busy' not in other.get('/api/ledger').json
    check(booking_admin.put(path,json=change),409)
    check(booking_admin.post(path+'/manage',json=dict(operation='reschedule',revision=visit['revision'],
          day=day,time='12:00',reason='Customer requested noon',confirmed='yes')),204)
    moved = next(v for v in booking_admin.get('/api/services').json if v['id']==visit['id'])
    assert moved['code']==visit['code'] and moved['management']=='rescheduled' and slots()==dict(am=True,pm=False)
    check(booking_admin.put(path,json=change),409)
    def review(row):
        url = '/api/services/'+row['id']
        import io,json
        from PIL import Image
        def picture(fmt='PNG'):
            file=io.BytesIO()
            Image.new('RGB',(200,500),'navy').save(file,fmt)
            file.seek(0)
            return file,'sample.'+fmt
        check(staff.put(url,json=dict(action='approve',revision=row['revision'])),400)
        from archive import fixture_directory
        with fixture_directory() as root:
            os.environ['XT_ARCHIVE_DIR']=root
            report=dict(quoteMode='onsite',diagnosis='Test',work='Test',company=dict(name='Test',phone='1',email='a@example.invalid'),
                        items=[dict(description='Treatment',qty='2',unit='1.20'),dict(description='Labour',qty='1',unit='0.15')],payment='cash' if row['id']==visit['id'] else 'transfer')
            with_photos=row['id']==visit['id']
            draft=staff.post(url+'/archive/inspection',data=dict(revision=row['revision'],report=json.dumps(report)))
            check(draft,200)
            assert draft.json['quote']=='2.55'
            sign=dict(qrBox='[20,10,160]',revision=draft.json['revision'],name='Test',pricingAccepted='yes',consent='Test')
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
            for resource in [approved.json['inspectionQr'],approved.json['pdfUrl'],*approved.json['photoUrls']['before'],
                             approved.json['inspectionReport']['approval']['image'],url+'/invoice-settings']:
                check(other.get(resource),403)
            assert not other.get('/api/services').json
            link='/api/pdf/'+report_token
            original=staff.get(approved.json['pdfUrl']).data
            with patch('pathlib.Path.read_bytes',side_effect=FileNotFoundError('private-key')):
                for unavailable in (staff.get(approved.json['pdfUrl']),client.get(link)):
                    check(unavailable,503)
                    assert unavailable.json=={'error':'archive_unavailable'}
                    assert 'no-store' in unavailable.headers['Cache-Control']
            assert client.get(link).data==original
            assert client.get(link+'?download=1').headers['Content-Disposition'].startswith('attachment')
            check(client.get('/api/pdf/'+secrets.token_urlsafe(24)),404)
            assert staff.get(approved.json['pdfUrl']).data.startswith(b'%PDF')
            check(staff.get(approved.json['inspectionReport']['approval']['image']),200)
            check(staff.post(url+'/invoice',data=dict(revision=approved.json['revision'])),409)
            check(staff.post(url+'/archive/summary',data=dict(revision=approved.json['revision'],stage='closed',result='Done')),400)
            original=staff.get(approved.json['pdfUrl']).data
            approved=staff.post(url+'/archive/summary',data=dict(revision=approved.json['revision'],stage='closed',result='Done',
                diagnosis='Ants',areas='Kitchen',replaceBefore='yes',**(dict(beforePhotos=picture()) if with_photos else {})))
            check(approved,200)
            assert not approved.json.get('surveyPdf') and approved.json['reviewDetails']['areas']=='Kitchen'
            assert staff.get(approved.json['pdfUrl']).data==original
            assert len(approved.json['photoUrls']['before']) == int(with_photos)
            if with_photos: check(staff.get(approved.json['photoUrls']['before'][0]),200)
            check(staff.post(url+'/quote-voids',json=dict(revision=approved.json['revision'],reason='Late',confirmed='yes')),409)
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
                def issue(who=staff):
                    return who.post(url+'/invoice',data=dict(settingsRevision=cfg['revision'],qrBox='[20,10,160]',invoice=json.dumps(bill),revision=approved.json['revision'],page=picture('JPEG')))
                assert staff.get(url+'/invoice-settings').json['bank']==cfg['bank']
                bill.update(cfg['bank'],bsb='999999')
                check(issue(),409)
                bill.update(cfg['bank'])
                assert draft.json['inspectionReport']['company']==cfg['company']
                assert draft.json['inspectionReport']['gstNote']==(cfg['company'].get('gstNote') or 'No GST has been charged.')
                bill['issuer']={**cfg['company'],'name':'Changed'}
                check(issue(),409)
                bill['issuer']=cfg['company']
                check(issue(),400)
                bill['quoteChangeReason']='  '
                check(issue(),400)
                bill['quoteChangeReason']='Changed treatment after inspection'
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
                assert result.json['quoteChangeReason']==bill['quoteChangeReason']
                assert result.json['invoicePayment']=='cash'
                assert all(result.json[k]==value for k,value in cfg['bank'].items())
                check(issue(),409)
                view=other.get('/api/ledger').json
                assert not view['bills'] and not view['movements'] and view['nextInvoice']==number+'0002'
                assert set(view['inventory'][0])=={'id','name','brand','type','unit','qty','price'}
                check(other.get(result.json['invoicePdf']),403)
                check(other.get(result.json['invoiceQr']),403)
                assert stock()['qty']==2 and stock()['value']==600
                assert result.json['cents']==1900 and ledger()['movements'][0]['revenue']==1900
                assert staff.get(result.json['invoicePdf']).data.startswith(b'%PDF')
                check(client.get(result.json['invoicePdf']),401)
                invoice_link='/api/pdf/'+invoice_token
                check(staff.get(result.json['invoiceQr']),200)
                assert client.get(invoice_link).data==staff.get(result.json['invoicePdf']).data!=original
                def update(state,expected,restock="yes"):
                    current=ledger()['bills'][0]
                    return admin.post('/api/invoices/status',json=dict(number=bill['invoiceNo'],state=state,expected=expected,restock=restock,
                        expectedPaid=str(current['paidCents']),expectedRefunded=str(current['refundedCents'])))
                from uuid import uuid4
                def transaction(kind,amount):
                    row=ledger()['bills'][0]
                    return dict(kind=kind,number=bill['invoiceNo'],amount=amount,date=str(today),method='transfer',
                        memo='CI',requestId=str(uuid4()),expected=row['paymentState'],
                        expectedPaid=str(row['paidCents']),expectedRefunded=str(row['refundedCents']))
                def post(data):
                    return admin.post('/api/payments',json=data)
                def refund(amount):
                    data=transaction('refund',amount)
                    check(post(data),201)
                    check(post(data),200)
                    check(post(dict(data,memo='changed')),409)
                check(client.get('/api/payments'),401)
                check(staff.get('/api/payments'),403)
                partial=dict(transaction('receipt','5.10'),method='card')
                check(staff.post('/api/payments',json=partial),403)
                for method in ('unsupported','other'):
                    check(post(dict(partial,method=method)),400)
                for invalid in ('0','-1','1.001','1e2'):
                    check(post(dict(partial,amount=invalid)),400)
                check(post(dict(partial,amount='20')),409)
                check(post(partial),201)
                check(post(partial),200)
                check(post(dict(partial,requestId=str(uuid4()))),409)
                assert ledger()['bills'][0]['paidCents']==510
                check(admin.post('/api/invoices/status',json=dict(number=bill['invoiceNo'],state='paid',expected='open')),409)
                for action in ('paid','cancelled'):
                    check(staff.post('/api/invoices/status',json=dict(number=bill['invoiceNo'],state=action,expected='open',restock='yes')),403)
                check(update('paid','open'),204)
                check(update('paid','open'),409)
                assert stock()['qty']==2
                check(update('cancelled','paid',''),400)
                check(client.get(invoice_link),200)
                check(update('cancelled','paid'),409)
                check(post(transaction('refund','19.01')),409)
                check(post(dict(transaction('refund','1'),memo='')),400)
                refund('4.90')
                assert stock()['qty']==2 and ledger()['bills'][0]['paymentState']=='paid'
                query={'q':bill['invoiceNo'],'from':str(today),'to':str(today)}
                journal=admin.get('/api/payments',query_string=query).json
                assert (journal['receipts'],journal['refunds'],journal['total'])==(1900,490,3)
                check(update('cancelled','paid'),409)
                refund('14.10')
                check(update('cancelled','paid'),204)
                check(client.get(invoice_link),404)
                check(client.get(link),200)
                check(update('cancelled','paid'),409)
                assert stock()['qty']==4 and stock()['value']==1200
                bill.update(invoiceNo=number+'0002',received='19')
                check(issue(),403)
                check(issue(admin),201)
                assert stock()['qty']==2 and len(ledger()['bills'])==2
                check(staff.get(result.json['invoicePdf']),200)
                refund('19')
                check(update('cancelled','paid','no'),204)
                assert stock()['qty']==2 and stock()['value']==600
                assert ledger()['movements'][0]['type']=='consumed'
                bill.update(invoiceNo=number+'0003',received='5')
                check(issue(),403)
                check(issue(admin),201)
                assert stock()['qty']==0
                check(update('cancelled','open','yes'),409)
                refund('5')
                check(post(transaction('receipt','4')),201)
                check(post(transaction('receipt','10')),201)
                assert ledger()['bills'][0]['paymentState']=='paid'
                refund('14')
                check(update('cancelled','paid','yes'),204)
                assert 'refundedCents' not in staff.get('/api/ledger').json['bills'][0]
                for page in ('1','2'):
                    entries=admin.get('/api/payments',query_string=dict(page=page)).json
                    assert entries['receipts']==entries['refunds']==5700
                    assert entries['total']==11 and len(entries['items'])==(10 if page=='1' else 1)
                print('PASS payments: roles, partial, stale, settlement, refund, void, stock, pagination')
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
            check(booking_admin.put(url,json={**booking,'revision':revision}),409)
            summary=staff.post(url+'/archive/summary',data=dict(revision=revision,stage='followup',result='Monitor',**(dict(photos=picture()) if with_photos else {})))
            check(summary,200)
            assert len(summary.json['photoUrls']['after']) == int(with_photos)
            if with_photos: check(staff.get(summary.json['photoUrls']['after'][0]),200)
    review(moved)
    check(other.post('/api/services',json={**booking,'parentVisitId':visit['id'],'time':'13:00'}),403)
    follow = {**booking,'parentVisitId':visit['id']}
    check(booking_admin.post('/api/services',json=follow),409)
    follow['time']='13:00'
    second = booking_admin.post('/api/services',json=follow)
    check(second,201)
    check(booking_admin.post('/api/services',json=follow),409)
    review(second.get_json())
    check(booking_admin.post('/api/services',json={**follow,'parentVisitId':second.get_json()['id'],'time':'14:00'}),201)
    assert len(staff.get('/api/services').get_json())==3

    manager=app.test_client()
    check(manager.post('/api/login',json=dict(email='admin@example.invalid',password=password)),204)
    third=next(s for s in manager.get('/api/services').json if s['time']=='14:00')
    other_id=other.get('/api/directory').json['me']
    reassigned=manager.put('/api/services/'+third['id'],json={**booking,'time':'14:00','staff':other_id,
        'parentVisitId':third['parentVisitId'],'revision':third['revision']})
    check(reassigned,200)
    assert [s['id'] for s in other.get('/api/services').json]==[third['id']]
    remaining=staff.get('/api/services').json
    assert len(remaining)==2 and any(s.get('scheduledElsewhere') for s in remaining)
    assert len(manager.get('/api/ledger').json['bills'])==4
    assert other.get('/api/ledger').json['bills']==[]

    from pathlib import Path
    with db() as conn,conn.cursor() as c:
        for key,expected in [('inspection',4),('invoice',5)]:
            table=key+'_items'
            query='SELECT parent_id,line_no,product_id,description,qty,unit_cents FROM '+table+' ORDER BY parent_id,line_no'
            c.execute(query)
            before=c.fetchall()
            assert len(before)==expected and sum(row[1]==2 and row[3]=='Labour' and row[5]==15 for row in before)==(2 if key=='inspection' else 1)
            if key=='invoice':
                assert sum(row[2] is not None and row[5]==1000 for row in before)==3
            sql=next(Path('migrations').glob('*_'+table+'.sql')).read_text()
            c.execute('START TRANSACTION')
            try:
                c.execute('DELETE FROM '+table+' WHERE parent_id=%s',(before[0][0],))
                c.execute(sql)
                c.execute(sql)
                c.execute(query)
                assert before==c.fetchall()
            finally:
                conn.rollback()
