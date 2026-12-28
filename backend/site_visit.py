"""Independent field survey, append-only void history and treatment gate."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import hashlib, json, secrets, uuid
from flask import abort, request
import archive, audit, billing, site_config
from service_paper import paper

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
    cur.execute('SELECT email FROM customers WHERE id=%s',(service['customer'],))
    return dict(customerEmail=cur.fetchone()[0] or '',quoteDate=day.isoformat(),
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
        v['survey']=json.loads(data)
        if doc:
            v['surveyPdf']='/api/services/'+v['id']+'/files/'+doc
            v['diagnosis']=v['survey']['diagnosis']
            v['work']=v['survey']['work']

def apply(cur,v,actor,action,form):
    uid=v['id']
    if v['stage'] not in ('booked','unsigned','inspected') or v.get('legacyCombined'): abort(409)
    survey=v.get('survey')
    history=v.get('surveyHistory',[])
    doc=v.get('surveyPdf','').split('/')[-1] or None
    reason=''
    if action=='start':
        if not doc or not v.get('pdfUrl') or v.get('startedAt'): abort(409)
        cur.execute('UPDATE site_visits SET started_at=UTC_TIMESTAMP(6),started_by=%s,version=%s WHERE service_id=%s',
                    (actor,uuid.uuid4().hex,uid))
        audit.record(cur,actor,'services','treatment_started','service',uid,v['code'],'Started treatment','开始施工')
        return
    if action=='survey-void':
        if not doc: abort(409)
        reason=billing.text(form.get('reason'),500)
        if form.get('confirmed')!='yes': abort(400)
        cur.execute("UPDATE documents SET status='void' WHERE id=%s AND service_id=%s AND kind='survey' AND status='issued'",(doc,uid))
        if not cur.rowcount: abort(409)
        cur.execute('SELECT name FROM users WHERE id=%s',(actor,))
        history.append(dict(number=survey['number'],pdf=v['surveyPdf'],reason=reason,by=cur.fetchone()[0],
                            at=datetime.utcnow().isoformat()+'Z',startedAt=v.get('startedAt')))
        cur.execute("UPDATE photos SET phase='old-before' WHERE service_id=%s AND phase='before'",(uid,))
        survey=doc=None
    else:
        if doc: abort(409)
        issuing=action=='survey'
        survey={k:billing.text(form.get(k,''),2000,not issuing or k not in ('diagnosis','work','areas','activity'))
                for k in ('diagnosis','work','areas','activity','findings','conditions','safety','notes')}
        if survey['activity'] not in ('','None observed','Low','Moderate','High','Severe'): abort(400)
        if request.files.getlist('photos') or form.get('replacePhotos')=='yes':
            rows=archive.photos(v,'before',request.files.getlist('photos'))
            cur.execute("UPDATE photos SET phase='old-before' WHERE service_id=%s AND phase='before'",(uid,))
            cur.executemany('INSERT INTO photos(id,service_id,phase,object_key) VALUES(%s,%s,%s,%s)',rows)
        cur.execute("SELECT object_key FROM photos WHERE service_id=%s AND phase='before' ORDER BY object_key",(uid,))
        keys=[row[0] for row in cur.fetchall()]
        survey['photoCount']=len(keys)
        if issuing:
            cur.execute('SELECT c.name,u.name FROM customers c JOIN users u ON u.id=%s WHERE c.id=%s',(v['staff'],v['customer']))
            client,tech=cur.fetchone()
            survey.update(number=number(cur,'PI'),date=today().isoformat(),customer=client,technician=tech,
                          code=v['code'],place=v['place'],pest=v['pest'],company=site_config.read(cur)['company'],
                          inspectedAt=datetime.now(ZONE).strftime('%d %b %Y, %H:%M %Z'))
            raw=paper(survey,keys)
            doc=uuid.uuid4().hex
            key=archive.put(archive.prefix(v)+'/survey/'+doc+'.pdf',raw,'application/pdf')
            cur.execute("""INSERT INTO documents(id,service_id,kind,revision,object_key,checksum,status,token_hash)
                VALUES(%s,%s,'survey',%s,%s,%s,'issued',%s)""",
                        (doc,uid,len(history)+1,key,hashlib.sha256(raw).digest(),secrets.token_bytes(32)))
    cur.execute("""INSERT INTO site_visits(service_id,version,snapshot,document_id,history)
        VALUES(%s,%s,%s,%s,%s) ON DUPLICATE KEY UPDATE version=VALUES(version),snapshot=VALUES(snapshot),
        document_id=VALUES(document_id),history=VALUES(history),started_at=NULL,started_by=NULL""",
        (uid,uuid.uuid4().hex,json.dumps(survey) if survey else None,doc,json.dumps(history)))
    en,zh={'survey':('Issued pest inspection','出具勘测报告'),'survey-draft':('Saved inspection draft','保存勘测草稿'),
           'survey-void':('Voided pest inspection','作废勘测报告')}[action]
    audit.record(cur,actor,'services',action.replace('-','_'),'service',uid,v['code'],en,zh,
                 reason=reason)
