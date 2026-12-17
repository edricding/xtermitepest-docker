import hashlib,os,secrets,time
import pymysql
from flask import Flask,request,abort,make_response
from werkzeug.security import check_password_hash
app=Flask(__name__)
app.config['MAX_CONTENT_LENGTH']=16384
def db():
 return pymysql.connect(host='db',user='xt',password=os.environ['MYSQL_PASSWORD'],database='xt',autocommit=True)
def digest(s):return hashlib.sha256(s.encode()).digest()
@app.post('/api/login')
def login():
 if not request.is_json:abort(400)
 data=payload()
 with db() as conn,conn.cursor() as c:
  conn.begin()
  c.execute("SELECT id,password_hash FROM users WHERE email=%s AND active=1 AND role IN ('admin','staff') AND password_hash IS NOT NULL FOR UPDATE",(str(data.get('email','')),))
  user=c.fetchone()
  if not user or not check_password_hash(user[1],str(data.get('password',''))):abort(401)
  token=secrets.token_urlsafe(32)
  c.execute('DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()')
  c.execute('INSERT INTO sessions VALUES(%s,%s,UTC_TIMESTAMP()+INTERVAL 8 HOUR)',(digest(token),user[0]))
  conn.commit()
 res=make_response('',204)
 res.set_cookie('__Host-xt',token,secure=True,httponly=True,samesite='Lax',max_age=28800)
 return res
@app.get('/api/auth')
def auth():
 with db() as conn,conn.cursor() as c:
  c.execute("SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=%s AND expires_at>UTC_TIMESTAMP() AND u.active=1 AND u.role IN ('admin','staff')",(digest(request.cookies.get('__Host-xt','')),))
  if not c.fetchone():abort(401)
 return '',204
@app.post('/api/logout')
def logout():
 if not request.is_json:abort(400)
 with db() as conn,conn.cursor() as c:
  c.execute('DELETE FROM sessions WHERE token_hash=%s',(digest(request.cookies.get('__Host-xt','')),))
 res=make_response('',204)
 res.delete_cookie('__Host-xt',secure=True)
 return res
from werkzeug.security import generate_password_hash
import re, uuid

def payload():
    data = request.get_json()
    if not isinstance(data, dict) or any(not isinstance(v,str) for v in data.values()):
        abort(400)
    return data

def identity(cur):
    cur.execute("""SELECT u.id,u.role FROM sessions s JOIN users u ON s.user_id=u.id
                   WHERE s.token_hash=%s AND s.expires_at>UTC_TIMESTAMP()
                   AND u.active=1 AND u.role IN ('admin','staff') FOR UPDATE""",
                (digest(request.cookies.get('__Host-xt','')),))
    row = cur.fetchone()
    if not row:
        abort(401)
    return row

@app.get('/api/directory')
def directory():
    with db() as conn, conn.cursor() as cur:
        uid, role = identity(cur)
        cur.execute("""SELECT id,name,role,avatar,employee_no,active,
                       IF(id=%s OR %s='admin',email,NULL) FROM users
                       WHERE password_hash IS NOT NULL AND (id=%s OR %s='admin' OR
                       (active=1 AND role IN ('staff','admin'))) ORDER BY employee_no""",
                    (uid,role,uid,role))
        return dict(me=uid,accounts=[dict(id=i,name=n,role=r,avatar=a,
                    employeeNo=(no or '').removeprefix('XT'),active='yes' if active else 'no',
                    email=email or '') for i,n,r,a,no,active,email in cur.fetchall()])

def new_hash(data):
    password = data.get('password','')
    if not 12 <= len(password) <= 128 or not password.strip():
        abort(400)
    return generate_password_hash(password,method='scrypt:32768:8:1')

