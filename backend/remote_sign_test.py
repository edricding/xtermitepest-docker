"""Disposable CI database only. No SMTP delivery."""
from notifications_test import (app, db, login, ok, picture, today, timedelta, run,
                                create_booking, get_service, patch, io, json, os, Image)
from PIL import ImageDraw
from pypdf import PdfReader

def main():
    manager=login('admin@example.invalid')
    customer=ok(manager.post('/api/customers',json=dict(name='Taylor West',phone='04'+str(int(run,16))[-8:].zfill(8),
        address='28 Willow Street, Adelaide',email=run+'@example.invalid')),201).json
    s=create_booking(manager,customer['id'],'admin',today+timedelta(days=20))
    url='/api/services/'+s['id']
    report=dict(quoteMode='remote',discount='12.35',discountReason='Referral',diagnosis='Termite activity near the back fence.',work='Install monitoring stations and inspect in four weeks.',
        payment='cash',company=dict(name='ignored',phone='1',email='a@example.invalid'),
        items=[dict(description='Termite monitoring',qty='2',unit='125.00')])
    for bad in (dict(discount='-1'),dict(discount='250.01'),dict(discount='0.001'),dict(discountReason=' ')):
        ok(manager.post(url+'/archive/inspection',data=dict(revision=s['revision'],report=json.dumps(dict(report,**bad)))),400)
    for old in ('survey','start','survey-void','survey-draft'):
        ok(manager.post(url+'/archive/'+old,data=dict(revision=s['revision'])),410)
    ok(manager.post(url+'/archive/summary',data=dict(revision=s['revision'],diagnosis='Ants',areas='Fence',stage='closed',result='Done')),409)
    draft=ok(manager.post(url+'/archive/inspection',data=dict(revision=s['revision'],report=json.dumps(report))),200).json
    client=app.test_client()
    def invite(email=False):
        return ok(manager.post(url+'/invite',json=dict(revision=draft['revision'],email=email)),200).json['url'].split('#')[1]
    def call(action,token,**kw):
        return client.post('/api/pdf/remote/'+action,data=dict(token=token,**kw))
    ok(client.post(url+'/invite',json={}),401)
    old=invite()
    ok(call('view','x'*43),404)
    ok(call('sign',old,name='Taylor',agree='yes'),400)
    with db() as conn,conn.cursor() as cur:
        cur.execute("UPDATE inspection_links SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 DAY WHERE inspection_id=%s",(draft['inspectionReport']['revision'],))
    ok(call('view',old),410)
    with patch.dict(os.environ,XT_SMTP_HOST='smtp.example.invalid',XT_SMTP_FROM='office@example.invalid'),patch('mailer._deliver') as mail:
        for bad in ('','bad','x@example.invalid\r\nBcc: y@example.invalid'):
            ok(manager.post(url+'/invite',json=dict(revision=draft['revision'],email=True,recipient=bad)),400)
        ok(call('view',old),410)
        recipient='alternate@example.invalid'
        token=ok(manager.post(url+'/invite',json=dict(revision=draft['revision'],email=True,recipient=recipient)),200).json['url'].split('#')[1]
        ok(call('view',old),404)
        data=ok(call('view',token),200).json
        assert data['customerPhone']==draft['inspectionReport']['customerPhone']==customer['phone']
        assert data['customerEmail']==customer['email']
        assert data['company'].get('technicianLicense')==draft['inspectionReport']['company'].get('technicianLicense')
        assert data['termsVersion']==2 and data['quoteMode']=='remote'
        assert data['pricingNotice'][0]=='This price covers the services listed above. Any extra work will be quoted separately and needs your approval before we start.'
        assert data['terms'][0]=='I accept this quote and authorize the work listed above for a total of AUD $237.65.'
        assert data['pricingNotice']==draft['inspectionReport']['pricingNotice']
        assert data['terms']==draft['inspectionReport']['terms']
        ok(call('sign',token,name='Taylor West',agree='yes'),400)
        assert data['discount']=='12.35' and data['discountReason']=='Referral' and '237.65' in data['terms'][0]
        assert data['quote']=='237.65' and 'email' not in data and 'revision' not in data
        ok(call('photo',token,index='0'),404)
        ok(call('photo',token,index='1'),404)
        ok(call('pdf',token),404)
        ok(call('sign',token,name='Taylor'),400)
        img=Image.new('RGB',(400,120),'white')
        ImageDraw.Draw(img).line([(10,100),(82,20),(98,90),(198,60)],fill='black',width=5)
        buf=io.BytesIO()
        img.save(buf,'PNG')
        buf.seek(0)
        ok(call('sign',token,name='Taylor West',agree='yes',pricingAccepted='yes',signature=(buf,'signature.png'),quote='0'),200)
        assert mail.call_count==2
        assert all(str(call.args[1]['To'])==recipient for call in mail.call_args_list)
        with db() as conn,conn.cursor() as cur:
            cur.execute('SELECT email FROM customers WHERE id=%s',(customer['id'],))
            assert cur.fetchone()[0]==customer['email']
    ok(call('sign',token),409)
    assert ok(call('view',token),200).json=={'signed':True}
    pdf=ok(call('pdf',token),200).data
    assert len(PdfReader(io.BytesIO(pdf)).pages)>=1
    assert get_service(manager,s['id'])['inspectionReport']['quote']=='237.65'
    void_url=url+'/quote-voids'
    signed=get_service(manager,s['id'])
    command=dict(revision=signed['revision'],reason='Scope changed',confirmed='yes')
    ok(client.post(void_url,json=command),401)
    ok(manager.post(void_url,json=dict(command,reason='  ')),400)
    ok(manager.post(void_url,json=dict(command,confirmed='no')),400)
    ok(manager.post(void_url,json=command),204)
    ok(manager.post(void_url,json=command),409)
    ok(call('pdf',token),404)
    ok(call('view',token),404)
    history=ok(manager.get(void_url),200).json['history']
    assert history[0]['signed'] and history[0]['reason']==command['reason']
    assert ok(manager.get(history[0]['pdf']),200).data==pdf
    ok(manager.post(history[0]['pdf']+'/deliver',json=dict(action='share')),404)
    def reissue():
        current=get_service(manager,s['id'])
        assert current['stage']=='booked' and 'pdfUrl' not in current
        return ok(manager.post(url+'/archive/inspection',data=dict(revision=current['revision'],
                  report=json.dumps(report))),200).json
    draft=reissue()
    assert 'approval' not in draft['inspectionReport']
    ok(manager.post(url+'/archive/inspection',data=dict(revision=draft['revision'],report=json.dumps(report))),409)
    old=invite()
    ok(manager.post(void_url,json=dict(command,revision=draft['revision'])),204)
    ok(call('view',old),404)
    history=ok(manager.get(void_url),200).json['history']
    assert len(history)==2 and not history[0]['signed']
    assert PdfReader(io.BytesIO(ok(manager.get(history[0]['pdf']),200).data)).pages
    draft=reissue()
    new=invite()
    buf=io.BytesIO()
    img.save(buf,'PNG')
    buf.seek(0)
    with patch('remote_sign.send'):
        ok(call('sign',new,name='Taylor West',agree='yes',pricingAccepted='yes',signature=(buf,'signature.png')),200)
    signed=get_service(manager,s['id'])
    assert signed['pdfUrl']!=history[1]['pdf']
    import billing
    quote=signed['inspectionReport']
    invoice=dict(invoiceItems=quote['items'],discount=quote['discount'],reason=quote['discountReason'],
                 issuer=dict(name='Test',phone='1',email='a@example.invalid',abn='1'),billTo='Test',
                 jobLocation='Test',issuedOn=str(today),payBy=str(today),received='0',
                 invoiceNo='INV-'+today.strftime('%Y%m%d')+'-0001')
    bill=billing.invoice_data(signed,invoice)
    assert bill['cents']==23765 and bill['reason']=='Referral' and 'quoteChangeReason' not in bill
    reviewed=ok(manager.post(url+'/archive/summary',data=dict(revision=signed['revision'],stage='closed',diagnosis='Termites',areas='Fence',result='Done')),200).json
    ok(manager.post(void_url,json=dict(command,revision=reviewed['revision'])),409)
    print('Remote signature, void, archive, reissue and review lock OK')

