"""One versioned settings record. Public readers only get an explicit allowlist."""
import re
import json
import uuid
from flask import abort

MODULES=('top','services','availability','why-us','agents','contact','enquiries')

def read(cur,lock=False):
    cur.execute("SELECT config FROM settings WHERE name='site'"+(' FOR UPDATE' if lock else ''))
    row=cur.fetchone()
    if not row: abort(503)
    cfg=json.loads(row[0])
    cfg['modules'].setdefault('enquiries',True)
    return cfg

def write(cur,section,data):
    cfg=read(cur,True)
    if data.get('revision')!=cfg['revision']: abort(409)
    if section=='home':
        key=data.get('module')
        if key not in MODULES or data.get('active') not in ('yes','no'): abort(400)
        cfg['modules'][key]=data['active']=='yes'
    elif section=='company':
        company={k:data.get(k,'').strip() for k in ('name','abn','phone','email')}
        phone=company['phone']
        if not 1<=len(company['name'])<=160 or not re.fullmatch('[0-9]{11}',company['abn']): abort(400)
        if not re.fullmatch(r'\+?[0-9 ()-]{8,32}',phone) or not 8<=len(re.sub('[^0-9]','',phone))<=15: abort(400)
        if len(company['email'])>200 or not re.fullmatch(r"[-A-Za-z0-9._+]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",company['email']): abort(400)
        terms=data.get('terms','')
        if not re.fullmatch('[0-9]{1,3}',terms) or int(terms)>365: abort(400)
        days=data.get('quoteDays',str(cfg['company'].get('quoteDays',14)))
        if not re.fullmatch('[0-9]{1,3}',days) or not 1<=int(days)<=365: abort(400)
        company['quoteDays']=int(days)
        company['gstNote']=data.get('gstNote',cfg['company'].get('gstNote','')).strip()
        if len(company['gstNote'])>120: abort(400)
        cfg.update(company=company,invoiceTerms=int(terms))
    elif section=='email':
        name=data.get('name','').strip()
        if not 1<=len(name)<=100 or not name.isprintable(): abort(400)
        values={'name':name}
        for key in ('reply','recipient'):
            value=data.get(key,'').strip()
            if len(value)>200 or not re.fullmatch(r"[-A-Za-z0-9_+]+(?:[.][-A-Za-z0-9_+]+)*@(?:[A-Za-z0-9-]+[.])+[A-Za-z]{2,}",value): abort(400)
            values[key]=value
        import mailer
        transport=mailer.verify_transport(cfg,data)
        if transport: values['transport']=transport
        cfg['emailSettings']=values
    elif section=='bank':
        bank={k:data.get(k,'').strip() for k in ('bankName','bsb','bankNumber')}
        if not 1<=len(bank['bankName'])<=160 or not re.fullmatch('[0-9]{6}',bank['bsb']) or not re.fullmatch('[0-9]{5,12}',bank['bankNumber']): abort(400)
        cfg['bank']=bank
    else: abort(404)
    cfg['revision']=uuid.uuid4().hex
    cur.execute("UPDATE settings SET config=%s WHERE name='site'",(json.dumps(cfg),))
    return cfg

def apply_invoice(cur,service,invoice,revision,lock=False):
    cfg=read(cur,lock)
    if not isinstance(invoice,dict): abort(400)
    if cfg['revision']!=revision or invoice.get('issuer')!=cfg['company']: abort(409)
    invoice['issuer']=cfg['company']
    bank=cfg.get('bank')
    if bank or service['inspectionReport']['payment']=='transfer' or any(k in invoice for k in ('bankName','bsb','bankNumber')):
        if not bank or any(invoice.get(k)!=v for k,v in bank.items()): abort(409)
        invoice.update(bank)