@app.post('/api/accounts/<action>')
def manage(action):
    data = payload()
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        uid, role = identity(cur)
        if action != 'change' and role != 'admin':
            abort(403)
        target = uid if action=='change' else data.get('id','')
        if action != 'create':
            cur.execute('SELECT id,role,password_hash FROM users WHERE id=%s AND password_hash IS NOT NULL FOR UPDATE',(target,))
            row = cur.fetchone()
            if not row:
                abort(404)
            target, target_role, old_hash = row
        revoke = False
        if action in ('change','reset'):
            if action=='change' and not check_password_hash(old_hash,data.get('current','')):
                abort(403)
            cur.execute('UPDATE users SET password_hash=%s WHERE id=%s',(new_hash(data),target))
            revoke = True
        elif action=='delete':
            if target_role!='staff' or target==uid:
                abort(403)
            # Keep foreign keys and the original employee number for service history.
            cur.execute("""UPDATE users SET active=0,password_hash=NULL,
                        email=CONCAT(UUID(),'@deleted.invalid') WHERE id=%s""",(target,))
            revoke = True
        elif action=='status':
            if target_role!='staff' or data.get('active') not in ('yes','no'):
                abort(403)
            revoke = data['active']=='no'
            cur.execute('UPDATE users SET active=%s WHERE id=%s',(not revoke,target))
        elif action in ('create','edit'):
            name = data.get('name','').strip()
            email = data.get('email','').strip().lower()
            avatar = data.get('avatar','default')
            if not name or len(name)>160 or len(email)>254 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):
                abort(400)
            if not re.fullmatch('default|(male|female)-(young|middle|senior)',avatar) and not (action=='edit' and target=='admin' and avatar=='boar'):
                abort(400)
            if 'role' in data or 'active' in data:
                abort(400)
            try:
                if action=='create':
                    cur.execute("""INSERT INTO sequences(name,last_number)
                                SELECT 'employee',COALESCE(MAX(CAST(SUBSTRING(employee_no,3) AS UNSIGNED)),0)+1
                                FROM users ON DUPLICATE KEY UPDATE last_number=sequences.last_number+1""")
                    cur.execute("SELECT last_number FROM sequences WHERE name='employee'")
                    code = 'XT%03d' % cur.fetchone()[0]
                    cur.execute("""INSERT INTO users(id,name,email,avatar,role,employee_no,password_hash)
                                VALUES(%s,%s,%s,%s,'staff',%s,%s)""",
                                (str(uuid.uuid4()),name,email,avatar,code,new_hash(data)))
                else:
                    cur.execute('UPDATE users SET name=%s,email=%s,avatar=%s WHERE id=%s',(name,email,avatar,target))
            except pymysql.err.IntegrityError:
                abort(409)
        else:
            abort(400)
        if revoke:
            cur.execute('DELETE FROM sessions WHERE user_id=%s',(target,))
        conn.commit()
    return '',204


# Customers are shared by authenticated staff and administrators.
CUSTOMER_COLUMNS = 'id,name,phone,email,address,notes,avatar'

def customer_record(row):
    record = dict(zip(CUSTOMER_COLUMNS.split(','), (v or '' for v in row)))
    record['revision'] = digest(app.json.dumps(record)).hex()
    return record

@app.get('/api/customers')
def customers():
    with db() as conn, conn.cursor() as cur:
        identity(cur)
        cur.execute(f'SELECT {CUSTOMER_COLUMNS} FROM customers ORDER BY name,id')
        response = app.json.response([customer_record(row) for row in cur.fetchall()])
        response.headers['Cache-Control'] = 'private, no-store'
        return response

@app.post('/api/customers')
@app.put('/api/customers/<uuid:customer_id>')
def save_customer(customer_id=None):
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        identity(cur)
        data = payload()
        limits = dict(name=160,phone=50,email=254,address=500,notes=2000,avatar=32)
        values = {k:data.get(k,'').strip() for k in limits}
        if any(len(values[k])>limit for k,limit in limits.items()):
            abort(422)
        if not all(values[k] for k in ('name','phone','address')):
            abort(400)
        if values['email'] and not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',values['email']):
            abort(400)
        values['avatar'] = values['avatar'] or 'default'
        if not re.fullmatch('default|(male|female)-(young|middle|senior)',values['avatar']):
            abort(400)
        uid = str(customer_id or uuid.uuid4())
        if customer_id:
            cur.execute(f'SELECT {CUSTOMER_COLUMNS} FROM customers WHERE id=%s FOR UPDATE',(uid,))
            row = cur.fetchone()
            if not row:
                abort(404)
            if customer_record(row)['revision'] != data.get('revision'):
                abort(409)
            cur.execute('UPDATE customers SET name=%s,phone=%s,email=%s,address=%s,notes=%s,avatar=%s WHERE id=%s',
                        (*values.values(),uid))
        else:
            cur.execute(f'INSERT INTO customers ({CUSTOMER_COLUMNS}) VALUES (%s,%s,%s,%s,%s,%s,%s)',
                        (uid,*values.values()))
        conn.commit()
        return customer_record((uid,*values.values())), 200 if customer_id else 201


from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

@app.get('/api/availability')
def availability():
    today = datetime.now(ZoneInfo('Australia/Adelaide')).date()
    end = (today.replace(day=1)+timedelta(days=62)).replace(day=1)
    with db() as conn, conn.cursor() as cur:
        cur.execute("""SELECT DISTINCT DATE(appointment),HOUR(appointment)<12 FROM services
                       WHERE appointment >= %s AND appointment < %s""",(today,end))
        days = {}
        for day, morning in cur.fetchall():
            days.setdefault(day.isoformat(),dict(am=True,pm=True))['am' if morning else 'pm'] = False
        return days

SERVICE_SELECT = """SELECT s.id,s.code,s.customer_id,s.technician_id,s.parent_id,s.appointment,
    s.location,s.pest,s.notes,s.stage,f.result,f.next_steps FROM services s
    LEFT JOIN final_reviews f ON s.id=f.service_id"""