def document_admission_test():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event
    from xtapi import _document_slots
    import time
    entered, release = Event(), Event()
    path = '/api/services/00000000-0000-0000-0000-000000000001'
    def hold(**kwargs):
        entered.set()
        assert release.wait(6)
        return '', 204
    def post(url):
        return app.test_client().post(url)
    with patch.dict(app.view_functions, create_invoice=hold), ThreadPoolExecutor(2) as pool:
        first = pool.submit(post, path+'/invoice')
        try:
            assert entered.wait(2)
            second = pool.submit(post, path+'/pest-report')
            deadline = time.monotonic()+1
            while _document_slots.acquire(blocking=False):
                _document_slots.release()
                assert time.monotonic()<deadline
                time.sleep(.01)
            for url in ('/api/pdf/remote/sign',path+'/archive/approve',path+'/invoice'):
                busy = ok(post(url),503)
                assert busy.json == {'error':'document_busy'} and busy.headers['Retry-After']=='3'
            ok(app.test_client().get('/api/auth'),401)
            ok(second.result(timeout=3),503)
        finally:
            release.set()
        ok(first.result(),204)
    for _ in range(3):
        ok(post(path+'/invoice'),401)
    print('Document queue, overflow, timeout, read access and release OK')

if __name__=='__main__':
    document_admission_test()
    from archive import fixture_directory
    with fixture_directory() as folder, patch.dict(os.environ,XT_ARCHIVE_DIR=folder):
        main()
