"""Quote metadata, historical inspection records and field notes."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import hashlib, json, secrets, uuid
from flask import abort
import site_config


ZONE=ZoneInfo('Australia/Adelaide')

def today():
    return datetime.now(ZONE).date()

def expired(report):
    return bool(report.get('validUntil') and report['validUntil']<today().isoformat())

def quote_meta(cur,service,r):
    cfg=site_config.read(cur)
    day=today()
    until=r.get('validUntil',(day+timedelta(days=cfg['company'].get('quoteDays',14))).isoformat())
    try: end=datetime.strptime(until,'%Y-%m-%d').date()
    except (ValueError,TypeError): abort(400)
    if not 0<=(end-day).days<=365: abort(400)
    cur.execute('SELECT email,phone FROM customers WHERE id=%s',(service['customer'],))
    email,phone=cur.fetchone()
    return dict(customerEmail=email or '',customerPhone=phone or '',quoteDate=day.isoformat(),
                validUntil=end.isoformat(),company=cfg['company'],
                gstNote=cfg['company'].get('gstNote') or 'No GST has been charged.')

def number(cur,prefix):
    key=prefix+'-'+today().strftime('%Y%m%d')
    cur.execute("""INSERT INTO sequences(name,last_number) VALUES(%s,1)
                   ON DUPLICATE KEY UPDATE last_number=last_number+1""",(key,))
    cur.execute('SELECT last_number FROM sequences WHERE name=%s',(key,))
    return key+'-'+str(cur.fetchone()[0]).zfill(4)

def attach(cur,v):
    cur.execute('SELECT version,snapshot,document_id,started_at,history FROM site_visits WHERE service_id=%s',(v['id'],))
    row=cur.fetchone()
    if not row: return
    version,data,doc,started,history=row
    v['revision']=hashlib.sha256((v['revision']+version).encode()).hexdigest()
    v['surveyHistory']=json.loads(history)
    if started: v['startedAt']=started.isoformat()+'Z'
    if data:
        snapshot=json.loads(data)
        review=snapshot.pop('review',{})
        v['survey']={**snapshot,**review}
        if review:
            v['reviewDetails']=review
            v['diagnosis']=review['diagnosis']
        if doc:
            v['surveyPdf']='/api/services/'+v['id']+'/files/'+doc
            v['diagnosis']=v['survey']['diagnosis']
            v['work']=v['survey']['work']

def save_review(cur,uid,review):
    # Store separately from v1 inspection fields. Never replace a linked PDF or history.
    cur.execute("""INSERT INTO site_visits(service_id,version,snapshot,history)
        VALUES(%s,%s,JSON_OBJECT('review',CAST(%s AS JSON)),JSON_ARRAY())
        ON DUPLICATE KEY UPDATE version=VALUES(version),
        snapshot=JSON_SET(COALESCE(snapshot,JSON_OBJECT()),'$.review',CAST(%s AS JSON))""",
        (uid,uuid.uuid4().hex,json.dumps(review),json.dumps(review)))
