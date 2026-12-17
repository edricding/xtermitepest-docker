import hashlib,os,secrets,time
import pymysql
from flask import Flask,request,abort,make_response
from werkzeug.security import check_password_hash
app=Flask(__name__)
app.config['MAX_CONTENT_LENGTH']=4096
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