def service_row(row):
    uid,code,customer,staff,parent,at,place,pest,issue,stage,result,plan = row
    return dict(id=uid,code=code,customer=customer,staff=staff,parentVisitId=parent or '',
                day=at.strftime('%Y-%m-%d'),time=at.strftime('%H:%M'),place=place,pest=pest,
                issue=issue or '',stage=stage,result=result or '',plan=plan or '',
                revision=hashlib.sha256(repr(row).encode()).hexdigest())

@app.get('/api/services')
def services():
    with db() as conn, conn.cursor() as cur:
        identity(cur)
        cur.execute(SERVICE_SELECT+' ORDER BY s.appointment DESC,s.code DESC')
        return [service_row(row) for row in cur.fetchall()]

@app.post('/api/services')
@app.put('/api/services/<uuid:service_id>')
def save_service(service_id=None):
    data = {k:v.strip() for k,v in payload().items()}
    uid = str(service_id or uuid.uuid4())
    action = data.get('action','booking')
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        actor,role = identity(cur)
        current = None
        child = None
        if service_id:
            cur.execute(SERVICE_SELECT+' WHERE s.id=%s FOR UPDATE',(uid,))
            row = cur.fetchone()
            if not row: abort(404)
            current = service_row(row)
            if data.get('revision') != current['revision']: abort(409)
            cur.execute('SELECT appointment FROM services WHERE parent_id=%s FOR UPDATE',(uid,))
            child = cur.fetchone()
        if action == 'booking':
            if current and current['stage'] != 'booked': abort(409)
            if any(not data.get(k) for k in ('customer','staff','day','time','place','pest')): abort(400)
            try:
                at = datetime.strptime(data['day']+' '+data['time'],'%Y-%m-%d %H:%M')
            except ValueError:
                abort(400)
            if at.year < 1000 or at.strftime('%H:%M') != data['time']: abort(400)
            customer,staff = data['customer'],data['staff']
            cur.execute('SELECT id FROM customers WHERE id=%s',(customer,))
            if not cur.fetchone(): abort(400)
            cur.execute("""SELECT employee_no FROM users WHERE id=%s AND active=1
                           AND role IN ('admin','staff') AND password_hash IS NOT NULL FOR SHARE""",(staff,))
            tech = cur.fetchone()
            if not tech or not tech[0]: abort(400)
            parent = data.get('parentVisitId') or None
            if current and (parent or '') != current['parentVisitId']: abort(409)
            if parent:
                cur.execute('SELECT customer_id,appointment,stage FROM services WHERE id=%s FOR UPDATE',(parent,))
                prior = cur.fetchone()
                if not prior or prior[0]!=customer or prior[1]>=at or prior[2] not in ('followup','revisit'): abort(409)
                cur.execute('SELECT id FROM services WHERE parent_id=%s AND id<>%s',(parent,uid))
                if cur.fetchone(): abort(409)
            fields = (customer,staff,at,data['place'],data['pest'],data.get('issue',''))
            if current:
                cur.execute("""UPDATE services SET customer_id=%s,technician_id=%s,appointment=%s,
                               location=%s,pest=%s,notes=%s WHERE id=%s""",(*fields,uid))
            else:
                day = at.strftime('%Y%m%d')
                seq = 'service-'+day
                cur.execute("""INSERT INTO sequences(name,last_number) VALUES(%s,1)
                               ON DUPLICATE KEY UPDATE last_number=last_number+1""",(seq,))
                cur.execute('SELECT last_number FROM sequences WHERE name=%s',(seq,))
                code = tech[0]+day+str(cur.fetchone()[0]).zfill(3)
                cur.execute("""INSERT INTO services(customer_id,technician_id,appointment,location,pest,notes,
                               id,code,parent_id,stage) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,'booked')""",
                            (*fields,uid,code,parent))
        else:
            if not current: abort(400)
            if role!='admin' and actor!=current['staff']: abort(403)
            if action=='approve':
                if current['stage']!='booked': abort(409)
                stage='inspected'
            elif action=='summary':
                stage=data.get('stage')
                if current['stage']=='booked' or child: abort(409)
                if stage not in ('closed','followup','revisit') or not data.get('result'): abort(400)
                cur.execute("""INSERT INTO final_reviews(service_id,result,outcome,next_steps)
                    VALUES(%s,%s,%s,%s) ON DUPLICATE KEY UPDATE result=VALUES(result),
                    outcome=VALUES(outcome),next_steps=VALUES(next_steps)""",
                    (uid,data['result'],stage,data.get('plan','')))
            else: abort(400)
            cur.execute('UPDATE services SET stage=%s WHERE id=%s',(stage,uid))
        cur.execute(SERVICE_SELECT+' WHERE s.id=%s',(uid,))
        saved = service_row(cur.fetchone())
        conn.commit()
        return saved,200 if current else 201
