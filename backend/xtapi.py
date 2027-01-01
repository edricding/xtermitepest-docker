import hashlib,os,secrets,time
from threading import BoundedSemaphore
import pymysql
from flask import Flask,request,abort,make_response,has_request_context
from werkzeug.security import check_password_hash
import mailer
import expenses
import payroll
import finance
import reports
import customer_duplicates as customer_identity
import audit
app=Flask(__name__)
app.config['MAX_CONTENT_LENGTH']=16384
audit.init_app(app)
class PasswordChangeRequired(Exception): pass
@app.errorhandler(PasswordChangeRequired)
def password_change_required(_):
 return {'error':'password_change_required'},403,{'Cache-Control':'private, no-store'}
@app.errorhandler(mailer.MailNotConfigured)
def mail_not_configured(_):
 return {'error':'mail_not_configured'},503,{'Cache-Control':'private, no-store'}
@app.errorhandler(mailer.MailDeliveryError)
def mail_delivery_failed(_):
 return {'error':'mail_delivery_failed'},502,{'Cache-Control':'private, no-store'}
@app.errorhandler(expenses.ReceiptStorageError)
def expense_receipt_storage_failed(_):
 return {'error':'receipt_upload_failed'},503,{'Cache-Control':'private, no-store'}
# Single Gunicorn worker: one large document in memory and one short wait.
# Reserve the remaining thread for ordinary requests. Never replay a write.
_document_slots = BoundedSemaphore(2)
_document_writer = BoundedSemaphore(1)

@app.before_request
def admit_document():
    if request.method != 'POST': return
    if request.endpoint == 'sign_by_link':
        if request.view_args.get('action') != 'sign': return
    elif request.endpoint not in ('save_archive','pest_report','create_invoice'):
        return
    if _document_slots.acquire(blocking=False):
        if _document_writer.acquire(timeout=1.5):
            request.environ['xt.document_slot'] = True
            return
        _document_slots.release()
    return {'error':'document_busy'},503,{'Retry-After':'3','Cache-Control':'private, no-store'}

@app.teardown_request
def release_document(_error):
    if request.environ.pop('xt.document_slot',False):
        _document_writer.release()
        _document_slots.release()

@app.errorhandler(pymysql.err.OperationalError)
def database_failure(error):
    if error.args[0] not in (1040,1205,1213,2002,2003,2006,2013):
        raise error
    app.logger.warning('Database unavailable: endpoint=%s code=%s',request.endpoint,error.args[0])
    return {'error':'service_unavailable'},503,{'Cache-Control':'private, no-store'}

def db():
 # CLI migrations may wait 30s for the schema lock and run longer DDL.
 limits = dict(connect_timeout=4,read_timeout=20,write_timeout=15,
               init_command='SET SESSION innodb_lock_wait_timeout=8') if has_request_context() else {}
 return pymysql.connect(host='db',user='xt',password=os.environ['MYSQL_PASSWORD'],database='xt',autocommit=True,**limits)
def digest(s):return hashlib.sha256(s.encode()).digest()
REMEMBER_PREFIX='field.remember.'
WEB_REMEMBER='web.remember.'
REMEMBERED=(REMEMBER_PREFIX, WEB_REMEMBER)
REMEMBER_SECONDS=365*86400

def set_session_cookie(res,token):
 age=REMEMBER_SECONDS if token.startswith(REMEMBERED) else 28800
 res.set_cookie('__Host-xt',token,secure=True,httponly=True,samesite='Lax',max_age=age)
 res.headers['Cache-Control']='private, no-store'
 return res

def session_response(token):
 return set_session_cookie(make_response('',204),token)

@app.post('/api/login')
def login():
 if not request.is_json:abort(400)
 data=payload()
 with db() as conn,conn.cursor() as c:
  conn.begin()
  c.execute("SELECT id,password_hash,must_change_password FROM users WHERE email=%s AND active=1 AND role IN ('admin','staff') AND password_hash IS NOT NULL FOR UPDATE",(str(data.get('email','')),))
  user=c.fetchone()
  if not user or not check_password_hash(user[1],str(data.get('password',''))):abort(401)
  # The prefix is part of the hashed session key. Removing it invalidates the session.
  prefix='field.' if data.get('mode')=='field' else ''
  if data.get('remember')=='true':
   if prefix:
    prefix='field.pending.' if user[2] else REMEMBER_PREFIX
   else:
    prefix='web.pending.' if user[2] else WEB_REMEMBER
  token=prefix+secrets.token_urlsafe(32)
  # Session cleanup runs after releasing the user lock.
  c.execute('INSERT INTO sessions VALUES(%s,%s,UTC_TIMESTAMP()+INTERVAL %s SECOND)',(digest(token),user[0],REMEMBER_SECONDS if prefix in REMEMBERED else 28800))
  who=audit.actor_snapshot(c,user[0])
  audit.record(c,user[0],'accounts','logged_in','session',user[0],who['name'],
               f"Signed in: {who['name']}",f"登录后台：{who['name']}")
  conn.commit()
  try:
   c.execute('DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()')
  except pymysql.err.OperationalError:
   app.logger.warning('Expired session cleanup deferred')
 res=session_response(token)
 if user[2]:res.headers['X-Password-Change-Required']='1'
 return res
@app.get('/api/web-entry')
def web_entry():
 # The public site may learn only which built-in avatar to display.
 headers={'Cache-Control':'private, no-store','Vary':'Origin, Cookie'}
 origin=request.headers.get('Origin')
 if origin in ('https://xtermitepest.com.au','https://www.xtermitepest.com.au'):
  headers.update({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'})
 token=request.cookies.get('__Host-xt')
 if not token or field_session():return {},200,headers
 with db() as conn,conn.cursor() as c:
  c.execute('''SELECT u.avatar FROM sessions s JOIN users u ON u.id=s.user_id
               WHERE s.token_hash=%s AND s.expires_at>UTC_TIMESTAMP() AND u.active=1
               AND u.must_change_password=0 AND u.role IN ('admin','staff')''',(digest(token),))
  row=c.fetchone()
 return ({'avatar':row[0] or 'default'} if row else {}),200,headers

def auth_connection():
 # Parallel static files each make an auth subrequest. Retry only a refused
 # connection, before any SQL runs. Sustained saturation still fails closed.
 for delay in (0.05,0.12,0.25,None):
  try:
   return db()
  except pymysql.err.OperationalError as exc:
   if exc.args[0]!=1040 or delay is None: raise
   time.sleep(delay)

@app.get('/api/auth')
def auth():
 with auth_connection() as conn,conn.cursor() as c:
  c.execute("SELECT u.must_change_password FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=%s AND expires_at>UTC_TIMESTAMP() AND u.active=1 AND u.role IN ('admin','staff')",(digest(request.cookies.get('__Host-xt','')),))
  row=c.fetchone()
  if not row:abort(401)
 res=make_response('',204)
 res.headers['Cache-Control']='private, no-store'
 if row[0]:res.headers['X-Password-Change-Required']='1'
 elif request.cookies.get('__Host-xt','').startswith(WEB_REMEMBER):res.headers['X-Web-Remembered']='1'
 return res
@app.post('/api/logout')
def logout():
 if not request.is_json:abort(400)
 with db() as conn,conn.cursor() as c:
  conn.begin()
  c.execute("""SELECT u.id,u.name FROM sessions s JOIN users u ON u.id=s.user_id
               WHERE s.token_hash=%s FOR UPDATE""",(digest(request.cookies.get('__Host-xt','')),))
  row=c.fetchone()
  c.execute('DELETE FROM sessions WHERE token_hash=%s',(digest(request.cookies.get('__Host-xt','')),))
  if row:
   audit.record(c,row[0],'accounts','logged_out','session',row[0],row[1],
                f"Signed out: {row[1]}",f"退出后台：{row[1]}")
  conn.commit()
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

def field_session():
    return request.cookies.get('__Host-xt','').startswith('field.')

def identity(cur,allow_password_change=False):
    cur.execute("""SELECT u.id,u.role,u.must_change_password FROM sessions s JOIN users u ON s.user_id=u.id
                   WHERE s.token_hash=%s AND s.expires_at>UTC_TIMESTAMP()
                   AND u.active=1 AND u.role IN ('admin','staff') FOR UPDATE""",
                (digest(request.cookies.get('__Host-xt','')),))
    row = cur.fetchone()
    if not row:
        abort(401)
    if row[2] and not allow_password_change:
        raise PasswordChangeRequired()
    if field_session():
        if row[1]=='admin':
            rule=request.url_rule.rule
            if request.headers.get('X-Field-Workspace')=='manage' and (
                rule in ('/api/directory','/api/customers','/api/products','/api/ledger','/api/invoices/status')
                or (rule=='/api/services' and request.method=='POST' and payload().get('action','booking')=='booking')
                or rule in ('/api/services/<uuid:service_id>/pest-report','/api/services/<uuid:service_id>/files/<file_id>/deliver')
                or rule.startswith('/api/customers/')
                or rule in ('/api/services/<uuid:service_id>/quote-voids','/api/services/<uuid:service_id>/manage')
                or (request.method=='GET' and rule.startswith('/api/services'))):
                return row[0], 'admin'
            if request.method=='GET' and '/files/' in rule and rule.startswith('/api/services/'):
                return row[0], 'admin'
        return row[0], 'staff'
    return row[0], row[1]

@app.get('/api/directory')
def directory():
    with db() as conn, conn.cursor() as cur:
        uid, role = identity(cur)
        cur.execute("""SELECT id,name,role,avatar,employee_no,active,
                       IF(id=%s OR %s='admin',email,NULL) FROM users
                       WHERE password_hash IS NOT NULL AND (id=%s OR %s='admin' OR
                       (active=1 AND role IN ('staff','admin'))) ORDER BY employee_no""",
                    (uid,role,uid,role))
        result=dict(me=uid,field=field_session(),canManage=False,accounts=[dict(id=i,name=n,role=role if i==uid else r,avatar=a,
                    employeeNo=(no or '').removeprefix('XT'),active='yes' if active else 'no',
                    email=email or '') for i,n,r,a,no,active,email in cur.fetchall() if not field_session() or role=="admin" or i==uid])
        result['technicianLicense']=site_config.technician(cur,uid)
        if field_session():
            cur.execute("SELECT role FROM users WHERE id=%s",(uid,))
            result['canManage']=cur.fetchone()[0]=='admin'
            for account in result['accounts']:
                if account['id']!=uid: account['email']=''
        token=request.cookies.get('__Host-xt','')
        if token.startswith(REMEMBERED):
            cur.execute('''UPDATE sessions SET expires_at=UTC_TIMESTAMP()+INTERVAL %s SECOND
                WHERE token_hash=%s AND expires_at>UTC_TIMESTAMP()
                AND expires_at<UTC_TIMESTAMP()+INTERVAL 364 DAY''',(REMEMBER_SECONDS,digest(token)))
            return set_session_cookie(make_response(result),token)
        return result

def password_value(value):
    if not isinstance(value,str) or not 12 <= len(value) <= 128 or not value.strip():
        abort(400)
    return value

def hash_password(value):
    return generate_password_hash(password_value(value),method='scrypt:32768:8:1')

def password_mode(data):
    mode=data.get('passwordMode')
    if mode not in ('default','custom'):
        abort(400)
    return mode

def custom_password(data):
    password=password_value(data.get('password'))
    if data.get('confirm') != password:
        abort(400)
    return password

@app.post('/api/accounts/<action>')
def manage(action):
    data = payload()
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        uid, role = identity(cur,allow_password_change=action=='complete-reset')
        if action=='license':
            if role not in ('admin','staff') or data.get('id',uid)!=uid: abort(403)
            number=site_config.license_number(data.get('number'))
            prior=site_config.technician(cur,uid,True)
            cur.execute('INSERT INTO technician_licenses(user_id,license_no) VALUES(%s,%s) ON DUPLICATE KEY UPDATE license_no=%s',(uid,number,number))
            audit.record(cur,uid,'accounts','updated','user',uid,uid,
                         'Updated own technician license','更新本人技师执照',
                         before={'license_no':prior},after={'license_no':number})
            conn.commit()
            return '',204
        if action=='complete-reset':
            cur.execute('SELECT must_change_password,password_hash FROM users WHERE id=%s FOR UPDATE',(uid,))
            row=cur.fetchone()
            if not row or not row[0]:
                abort(409)
            password=custom_password(data)
            if check_password_hash(row[1],password):
                return {'error':'temporary_password_reused'},400
            cur.execute('UPDATE users SET password_hash=%s,must_change_password=0 WHERE id=%s',
                        (hash_password(password),uid))
            cur.execute('DELETE FROM sessions WHERE user_id=%s',(uid,))
            audit.record(cur,uid,'accounts','password_changed','user',uid,
                         audit.actor_snapshot(cur,uid)['name'],
                         'Completed the required password change',
                         '完成首次登录后的必需密码修改',
                         after={'password_changed':True,'must_change_password':False,'sessions_revoked':True})
            remember=request.cookies.get('__Host-xt','').startswith(('field.pending.', 'web.pending.'))
            remembered_prefix=REMEMBER_PREFIX if field_session() else WEB_REMEMBER
            token=(remembered_prefix if remember else 'field.' if field_session() else '')+secrets.token_urlsafe(32)
            cur.execute('INSERT INTO sessions VALUES(%s,%s,UTC_TIMESTAMP()+INTERVAL %s SECOND)',
                        (digest(token),uid,REMEMBER_SECONDS if remember else 28800))
            conn.commit()
            return session_response(token)
        if action != 'change' and role != 'admin':
            abort(403)
        target = uid if action=='change' else data.get('id','')
        target_name=target_email=None
        if action != 'create':
            cur.execute('''SELECT id,role,password_hash,name,email,avatar,employee_no,active
                           FROM users WHERE id=%s AND password_hash IS NOT NULL FOR UPDATE''',(target,))
            row = cur.fetchone()
            if not row:
                abort(404)
            target, target_role, old_hash, target_name, target_email, target_avatar, target_employee_no, target_active = row
        revoke = False
        pending_email = None
        if action in ('change','reset'):
            if action=='change':
                if not check_password_hash(old_hash,data.get('current','')):
                    abort(403)
                hash_value=hash_password(data.get('password'))
                must_change=False
            else:
                mode=password_mode(data)
                if mode=='custom':
                    hash_value=hash_password(custom_password(data))
                    must_change=False
                else:
                    if data.get('password') or data.get('confirm'):
                        abort(400)
                    temporary=mailer.temporary_password()
                    hash_value=hash_password(temporary)
                    must_change=True
                    pending_email=(target_name,target_email,temporary,True)
            cur.execute('UPDATE users SET password_hash=%s,must_change_password=%s WHERE id=%s',(hash_value,must_change,target))
            revoke = True
            if action=='change':
                audit.record(cur,uid,'accounts','password_changed','user',target,target_name,
                             'Changed own password','修改本人密码',
                             after={'password_changed':True,'must_change_password':False,'sessions_revoked':True})
            else:
                audit.record(cur,uid,'accounts','password_reset','user',target,target_name,
                             f"Reset password for {target_name}",f"重置 {target_name} 的密码",
                             after={'target_name':target_name,'target_role':target_role,
                                    'target_employee_no':target_employee_no,'password_changed':True,
                                    'must_change_password':bool(must_change),'sessions_revoked':True,
                                    'password_email_sent':pending_email is not None})
        elif action=='delete':
            if target_role not in ('admin','staff') or target==uid:
                abort(403)
            # Keep foreign keys and the original employee number for service history.
            cur.execute("""UPDATE users SET active=0,password_hash=NULL,
                        email=CONCAT(UUID(),'@deleted.invalid'),must_change_password=0 WHERE id=%s""",(target,))
            revoke = True
            audit.record(cur,uid,'accounts','deleted','user',target,target_name,
                         f"Deleted account {target_name}",f"删除账号 {target_name}",
                         before={'name':target_name,'email':target_email,'role':target_role,
                                 'employee_no':target_employee_no,'active':bool(target_active),'avatar':target_avatar},
                         after={'active':False,'deleted':True,'sessions_revoked':True})
        elif action=='status':
            if target_role!='staff' or data.get('active') not in ('yes','no'):
                abort(403)
            revoke = data['active']=='no'
            cur.execute('UPDATE users SET active=%s WHERE id=%s',(not revoke,target))
            enabled=not revoke
            if bool(target_active)!=enabled:
                audit.record(cur,uid,'accounts','enabled' if enabled else 'disabled','user',target,target_name,
                             ('Enabled' if enabled else 'Disabled')+f" account {target_name}",
                             ('启用' if enabled else '停用')+f"账号 {target_name}",
                             before={'active':bool(target_active)},after={'active':enabled})
        elif action in ('create','edit'):
            name = data.get('name','').strip()
            email = data.get('email','').strip().lower()
            avatar = data.get('avatar','default')
            if not name or len(name)>160 or len(email)>254 or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):
                abort(400)
            if not re.fullmatch('default|(male|female)-(young|middle|senior)',avatar) and not (action=='edit' and avatar=='boar' and target_role=='admin' and (target=='admin' or target_avatar=='boar')):
                abort(400)
            new_role=data.get('role','staff')
            if action=='create' and new_role not in ('admin','staff'):
                abort(400)
            if action=='edit' and ('role' in data or 'active' in data):
                abort(400)
            try:
                if action=='create':
                    mode=password_mode(data)
                    if mode=='custom':
                        hash_value=hash_password(custom_password(data))
                        must_change=False
                    else:
                        if data.get('password') or data.get('confirm'):
                            abort(400)
                        temporary=mailer.temporary_password()
                        hash_value=hash_password(temporary)
                        must_change=True
                    cur.execute("""INSERT INTO sequences(name,last_number)
                                SELECT 'employee',COALESCE(MAX(CAST(SUBSTRING(employee_no,3) AS UNSIGNED)),0)+1
                                FROM users ON DUPLICATE KEY UPDATE last_number=sequences.last_number+1""")
                    cur.execute("SELECT last_number FROM sequences WHERE name='employee'")
                    code = 'XT%03d' % cur.fetchone()[0]
                    new_id = str(uuid.uuid4())
                    cur.execute("""INSERT INTO users(id,name,email,avatar,role,employee_no,password_hash,must_change_password)
                                VALUES(%s,%s,%s,%s,%s,%s,%s,%s)""",
                                (new_id,name,email,avatar,new_role,code,hash_value,must_change))
                    if mode=='default':
                        pending_email=(name,email,temporary,False)
                    audit.record(cur,uid,'accounts','created','user',new_id,name,
                                 f"Created account {name} ({code})",f"创建账号 {name}（{code}）",
                                 after={'name':name,'email':email,'role':new_role,'employee_no':code,
                                        'active':True,'avatar':avatar,
                                        'password_mode':'temporary_email' if mode=='default' else 'custom',
                                        'must_change_password':bool(must_change),
                                        'password_email_sent':mode=='default'})
                else:
                    cur.execute('UPDATE users SET name=%s,email=%s,avatar=%s WHERE id=%s',(name,email,avatar,target))
                    audit.record(cur,uid,'accounts','updated','user',target,target_name,
                                 f"Updated account {target_name}",f"修改账号 {target_name}",
                                 before={'name':target_name,'email':target_email,'avatar':target_avatar},
                                 after={'name':name,'email':email,'avatar':avatar})
            except pymysql.err.IntegrityError:
                abort(409)
        else:
            abort(400)
        if revoke:
            cur.execute('DELETE FROM sessions WHERE user_id=%s',(target,))
        if pending_email:
            mailer.send_temporary_password(*pending_email,site=site_config.read(cur))
        conn.commit()
    return '',204


# Only administrators manage the customer directory.
CUSTOMER_COLUMNS = 'id,name,phone,email,address,notes,avatar'
CUSTOMER_WRITE_LOCK = 'xt-customer-write'
CUSTOMER_NO_STORE = {'Cache-Control': 'private, no-store'}

def customer_record(row):
    record = dict(zip(CUSTOMER_COLUMNS.split(','), (v or '' for v in row)))
    record['revision'] = digest(app.json.dumps(record)).hex()
    return record

def customer_write_lock(cur):
    cur.execute('SELECT GET_LOCK(%s,10)', (CUSTOMER_WRITE_LOCK,))
    return cur.fetchone()[0] == 1

def release_customer_write_lock(cur):
    try:
        cur.execute('SELECT RELEASE_LOCK(%s)', (CUSTOMER_WRITE_LOCK,))
        cur.fetchone()
    except Exception:
        pass

@app.get('/api/customers')
def customers():
    with db() as conn, conn.cursor() as cur:
        if identity(cur)[1]!='admin': abort(403)
        cur.execute(f'SELECT {CUSTOMER_COLUMNS},archived FROM customers ORDER BY name,id')
        response = app.json.response([dict(customer_record(row[:-1]), archived=bool(row[-1])) for row in cur.fetchall()])
        response.headers['Cache-Control'] = 'private, no-store'
        return response

@app.post('/api/customers/<uuid:customer_id>/archive')
@app.post('/api/customers/<uuid:customer_id>/unarchive')
def archive_customer(customer_id):
    archive = request.path.endswith('/archive')
    uid = str(customer_id)
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        actor, role = identity(cur)
        if role != 'admin':
            abort(403)
        data = request.get_json()
        if not isinstance(data, dict) or data.get('confirmed') is not True:
            abort(400)
        cur.execute(f'SELECT {CUSTOMER_COLUMNS},archived FROM customers WHERE id=%s FOR UPDATE', (uid,))
        row = cur.fetchone()
        if not row:
            abort(404)
        if bool(row[-1]) == archive:
            return '', 204
        if customer_record(row[:-1])['revision'] != data.get('revision'):
            abort(409)
        cur.execute('UPDATE customers SET archived=%s WHERE id=%s', (archive,uid))
        audit.record(cur, actor, 'customers', 'archived' if archive else 'unarchived', 'customer', uid, row[1],
                     f'Archived customer {row[1]}' if archive else f'Unarchived customer {row[1]}',
                     f'归档客户 {row[1]}' if archive else f'取消归档客户 {row[1]}',
                     before={'archived': not archive}, after={'archived': archive})
        conn.commit()
        return '', 204

@app.post('/api/customers/duplicate-check')
def check_customer_duplicates():
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        actor,role = identity(cur)
        if role!='admin': abort(403)
        data = payload()
        target = data.get('customerId', '').strip() or None
        if target:
            try:
                target = str(uuid.UUID(target))
            except (ValueError, AttributeError):
                abort(400)
            cur.execute('SELECT id FROM customers WHERE id=%s', (target,))
            if not cur.fetchone():
                abort(404)
        phone_raw, email_raw = data.get('phone', '').strip(), data.get('email', '').strip()
        if len(phone_raw) > 50 or len(email_raw) > 254:
            abort(422)
        phone_normalized = customer_identity.normalize_phone(phone_raw)
        email_normalized = customer_identity.normalize_email(email_raw)
        if email_normalized and len(email_normalized) > 254:
            abort(422)
        matches = customer_identity.find_matches(
            cur, phone_normalized, email_normalized, exclude_id=target)
        action = 'edit' if target else 'create'
        token = expires_at = None
        if matches:
            token, expires_at = customer_identity.issue_challenge(
                cur, actor, action, target, phone_normalized, email_normalized, matches,
                phone_raw, email_raw)
        conn.commit()
        return {'action': action, 'matches': matches, 'confirmationToken': token,
                'expiresAt': expires_at}, CUSTOMER_NO_STORE

@app.post('/api/customers')
@app.put('/api/customers/<uuid:customer_id>')
def save_customer(customer_id=None):
    with db() as conn, conn.cursor() as cur:
        if not customer_write_lock(cur):
            return {'error': 'customer_write_busy'}, 503, CUSTOMER_NO_STORE
        try:
            conn.begin()
            actor,role=identity(cur)
            if role!='admin': abort(403)
            # Clients may PUT the complete GET response. Archive state is read-only here.
            data = request.get_json()
            if not isinstance(data, dict):
                abort(400)
            data = {k:v for k,v in data.items() if k != 'archived'}
            if any(not isinstance(v,str) for v in data.values()):
                abort(400)
            source=data.get('enquiryId')
            if source:
                if role!='admin': abort(403)
                if customer_id: abort(400)
                cur.execute('SELECT customer_id,title FROM enquiries WHERE id=%s FOR UPDATE',(source,))
                linked=cur.fetchone()
                if not linked: abort(404)
                if linked[0]:
                    conn.rollback()
                    return {'error':'enquiry_already_linked','customerId':linked[0]},409,CUSTOMER_NO_STORE
            limits = dict(name=160,phone=50,email=254,address=500,notes=2000,avatar=32)
            if not isinstance(data.get('phone',''),str): abort(400)
            values = {k:data.get(k,'').strip() for k in limits}
            if any(len(values[k])>limit for k,limit in limits.items()):
                abort(422)
            if not all(values[k] for k in ('name','address')):
                abort(400)
            if len(values['email'].lower()) > 254:
                abort(422)
            if values['email'] and not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',values['email']):
                abort(400)
            values['avatar'] = values['avatar'] or 'default'
            if not re.fullmatch('default|(male|female)-(young|middle|senior)',values['avatar']):
                abort(400)
            uid = str(customer_id or uuid.uuid4())
            action = 'edit' if customer_id else 'create'
            target = uid if customer_id else None
            if customer_id:
                cur.execute(f'SELECT {CUSTOMER_COLUMNS},archived FROM customers WHERE id=%s FOR UPDATE',(uid,))
                row = cur.fetchone()
                if not row:
                    abort(404)
                archived = bool(row[-1])
                if customer_record(row)['revision'] != data.get('revision'):
                    abort(409)
                previous_customer = dict(zip(CUSTOMER_COLUMNS.split(','), row))
            phone_normalized = customer_identity.normalize_phone(values['phone'])
            email_normalized = customer_identity.normalize_email(values['email'])
            # Customer mutations are serialized by the named lock. Re-read the matches as
            # a locking read so a token can never authorize an earlier/stale result set.
            matches = customer_identity.find_matches(
                cur, phone_normalized, email_normalized, exclude_id=target, lock=True)
            confirmed = False
            reason = ''
            if matches:
                token = data.get('duplicateConfirmationToken', '')
                reason = data.get('duplicateReason', '').strip()
                if not customer_identity.valid_confirmation(
                        cur, token, actor, action, target,
                        phone_normalized, email_normalized, matches, values['phone'], values['email']):
                    conn.rollback()
                    return customer_identity.duplicate_payload(
                        cur, actor, action, target, phone_normalized, email_normalized, matches,
                        values['phone'], values['email']),409,CUSTOMER_NO_STORE
                if not reason or len(reason) > customer_identity.REASON_MAX:
                    conn.rollback()
                    return {'error':'duplicate_reason_required'},400,CUSTOMER_NO_STORE
                confirmed = True
            if customer_id:
                cur.execute('''UPDATE customers SET name=%s,phone=%s,email=%s,address=%s,notes=%s,avatar=%s,
                               phone_normalized=%s,email_normalized=%s WHERE id=%s''',
                            (*values.values(),phone_normalized,email_normalized,uid))
            else:
                cur.execute(f'''INSERT INTO customers ({CUSTOMER_COLUMNS},phone_normalized,email_normalized)
                                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
                            (uid,*values.values(),phone_normalized,email_normalized))
            if confirmed and not customer_identity.record_confirmation(
                    cur, token, uid, actor, action, reason, matches):
                raise RuntimeError('Customer duplicate confirmation was consumed unexpectedly')
            if source:
                cur.execute('UPDATE enquiries SET customer_id=%s WHERE id=%s AND customer_id IS NULL',(uid,source))
                if cur.rowcount != 1:
                    conn.rollback()
                    return {'error':'enquiry_already_linked'},409,CUSTOMER_NO_STORE
            after_fields={key:values[key] for key in ('name','phone','email','address','avatar')}
            after_fields['notes_recorded']=bool(values['notes'])
            if confirmed:
                after_fields.update(duplicate_confirmed=True,matched_customer_ids=[m['id'] for m in matches])
            if source:
                after_fields['source_enquiry_id']=source
            if customer_id:
                before_fields={key:previous_customer[key] for key in ('name','phone','email','address','avatar')}
                before_fields['notes_recorded']=bool(previous_customer['notes'])
                if previous_customer['notes'] != values['notes']:
                    after_fields['notes_changed']=True
                if any(previous_customer[key]!=values[key] for key in ('name','phone','email','address','avatar','notes')):
                    audit.record(cur,actor,'customers','updated','customer',uid,values['name'],
                                 f"Updated customer {values['name']}"+(' after duplicate confirmation' if confirmed else ''),
                                 f"修改客户 {values['name']}"+('（重复确认）' if confirmed else ''),
                                 before=before_fields,after=after_fields,reason=reason if confirmed else None)
            else:
                audit.record(cur,actor,'customers','created','customer',uid,values['name'],
                             f"Created customer {values['name']}"+(' after duplicate confirmation' if confirmed else ''),
                             f"创建客户 {values['name']}"+('（重复确认）' if confirmed else ''),
                             after=after_fields,reason=reason if confirmed else None)
            if source:
                audit.record(cur,actor,'enquiries','customer_created','enquiry',source,linked[1],
                             f"Created customer {values['name']} from enquiry",f"从客户留言创建客户 {values['name']}",
                             before={'customer_id':None},after={'customer_id':uid,'customer_name':values['name']})
            conn.commit()
            return dict(customer_record((uid,*values.values())), archived=archived if customer_id else False), 200 if customer_id else 201, CUSTOMER_NO_STORE
        except Exception:
            conn.rollback()
            raise
        finally:
            release_customer_write_lock(cur)


from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

@app.get('/api/availability')
def availability():
    today = datetime.now(ZoneInfo('Australia/Adelaide')).date()
    end = (today.replace(day=1)+timedelta(days=62)).replace(day=1)
    with db() as conn, conn.cursor() as cur:
        cur.execute("""SELECT DISTINCT DATE(appointment),HOUR(appointment)<12 FROM services
                       WHERE appointment >= %s AND appointment < %s
                       AND NOT EXISTS(SELECT 1 FROM service_actions sa WHERE sa.service_id=services.id AND sa.operation='cancel')""",(today,end))
        days = {}
        for day, morning in cur.fetchall():
            days.setdefault(day.isoformat(),dict(am=True,pm=True))['am' if morning else 'pm'] = False
        return days

SERVICE_FIELDS = """SELECT s.id,s.code,s.customer_id,s.technician_id,s.parent_id,s.appointment,
    s.location,s.pest,s.notes,s.stage,f.result,f.next_steps,
    (SELECT COUNT(*) FROM quote_voids q WHERE q.service_id=s.id),sa.management,sa.id"""
SERVICE_FROM = """ FROM services s
    LEFT JOIN service_actions sa ON sa.id=(SELECT MAX(sa2.id) FROM service_actions sa2 WHERE sa2.service_id=s.id)
    LEFT JOIN final_reviews f ON s.id=f.service_id"""

SERVICE_SELECT = SERVICE_FIELDS + SERVICE_FROM
# Resume restores an earlier change. Keep display names out of the revision hash.
SERVICE_DISPLAY = SERVICE_FIELDS + """, (SELECT u.name FROM users u WHERE u.id=(
    SELECT a.actor_id FROM service_actions a WHERE a.service_id=s.id AND a.id<=sa.id
    AND a.operation=CASE sa.management WHEN 'rescheduled' THEN 'reschedule'
        WHEN 'held' THEN 'hold' WHEN 'cancelled' THEN 'cancel' END
    ORDER BY a.id DESC LIMIT 1))""" + SERVICE_FROM

def service_row(row):
    uid,code,customer,staff,parent,at,place,pest,issue,stage,result,plan,voids,management,event = row
    if not event: row=row[:-2]
    return dict(id=uid,code=code,customer=customer,staff=staff,parentVisitId=parent or '',
                day=at.strftime('%Y-%m-%d'),time=at.strftime('%H:%M'),place=place,pest=pest,
                issue=issue or '',stage=stage,management=management or '',voidCount=voids,result=result or '',plan=plan or '',
                revision=hashlib.sha256(repr(row if voids else row[:-1]).encode()).hexdigest())

def service_audit_fields(cur,service):
    """Whitelisted service snapshot for audit; booking notes are represented by presence only."""
    cur.execute('SELECT name FROM customers WHERE id=%s',(service['customer'],))
    customer_row=cur.fetchone()
    cur.execute('SELECT name,employee_no FROM users WHERE id=%s',(service['staff'],))
    staff_row=cur.fetchone()
    parent_code=None
    if service.get('parentVisitId'):
        cur.execute('SELECT code FROM services WHERE id=%s',(service['parentVisitId'],))
        parent_row=cur.fetchone()
        parent_code=parent_row[0] if parent_row else None
    return {'code':service['code'],'customer_id':service['customer'],
            'customer_name':customer_row[0] if customer_row else '',
            'staff_id':service['staff'],'staff_name':staff_row[0] if staff_row else '',
            'staff_employee_no':staff_row[1] if staff_row else None,
            'day':service['day'],'time':service['time'],'place':service['place'],'pest':service['pest'],
            'notes_recorded':bool(service.get('issue')),'stage':service['stage'],
            'parent_id':service.get('parentVisitId') or None,'parent_code':parent_code}

def inspection_audit_fields(report,stage,photo_count=0,photos_updated=False):
    if not report:
        return {'stage':stage,'before_photos':photo_count}
    fields={'stage':stage,'diagnosis':report.get('diagnosis',''),'work':report.get('work',''),
            'payment_method':report.get('payment',''),'quote_cents':billing.money(str(report.get('quote','0'))),
            'items':[{'description':item.get('description',''),'qty':int(item.get('qty',0)),
                      'unit_price_cents':billing.money(str(item.get('unit','0'))),
                      'stock_id':item.get('stockId')}
                     for item in report.get('items',[]) if isinstance(item,dict)],
            'before_photos':photo_count}
    if photos_updated:
        fields['before_photos_updated']=True
    return fields

@app.get('/api/services')
def services():
    with db() as conn, conn.cursor() as cur:
        actor,role=identity(cur)
        scope,args=('',()) if role=='admin' else (' WHERE s.technician_id=%s',(actor,))
        cur.execute(SERVICE_DISPLAY+scope+' ORDER BY s.appointment DESC,s.code DESC',args)
        rows = cur.fetchall()
        result=[]
        for row in rows:
            service=with_media(cur,service_row(row[:-1]))
            name=(row[-1] or '').strip()
            if name: service['managementActor']=name
            result.append(service)
        if role!='admin':
            cur.execute('''SELECT DISTINCT c.id,c.name,c.phone,c.email,c.address,c.avatar
                FROM customers c JOIN services s ON s.customer_id=c.id WHERE s.technician_id=%s''',(actor,))
            contacts={r[0]:dict(zip(('id','name','phone','email','address','avatar'),r)) for r in cur.fetchall()}
            for item in result:
                item['assignedContact']=contacts.get(item['customer'])
            # Suppress duplicate follow-up prompts without returning another technician's order.
            cur.execute('''SELECT child.parent_id FROM services child JOIN services parent
                ON child.parent_id=parent.id WHERE parent.technician_id=%s AND child.technician_id<>%s AND child.active_slot=1''',(actor,actor))
            scheduled={row[0] for row in cur.fetchall()}
            for item in result:
                if item['id'] in scheduled: item['scheduledElsewhere']=True
        return result

def valid_local_time(at):
    local=at.replace(tzinfo=ZoneInfo('Australia/Adelaide'))
    return local.utcoffset()==local.replace(fold=1).utcoffset()


def locked_service(v):
    return v['management'] in ('held','cancelled')


@app.post('/api/services/<uuid:service_id>/manage')
def manage_service(service_id):
    data=payload()
    uid=str(service_id)
    op=data.get('operation')
    reason=data.get('reason','').strip()
    if op not in ('reschedule','hold','resume','cancel') or not reason or len(reason)>500 or data.get('confirmed')!='yes':
        abort(400)
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin' and op=='resume': abort(403)
        cur.execute(SERVICE_SELECT+' WHERE s.id=%s FOR UPDATE',(uid,))
        row=cur.fetchone()
        if not row: abort(404)
        if role!='admin' and row[3]!=actor: abort(403)
        v=with_media(cur,service_row(row))
        pest=pest_latest(cur,uid)
        if pest and pest[3]=='issued': abort(409)
        if data.get('revision')!=v['revision'] or v['stage'] not in ('booked','unsigned','inspected'): abort(409)
        if v['management']=='cancelled' or (v['management']=='held')!=(op=='resume'): abort(409)
        cur.execute('SELECT 1 FROM invoices WHERE service_id=%s UNION ALL SELECT 1 FROM final_reviews WHERE service_id=%s',(uid,uid))
        if cur.fetchone(): abort(409)
        before=after=row[5]
        state={'hold':'held','cancel':'cancelled','reschedule':'rescheduled','resume':''}[op]
        if op=='resume':
            cur.execute("SELECT 1 FROM service_actions WHERE service_id=%s AND operation='reschedule'",(uid,))
            if cur.fetchone(): state='rescheduled'
        if op=='reschedule':
            if v['stage']!='booked' or v.get('surveyPdf'): abort(409)
            stamp=data.get('day','')+' '+data.get('time','')
            try: after=datetime.strptime(stamp,'%Y-%m-%d %H:%M')
            except ValueError: abort(400)
            zone=ZoneInfo('Australia/Adelaide')
            local=after.replace(tzinfo=zone)
            if not valid_local_time(after):
                return {'error':'adelaide_clock_change'},400
            if (after.strftime('%Y-%m-%d %H:%M')!=stamp or after==before or local<=datetime.now(zone)): abort(400)
            if v['parentVisitId']:
                cur.execute('SELECT appointment FROM services WHERE id=%s',(v['parentVisitId'],))
                if cur.fetchone()[0]>=after: abort(409)
            cur.execute('UPDATE services SET appointment=%s WHERE id=%s',(after,uid))
        cur.execute("""INSERT INTO service_actions(service_id,operation,management,before_at,after_at,actor_id,reason,created_at)
                       VALUES(%s,%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(6))""",(uid,op,state,before,after,actor,reason))
        if op=='cancel':
            notifications.resolve_subject(cur,'service.assigned',uid)
            notifications.resolve_subject(cur,'inspection.signed',uid)
            if v['parentVisitId']:
                cur.execute('UPDATE services SET active_slot=NULL WHERE id=%s',(uid,))
                notifications.sync_service_followup(cur,v['parentVisitId'])
        en,cn={'hold':('Put on hold','锁定'),'resume':('Resumed','解冻'),'cancel':('Cancelled','取消'),
               'reschedule':('Rescheduled','改期')}[op]
        audit.record(cur,actor,'services','service_'+op,'service',uid,v['code'],en+' '+v['code'],cn+' '+v['code'],
                     before=dict(day=v['day'],time=v['time']),after=dict(day=after.strftime('%Y-%m-%d'),time=after.strftime('%H:%M')),reason=reason)
        conn.commit()
    return '',204


@app.post('/api/services')
@app.put('/api/services/<uuid:service_id>')
def save_service(service_id=None):
    data = {k:v.strip() for k,v in payload().items()}
    uid = str(service_id or uuid.uuid4())
    action = data.get('action','booking')
    with db() as conn, conn.cursor() as cur:
        conn.begin()
        actor,role = identity(cur)
        if role!='admin' and (not service_id or action=='booking'): abort(403)
        current = None
        child = None
        previous_service = None
        if service_id:
            cur.execute(SERVICE_SELECT+' WHERE s.id=%s FOR UPDATE',(uid,))
            row = cur.fetchone()
            if not row: abort(404)
            if role!='admin' and row[3]!=actor: abort(403)
            current = with_media(cur,service_row(row))
            if locked_service(current): abort(409)
            previous_service = service_audit_fields(cur,current)
            if data.get('revision') != current['revision']: abort(409)
            cur.execute('SELECT appointment FROM services WHERE active_slot=1 AND parent_id=%s FOR UPDATE',(uid,))
            child = cur.fetchone()
        if action == 'booking':
            if current and (current['stage']!='booked' or current.get('surveyPdf')): abort(409)
            if any(not data.get(k) for k in ('customer','staff','day','time','place','pest')): abort(400)
            try:
                at = datetime.strptime(data['day']+' '+data['time'],'%Y-%m-%d %H:%M')
            except ValueError:
                abort(400)
            if at.year < 1000 or at.strftime('%H:%M') != data['time']: abort(400)
            if not current and not valid_local_time(at):
                return {'error':'adelaide_clock_change'},400
            if current and at!=row[5]: abort(409)
            customer,staff = data['customer'],data['staff']
            if current and role!='admin' and staff!=actor: abort(403)
            cur.execute('SELECT id FROM customers WHERE id=%s',(customer,))
            if not cur.fetchone(): abort(400)
            cur.execute("""SELECT employee_no FROM users WHERE id=%s AND active=1
                           AND role IN ('admin','staff') AND password_hash IS NOT NULL FOR SHARE""",(staff,))
            tech = cur.fetchone()
            if not tech or not tech[0]: abort(400)
            parent = data.get('parentVisitId') or None
            kind = data.get('bookingType')
            if kind is not None and (kind not in ('new','followup','revisit') or bool(parent) != (kind != 'new')):
                abort(400)
            if current and (parent or '') != current['parentVisitId']: abort(409)
            if parent:
                cur.execute('SELECT customer_id,appointment,stage,technician_id FROM services WHERE id=%s FOR UPDATE',(parent,))
                prior = cur.fetchone()
                if prior and not current and role!='admin' and prior[3]!=actor: abort(403)
                if prior and kind and kind != prior[2]: abort(409)
                if not prior or prior[0]!=customer or prior[1]>=at or prior[2] not in ('followup','revisit'): abort(409)
                cur.execute('SELECT id FROM services WHERE active_slot=1 AND parent_id=%s AND id<>%s FOR UPDATE',(parent,uid))
                if cur.fetchone(): abort(409)
            fields = (customer,staff,at,data['place'],data['pest'],data.get('issue',''))
            if current:
                cur.execute("""UPDATE services SET customer_id=%s,technician_id=%s,appointment=%s,
                               location=%s,pest=%s,notes=%s WHERE id=%s""",(*fields,uid))
                if staff != current['staff']:
                    notifications.revoke_service_access(cur,current['staff'],uid)
                    cur.execute('UPDATE services SET assignment_version=assignment_version+1 WHERE id=%s',(uid,))
                    cur.execute('SELECT assignment_version FROM services WHERE id=%s',(uid,))
                    notifications.service_assigned(cur,uid,int(cur.fetchone()[0]))
                    notifications.sync_service_followup(cur,uid)
            else:
                day = at.strftime('%Y%m%d')
                seq = 'service-'+day
                cur.execute("""INSERT INTO sequences(name,last_number) VALUES(%s,1)
                               ON DUPLICATE KEY UPDATE last_number=last_number+1""",(seq,))
                cur.execute('SELECT last_number FROM sequences WHERE name=%s',(seq,))
                code = tech[0]+day+str(cur.fetchone()[0]).zfill(3)
                cur.execute("""INSERT INTO services(customer_id,technician_id,appointment,location,pest,notes,
                               id,code,parent_id,stage,assignment_version)
                               VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,'booked',1)""",
                            (*fields,uid,code,parent))
                notifications.service_assigned(cur,uid,1)
                if parent: notifications.sync_service_followup(cur,parent)
        else: abort(400)
        cur.execute(SERVICE_SELECT+' WHERE s.id=%s',(uid,))
        saved = with_media(cur,service_row(cur.fetchone()))
        new_service = service_audit_fields(cur,saved)
        if not current:
            action='follow_up_created' if saved['parentVisitId'] else 'created'
            parent_text=(f" for {new_service['parent_code']}" if saved['parentVisitId'] else '')
            parent_text_zh=(f"，关联前序订单 {new_service['parent_code']}" if saved['parentVisitId'] else '')
            audit.record(cur,actor,'services',action,'service',uid,saved['code'],
                         f"Created service {saved['code']}"+(' as follow-up'+parent_text if saved['parentVisitId'] else ''),
                         f"创建服务订单 {saved['code']}"+('（后续订单'+parent_text_zh+'）' if saved['parentVisitId'] else ''),
                         after=new_service)
        else:
            if previous_service['staff_id']!=new_service['staff_id']:
                audit.record(cur,actor,'services','reassigned','service',uid,saved['code'],
                             f"Reassigned service {saved['code']} from {previous_service['staff_name']} to {new_service['staff_name']}",
                             f"改派服务订单 {saved['code']}：{previous_service['staff_name']} → {new_service['staff_name']}",
                             before={k:previous_service[k] for k in ('staff_id','staff_name','staff_employee_no')},
                             after={k:new_service[k] for k in ('staff_id','staff_name','staff_employee_no')})
            if previous_service['day']!=new_service['day'] or previous_service['time']!=new_service['time']:
                audit.record(cur,actor,'services','rescheduled','service',uid,saved['code'],
                             f"Rescheduled service {saved['code']} from {previous_service['day']} {previous_service['time']} to {new_service['day']} {new_service['time']}",
                             f"修改服务订单 {saved['code']} 的预约时间：{previous_service['day']} {previous_service['time']} → {new_service['day']} {new_service['time']}",
                             before={'day':previous_service['day'],'time':previous_service['time']},
                             after={'day':new_service['day'],'time':new_service['time']})
            excluded={'staff_id','staff_name','staff_employee_no','day','time'}
            before_other={k:v for k,v in previous_service.items() if k not in excluded and new_service.get(k)!=v}
            after_other={k:new_service[k] for k in new_service if k not in excluded and previous_service.get(k)!=new_service[k]}
            if current['issue']!=saved['issue']:
                after_other['notes_changed']=True
            if before_other or after_other:
                audit.record(cur,actor,'services','updated','service',uid,saved['code'],
                             f"Updated service {saved['code']}",f"修改服务订单 {saved['code']}",
                             before=before_other,after=after_other)
        conn.commit()
        return saved,200 if current else 201

import json
import archive
import site_visit

@app.errorhandler(archive.ArchiveUnavailable)
def unavailable_archive(error):
    app.logger.warning('Service archive read failed (%s)', error)
    return {'error':'archive_unavailable'},503,{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}

from flask import Response

def with_media(cur, service):
    uid=service['id']
    site_visit.attach(cur,service)
    cur.execute("""SELECT i.snapshot,a.signer,a.consent,a.signed_at,d.id,m.version,d.token_hash IS NOT NULL,
        (SELECT MAX(g.created_at) FROM documents g WHERE g.service_id=m.service_id AND g.kind='pest' AND g.status='issued')
        FROM service_media m JOIN inspections i ON i.id=m.inspection_id
        LEFT JOIN approvals a ON a.inspection_id=i.id LEFT JOIN documents d ON d.id=m.document_id
        WHERE m.service_id=%s""",(uid,))
    row=cur.fetchone()
    if not row:
        if service.get('survey'):
            cur.execute("SELECT id FROM photos WHERE service_id=%s AND phase='before' ORDER BY object_key",(uid,))
            service.update(photoSet=uid,photoUrls={'before':[f'/api/services/{uid}/files/'+x[0] for x in cur.fetchall()],'after':[]})
        return service
    snapshot,name,consent,at,doc,version,has_qr,pest_at=row
    r=json.loads(snapshot)
    service['legacyCombined']='quoteNo' not in r
    if not doc: r['expired']=site_visit.expired(r)
    url=f'/api/services/{uid}/files/'
    if not doc:
        r['pricingNotice']=[remote_sign.pricing_notice(r,z) for z in (False,True)]
        r['terms']=[remote_sign.consent(r,z) for z in (False,True)]
    if doc:
        r['approval']=dict(name=name,consent=consent,at=at.isoformat()+'Z',image=url+'signature')
        service['pdfUrl']=url+doc
        if pest_at: service['pestIssuedAt']=pest_at.isoformat()+'Z'
        if has_qr: service['inspectionQr']=url+doc+'/qr'
    cur.execute("SELECT id,phase FROM photos WHERE service_id=%s AND phase IN ('before','after') ORDER BY object_key",(uid,))
    groups={'before':[],'after':[]}
    for photo,phase in cur.fetchall(): groups[phase].append(url+photo)
    service.update(inspectionReport=r,photoSet=uid,photoUrls=groups,quoteItems=r['items'],
        diagnosis=service.get('diagnosis',r['diagnosis']),work=service.get('work',r['work']),payment=r['payment'],quote=r['quote'],
        revision=hashlib.sha256((service['revision']+version).encode()).hexdigest())
    return service

@app.get('/api/services/<uuid:service_id>/files/<file_id>')
def service_file(service_id,file_id):
    uid=str(service_id)
    with db() as conn,conn.cursor() as cur:
        check_file_access(cur,uid)
        if file_id=='signature':
            cur.execute("""SELECT signature_object FROM approvals a JOIN service_media m
                ON m.inspection_id=a.inspection_id WHERE m.service_id=%s""",(uid,))
        else:
            cur.execute("""SELECT object_key FROM photos WHERE service_id=%s AND id=%s AND phase IN ('before','after')
                UNION ALL SELECT object_key FROM documents WHERE service_id=%s AND id=%s AND kind IN ('inspection','invoice','survey')""",
                (uid,file_id,uid,file_id))
        row=cur.fetchone()
        if not row: abort(404)
        key=row[0]
        filename=key.split('/')[-1]
        if key.endswith('.pdf'):
            cur.execute('SELECT d.kind,s.code FROM documents d JOIN services s ON s.id=d.service_id WHERE d.service_id=%s AND d.id=%s',(uid,file_id))
            filename=document_filename(*cur.fetchone())
    ext=key.rsplit('.',1)[1]
    mime='application/pdf' if ext=='pdf' else 'image/'+ext
    return Response(archive.get(key),mimetype=mime,headers={'Cache-Control':'private, no-store',
        'X-Content-Type-Options':'nosniff','Content-Disposition':'inline; filename="'+filename+'"'})

def check_file_access(cur,uid):
    actor,role=identity(cur)
    if role!='admin':
        cur.execute('SELECT technician_id FROM services WHERE id=%s',(uid,))
        row=cur.fetchone()
        if not row or row[0]!=actor: abort(403)

def report_snapshot(cur,service,data):
    try:
        r=json.loads(data['report'])
        if not isinstance(r,dict) or not isinstance(r['items'],list) or not r['items']: abort(400)
        if r.get('quoteMode') not in ('onsite','remote'): abort(400)
        if r['payment'] not in ('transfer','cash','card'): abort(400)
        r.update(diagnosis='',work='')
        fields=[*(r['company'][k] for k in ('name','phone','email'))]
        if not all(isinstance(x,str) and x.strip() for x in fields): abort(400)
        cents=0
        for item in r['items']:
            if not isinstance(item['description'],str) or not item['description'].strip(): abort(400)
            if not re.fullmatch(r'[1-9][0-9]{0,5}',str(item['qty'])) or not re.fullmatch(r'[0-9]{1,8}(\.[0-9]{1,2})?',str(item['unit'])): abort(400)
            if 'stockId' in item:
                x=billing.locked(cur,billing.text(item['stockId'],64))
                label=' · '.join(filter(None,[x['brand'],x['name']]))
                if x['archived'] or x['type']!='consumable' or item['description']!=label or billing.money(item['unit'])!=x['price']: abort(409)
            cents+=int(item['qty'])*billing.money(item['unit'])
        discount=billing.money(r.get('discount','0'))
        if discount>cents: abort(400)
        reason=billing.text(r.get('discountReason'),200) if discount else ''
        cents-=discount
    except (ValueError,KeyError,TypeError): abort(400)
    cur.execute('SELECT c.name,u.name FROM customers c JOIN users u ON u.id=%s WHERE c.id=%s',
                (service['staff'],service['customer']))
    customer,tech=cur.fetchone()
    report={k:service[k] for k in ('code','day','time','place','pest')}
    report.update({k:r[k] for k in ('diagnosis','work','payment','items','company','quoteMode')})
    report.update(site_visit.quote_meta(cur,service,r))
    report['company']=site_config.issuer(cur,service,report['company'])
    report.update(termsVersion=2,discount=f'{discount/100:.2f}',discountReason=reason,
                  customer=customer,technician=tech,created=datetime.utcnow().isoformat()+'Z',
                  revision=uuid.uuid4().hex,quote=f'{cents/100:.2f}')
    return report,cents

def check_write(cur,uid,data):
    actor,role=identity(cur)
    cur.execute(SERVICE_SELECT+' WHERE s.id=%s FOR UPDATE',(uid,))
    row=cur.fetchone()
    if not row: abort(404)
    service=with_media(cur,service_row(row))
    if role!='admin' and actor!=service['staff']: abort(403)
    if locked_service(service) or data.get('revision')!=service['revision']: abort(409)
    return service

def pest_latest(cur,uid,lock=False):
    cur.execute("""SELECT id,revision,object_key,status,checksum FROM documents
        WHERE service_id=%s AND kind='pest' ORDER BY revision DESC LIMIT 1"""+(" FOR UPDATE" if lock else ""),(uid,))
    return cur.fetchone()


@app.route('/api/services/<uuid:service_id>/pest-report',methods=['GET','POST'])
def pest_report(service_id):
    uid=str(service_id)
    request.max_content_length=40*1024*1024
    headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
    with db() as conn,conn.cursor() as cur:
        check_file_access(cur,uid)
        cur.execute(SERVICE_SELECT+' WHERE s.id=%s',(uid,))
        row=cur.fetchone()
        if not row: abort(404)
        v=with_media(cur,service_row(row))
        if not v.get('pdfUrl'): abort(409)
        prev=pest_latest(cur,uid)
        if v['stage'] not in ('inspected','closed','followup','revisit') and not (prev and prev[3]=='issued'):
            abort(409)
        cur.execute('SELECT name,phone,email FROM customers WHERE id=%s',(v['customer'],))
        name,phone,email=cur.fetchone()
        cur.execute('SELECT name FROM users WHERE id=%s',(v['staff'],))
        tech=cur.fetchone()[0]
        company=site_config.read(cur)['company']
        if request.method=='GET' and 'voided' in request.args:
            cur.execute("""SELECT d.object_key,d.checksum,h.edition FROM documents d
                JOIN pest_voids h ON h.document_id=d.id AND h.service_id=d.service_id
                WHERE d.service_id=%s AND d.id=%s AND d.kind='pest' AND d.status='void'""",
                (uid,request.args['voided']))
            old=cur.fetchone()
        elif request.method=='GET' and 'pdf' not in request.args:
            cur.execute("""SELECT document_id,edition,operator_name,reason,voided_at FROM pest_voids
                           WHERE service_id=%s ORDER BY edition DESC""",(uid,))
            history=[dict(id=d,edition=n,operator=o,reason=r,at=a.isoformat()+'Z')
                     for d,n,o,r,a in cur.fetchall()]
            cur.execute('''SELECT i.number,l.description FROM invoices i JOIN invoice_items l ON l.parent_id=i.id
                           WHERE i.service_id=%s AND i.status!='cancelled' ORDER BY i.issued_at DESC,l.line_no''',(uid,))
            lines=cur.fetchall()
    if request.method=='GET':
        issued=bool(prev and prev[3]=='issued')
        data=None
        if 'voided' in request.args:
            if not old: abort(404)
            raw=archive.get(old[0])
            if hashlib.sha256(raw).digest()!=old[1]: abort(503)
            headers['Content-Disposition']=f'attachment; filename="VOID-General-Pest-Report_{v["code"]}_v{old[2]}.pdf"'
            return Response(raw,mimetype='application/pdf',headers=headers)
        if prev and prev[3]!='void':
            raw=archive.get(prev[2])
            if hashlib.sha256(raw).digest()!=prev[4]: abort(503)
            if issued:
                if 'pdf' in request.args:
                    headers['Content-Disposition']='inline; filename="General-Pest-Report_'+v['code']+'.pdf"'
                    return Response(raw,mimetype='application/pdf',headers=headers)
            else: data=json.loads(raw)
        if 'pdf' in request.args: abort(404)
        return dict(revision=v['revision'],version=prev[0] if prev else '',issued=issued,history=history,
                    code=v['code'],day=v['day'],time=v['time'],result=v['result'],stage=v['stage'],
                    client=dict(name=name,phone=phone,email=email or '',address=v['place']),
                    tech=tech,company=company,report=data,
                    source=dict(invoice=lines[0][0] if lines else '',invoiceItems=[line[1] for line in lines],
                                pest=v['pest'],inspection=v['diagnosis'],proposal=v['work'],
                                survey={k:v.get('survey',{}).get(k,'') for k in ('findings','areas','activity','safety','conditions')},
                                items=[item['description'] for item in v['quoteItems']],
                                followUp=v['plan'],photos=v['photoUrls'])),200,headers
    form=request.get_json() if request.is_json else request.form
    if request.is_json and (not isinstance(form,dict) or form.get('action')!='draft'
                            or not isinstance(form.get('draft'),str)): abort(400)
    if form.get('action')=='void':
        reason=form.get('reason','').strip()
        if not reason or len(reason)>500 or form.get('confirmed')!='yes': abort(400)
        with db() as conn,conn.cursor() as cur:
            conn.begin()
            actor,_=identity(cur)
            check_write(cur,uid,form)
            current=pest_latest(cur,uid,lock=True)
            if not current or current[3]!='issued' or current[0]!=form.get('version'): abort(409)
            cur.execute("SELECT name FROM users WHERE id=%s",(actor,))
            operator=cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM pest_voids WHERE service_id=%s",(uid,))
            edition=cur.fetchone()[0]+1
            cur.execute("""UPDATE documents SET status='void', token_hash=NULL
                WHERE id=%s AND service_id=%s AND kind='pest' AND status='issued'""",(current[0],uid))
            if cur.rowcount!=1: abort(409)
            cur.execute("""INSERT INTO pest_voids(document_id,service_id,edition,voided_by,operator_name,reason,voided_at)
                VALUES(%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(6))""",(current[0],uid,edition,actor,operator,reason))
            ref=f"GP-{v['code']} v{edition}"
            audit.record(cur,actor,'services','pest_void','service',uid,v['code'],
                         'Voided final report '+ref,'作废最终报告 '+ref)
            conn.commit()
        return dict(voided=True),200,headers
    upload=form.get('action')=='upload'
    issue=upload or form.get('action')=='issue'
    if form.get('action') not in ('draft','issue','upload'): abort(400)
    if form.get('revision')!=v['revision'] or form.get('version')!=(prev[0] if prev else '') or (prev and prev[3]=='issued'): abort(409)
    doc=uuid.uuid4().hex
    base=archive.prefix(v)+'/general-pest/'+doc
    if issue:
        if v['stage'] not in ('inspected','closed','followup','revisit'): abort(409)
        if upload:
            files=request.files.getlist('pdf')
            if len(files)!=1 or not (files[0].filename or '').lower().endswith('.pdf'): return {'pdfError':'file'},400
            raw=files[0].read()
            if not raw: return {'pdfError':'empty'},400
            if len(raw)>20*1024*1024: abort(413)
        else:
            if not prev or prev[3]!='draft': abort(409)
            draft=json.loads(archive.get(prev[2]))
            if not draft.get('jobTypes') or not str(draft.get('findings') or '').strip(): abort(400)
            if draft.get('custOn') and not draft.get('custSig'): abort(400)
            if 'pdf' not in request.files: return {'pdfError':'empty'},400
            raw=request.files['pdf'].read()
            if not raw: return {'pdfError':'empty'},400
            # jsPDF's default page-fit instruction is unnecessary. Preserve xref offsets.
            raw=raw.replace(b'/OpenAction [3 0 R /FitH null]',b' '*len(b'/OpenAction [3 0 R /FitH null]'))
        if not raw.startswith(b'%PDF-') or not raw.rstrip().endswith(b'%%EOF'):
            return {'pdfError':'invalid'},400
        problem=expenses.pdf_problem(raw,final_upload=upload)
        if problem: return {'pdfError':problem},400
        key=archive.put(base+'.pdf',raw,'application/pdf')
    else:
        # Old installed clients send a file. New ones send text to avoid empty WebKit Blob parts.
        raw=(form['draft'].encode('utf-8') if request.is_json else
             request.files['draft'].read() if 'draft' in request.files else b'')
        if not raw: return {'reportError':'empty_draft'},400
        try:
            report=json.loads(raw.decode('utf-8'))
            if not isinstance(report,dict) or report.get('id')!=uid: abort(400)
            if not all(isinstance(report.get(k),list) for k in ('products','photos','jobTypes','pests')): abort(400)
            if not isinstance(report.get('client'),dict) or not isinstance(report.get('images',{}),dict): abort(400)
            if not isinstance(report.get('findings'),str): abort(400)
            if report.get('custOn') and report.get('custSig') and not str(report.get('custName') or '').strip(): abort(400)
            for image in [report.get('techSig'),report.get('custSig'),*report.get('images',{}).values()]:
                if image is not None and (not isinstance(image,str) or not image.startswith(('data:image/jpeg;base64,','data:image/png;base64,'))): abort(400)
            if prev and hashlib.sha256(raw).digest()==prev[4]:
                return dict(version=prev[0],issued=False),200,headers
        except (ValueError,RecursionError): abort(400)
        key=archive.put(base+'.json',raw,'application/json')
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,_=identity(cur)
        check_write(cur,uid,form)
        if pest_latest(cur,uid,lock=True)!=prev: abort(409)
        cur.execute("""INSERT INTO documents(id,service_id,kind,revision,object_key,checksum,status)
            VALUES(%s,%s,'pest',%s,%s,%s,%s)""",
            (doc,uid,prev[1]+1 if prev else 1,key,hashlib.sha256(raw).digest(),'issued' if issue else 'draft'))
        audit.record(cur,actor,'services','pest_issued' if issue else 'pest_draft','service',uid,v['code'],
                     ('Uploaded final PDF ' if upload else 'Issued general pest report ' if issue else 'Saved general pest draft ')+v['code'],
                     ('上传最终报告 PDF ' if upload else '出具除虫报告 ' if issue else '保存除虫报告草稿 ')+v['code'])
        conn.commit()
    return dict(version=doc,issued=issue),200,headers


@app.route('/api/services/<uuid:service_id>/quote-voids',methods=['GET','POST'])
def quote_voids(service_id):
    uid=str(service_id)
    headers={'Cache-Control':'private, no-store'}
    if request.method=='GET':
        with db() as conn,conn.cursor() as cur:
            check_file_access(cur,uid)
            cur.execute("""SELECT i.revision,i.quote_cents,q.reason,q.operator_name,q.voided_at,
                            q.document_id,a.signed_at IS NOT NULL
                            FROM quote_voids q JOIN inspections i ON i.id=q.inspection_id
                            LEFT JOIN approvals a ON a.inspection_id=q.inspection_id
                            WHERE q.service_id=%s ORDER BY q.voided_at DESC""",(uid,))
            return {'history':[dict(version=n,cents=amount,reason=reason,operator=operator,
                        at=at.isoformat()+'Z',pdf=f'/api/services/{uid}/files/{doc}',signed=bool(signed))
                        for n,amount,reason,operator,at,doc,signed in cur.fetchall()]},200,headers
    data=payload()
    reason=data.get('reason','').strip()
    if not reason or len(reason)>500 or data.get('confirmed')!='yes': abort(400)

    def current(cur):
        v=check_write(cur,uid,data)
        pest=pest_latest(cur,uid)
        if pest and pest[3]=='issued': abort(409)
        if v['stage'] not in ('unsigned','inspected') or not v.get('inspectionReport'): abort(409)
        cur.execute('SELECT 1 FROM final_reviews WHERE service_id=%s UNION ALL SELECT 1 FROM invoices WHERE active_service=%s',(uid,uid))
        if cur.fetchone(): abort(409)
        return v

    with db() as conn,conn.cursor() as cur:
        v=current(cur)
        report=v['inspectionReport']
        unsigned=not v.get('pdfUrl')
        if unsigned:
            cur.execute("SELECT object_key FROM photos WHERE service_id=%s AND phase='before' ORDER BY object_key",(uid,))
            keys=[x[0] for x in cur.fetchall()]
    if unsigned:
        if report.get('quoteNo'): keys=[]
        key,checksum=remote_sign.build(report,keys,None,None,None)
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,_=identity(cur)
        v=current(cur)
        cur.execute('SELECT name FROM users WHERE id=%s',(actor,))
        operator=cur.fetchone()[0]
        rid=report['revision']
        if unsigned:
            doc=uuid.uuid4().hex
            cur.execute("""INSERT INTO documents(id,service_id,kind,revision,object_key,checksum,status)
                           SELECT %s,service_id,'inspection',revision,%s,%s,'void' FROM inspections WHERE id=%s""",
                        (doc,key,checksum,rid))
        else:
            doc=v['pdfUrl'].split('/')[-1]
            cur.execute("UPDATE documents SET status='void' WHERE id=%s AND service_id=%s AND status='signed'",(doc,uid))
            if not cur.rowcount: abort(409)
        cur.execute("""INSERT INTO quote_voids(inspection_id,service_id,document_id,voided_by,operator_name,reason,voided_at)
                       VALUES(%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(6))""",(rid,uid,doc,actor,operator,reason))
        cur.execute('DELETE FROM service_media WHERE service_id=%s AND inspection_id=%s',(uid,rid))
        if not cur.rowcount: abort(409)
        if v.get('legacyCombined'):
            cur.execute("UPDATE photos SET phase='old-before' WHERE service_id=%s AND phase='before'",(uid,))
        cur.execute("UPDATE site_visits SET started_at=NULL,started_by=NULL WHERE service_id=%s",(uid,))
        cur.execute("UPDATE services SET stage='booked' WHERE id=%s",(uid,))
        notifications.resolve_subject(cur,'inspection.signed',uid)
        audit.record(cur,actor,'services','quote_voided','service',uid,v['code'],
                     'Voided Service Quote '+v['code'],'作废服务报价单 '+v['code'],
                     before={'stage':v['stage']},after={'stage':'booked'},reason=reason)
        conn.commit()
    return '',204,headers


@app.post('/api/services/<uuid:service_id>/archive/<action>')
def save_archive(service_id,action):
    uid=str(service_id)
    request.max_content_length=64*1024*1024
    with db() as conn,conn.cursor() as cur:
        identity(cur)
        data=request.form
        service=check_write(cur,uid,data)
        if action in ('survey','survey-draft','survey-void','start'): abort(410)
        if action=='inspection':
            if service['stage']!='booked': abort(409)
            report,cents=report_snapshot(cur,service,data)
            stage='unsigned'
        elif action=='approve':
            if service['stage']!='unsigned' or not service.get('inspectionReport'): abort(409)
            if site_visit.expired(service['inspectionReport']): abort(410)
            name=data.get('name','').strip()
            if data.get('pricingAccepted')!='yes': abort(400)
            consent=remote_sign.signed_terms(service['inspectionReport'],data.get('lang')=='zh')
            if not name or len(name)>160 or not consent: abort(400)
            stage='inspected'
        elif action=='summary':
            stage=data.get('stage')
            if not service.get('pdfUrl'): abort(409)
            previous=service.get('survey',{})
            review={k:billing.text(data.get(k,previous.get(k,'')),2000,k=='activity')
                    for k in ('diagnosis','areas','activity')}
            if review['activity'] not in ('','None observed','Low','Moderate','High','Severe'): abort(400)
            cur.execute('SELECT id FROM services WHERE active_slot=1 AND parent_id=%s',(uid,))
            if cur.fetchone(): abort(409)
            if stage not in ('closed','followup','revisit') or not data.get('result','').strip(): abort(400)
        else: abort(404)
    # Do not hold MySQL locks or a connection during object uploads.
    if action=='approve':
        if service['inspectionReport'].get('quoteNo'):
            doc=uuid.uuid4().hex
            signature,pdf,checksum,token_hash=remote_sign.build(service['inspectionReport'],[],name,consent,datetime.utcnow())
        else:
            doc,signature,pdf,checksum,token_hash=archive.signed(service,request.files,data.get('qrBox'))
    else:
        phase='before' if action=='inspection' else 'after'
        if action=='inspection' and request.files.getlist('photos'): abort(400)
        photos=archive.photos(service,phase,request.files.getlist('photos'))
        replace_before=action=='summary' and data.get('replaceBefore')=='yes' and not service.get('surveyPdf') and not service.get('legacyCombined')
        if replace_before:
            photos.extend(archive.photos(service,'before',request.files.getlist('beforePhotos')))
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        service=check_write(cur,uid,data)
        before_inspection=(inspection_audit_fields(service.get('inspectionReport'),service['stage'],
                             len(service.get('photoUrls',{}).get('before',[]))) if action=='inspection' else None)
        before_after_count=len(service.get('photoUrls',{}).get('after',[]))
        version=uuid.uuid4().hex
        if action=='inspection':
            cur.execute('SELECT COALESCE(MAX(revision),0)+1 FROM inspections WHERE service_id=%s',(uid,))
            number=cur.fetchone()[0]
            report['quoteNo']=site_visit.number(cur,'Q')
            cur.execute("""INSERT INTO inspections(id,service_id,revision,findings,proposal,quote_cents,payment_method,snapshot)
                           VALUES(%s,%s,%s,%s,%s,%s,%s,%s)""",(report['revision'],uid,number,report['diagnosis'],
                           report['work'],cents,report['payment'],json.dumps(report)))
            billing.save_items(cur,"inspection",report["revision"],report["items"])
            cur.execute("""INSERT INTO service_media(service_id,inspection_id,version) VALUES(%s,%s,%s)
                ON DUPLICATE KEY UPDATE inspection_id=VALUES(inspection_id),version=VALUES(version)""",(uid,report['revision'],version))
        elif action=='approve':
            if site_visit.expired(service['inspectionReport']): abort(410)
            cur.execute("""INSERT INTO approvals(inspection_id,signer,consent,signature_object,signed_at)
                VALUES(%s,%s,%s,%s,UTC_TIMESTAMP())""",(service['inspectionReport']['revision'],name,consent,signature))
            cur.execute("""INSERT INTO documents(id,service_id,kind,revision,object_key,checksum,status)
                VALUES(%s,%s,'inspection',1,%s,%s,'signed')""",(doc,uid,pdf,checksum))
            cur.execute('UPDATE documents SET token_hash=%s WHERE id=%s',(token_hash,doc))
            cur.execute('UPDATE service_media SET document_id=%s,version=%s WHERE service_id=%s',(doc,version,uid))
        else:
            cur.execute('SELECT id FROM services WHERE active_slot=1 AND parent_id=%s FOR UPDATE',(uid,))
            if cur.fetchone(): abort(409)
            if not service.get('pdfUrl'): abort(409)
            site_visit.save_review(cur,uid,review)
            if replace_before:
                cur.execute("UPDATE photos SET phase='old-before' WHERE service_id=%s AND phase='before'",(uid,))
            cur.execute("""INSERT INTO final_reviews(service_id,result,outcome,next_steps)
                VALUES(%s,%s,%s,%s) ON DUPLICATE KEY UPDATE result=VALUES(result),
                outcome=VALUES(outcome),next_steps=VALUES(next_steps)""",(uid,data['result'],stage,data.get('plan','')))
            cur.execute('UPDATE service_media SET version=%s WHERE service_id=%s',(version,uid))
        if action=='summary':
            cur.execute("UPDATE photos SET phase=CONCAT('old-',phase) WHERE service_id=%s AND phase=%s",(uid,phase))
            cur.executemany('INSERT INTO photos(id,service_id,phase,object_key) VALUES(%s,%s,%s,%s)',photos)
        cur.execute('UPDATE services SET stage=%s WHERE id=%s',(stage,uid))
        if action=='inspection':
            previous_photos=len(service.get('photoUrls',{}).get('before',[]))
            audit.record(cur,actor,'services','inspection_saved','service',uid,service['code'],
                         f"Saved Service Quote for {service['code']}",
                         f"保存服务报价单 {service['code']}",
                         before=before_inspection,
                         after=inspection_audit_fields(report,stage,len(photos),previous_photos>0))
        elif action=='approve':
            cur.execute('SELECT signed_at FROM approvals WHERE inspection_id=%s',
                        (service['inspectionReport']['revision'],))
            signed_at=cur.fetchone()[0]
            audit.record(cur,actor,'services','inspection_signed','service',uid,service['code'],
                         f"Recorded customer signature on Service Quote {service['code']} (signer: {name})",
                         f"客户电子签署服务报价单 {service['code']}（签署人：{name}）",
                         before={'stage':'unsigned'},
                         after={'stage':'inspected','signer_name':name,'signer_role':'customer','signed_at':signed_at})
        else:
            after_review={'stage':stage,'result':data['result'],'next_steps':data.get('plan',''),
                          'after_photos':len(photos)}
            if before_after_count>0:
                after_review['after_photos_updated']=True
            audit.record(cur,actor,'services','review_saved','service',uid,service['code'],
                         f"Saved final review for {service['code']}",f"保存最终验收 {service['code']}",
                         before={'stage':service['stage'],'result':service.get('result',''),
                                 'next_steps':service.get('plan',''),'after_photos':before_after_count},
                         after=after_review)
        if action=='approve':
            notifications.inspection_signed(cur,uid,service['inspectionReport']['revision'])
        elif action=='summary':
            notifications.sync_service_followup(cur,uid)
        cur.execute(SERVICE_SELECT+' WHERE s.id=%s',(uid,))
        saved=with_media(cur,service_row(cur.fetchone()))
        conn.commit()
        return saved

import billing
import notifications

@app.get('/api/ledger')
def ledger():
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        events=[]
        if role=='admin':
            cur.execute(billing.PRODUCTS+' ORDER BY name,id')
            products=[billing.product(row) for row in cur.fetchall()]
            cur.execute('SELECT snapshot FROM stock_movements ORDER BY created_at DESC')
            events=[json.loads(row[0]) for row in cur.fetchall()]
            events.sort(key=lambda m:m['at'],reverse=True)
        else:
            cur.execute("""SELECT id,name,brand,category,unit,quantity,sale_price FROM products
                WHERE archived=0 AND category='consumable' ORDER BY name,id""")
            products=[dict(zip(('id','name','brand','type','unit','qty','price'),row)) for row in cur.fetchall()]
        today=datetime.now(ZoneInfo('Australia/Adelaide')).strftime('%Y%m%d')
        cur.execute('SELECT last_number FROM sequences WHERE name=%s',('invoice-'+today,))
        next_number='INV-'+today+'-'+str((cur.fetchone() or (0,))[0]+1).zfill(4)
        scope,args=('',()) if role=='admin' else (' WHERE s.technician_id=%s',(actor,))
        cur.execute('''SELECT i.status,i.snapshot,i.paid_cents,i.paid_at,i.voided_at,v.restock
            FROM invoices i JOIN services s ON s.id=i.service_id
            LEFT JOIN invoice_voids v ON v.invoice_id=i.id'''+scope+' ORDER BY i.number DESC',args)
        invoice_rows=cur.fetchall()
        refunds={}
        if role=='admin':
            cur.execute("SELECT invoice_id,SUM(amount_cents) FROM payments WHERE kind='refund' GROUP BY invoice_id")
            refunds=dict(cur.fetchall())
        bills=[]
        for state,snapshot,paid,paid_at,voided_at,restock in invoice_rows:
            bill=json.loads(snapshot)
            bill.update(paymentState=state,paidCents=paid,received=f'{paid/100:.2f}')
            if role=='admin': bill['refundedCents']=int(refunds.get(bill['invoiceId'],0))
            if restock is not None: bill['restocked']=bool(restock)
            if paid_at: bill['paidAt']=paid_at.isoformat()+'Z'
            if voided_at: bill['voidedAt']=voided_at.isoformat()+'Z'
            bills.append(bill)
        conn.commit()
        return dict(inventory=products,movements=events,bills=bills,nextInvoice=next_number)

@app.post('/api/products')
def write_product():
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result=billing.change_product(cur,actor,payload())
        conn.commit()
        return result

@app.post('/api/invoices/status')
def invoice_status():
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        billing.change_status(cur,actor,role,payload())
        conn.commit()
        return '',204

def invoice_source(cur,uid,data):
    service=check_write(cur,uid,data)
    if not service.get('pdfUrl') or service['stage'] not in ('inspected','closed','followup','revisit'): abort(409)
    cur.execute('SELECT id FROM invoices WHERE active_service=%s',(uid,))
    if cur.fetchone(): abort(409)
    return service

@app.post('/api/services/<uuid:service_id>/invoice')
def create_invoice(service_id):
    uid=str(service_id)
    request.max_content_length=24*1024*1024
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        data=request.form
        service=invoice_source(cur,uid,data)
        try:
            invoice=json.loads(data.get('invoice',''))
        except ValueError: abort(400)
        site_config.apply_invoice(cur,service,invoice,data.get('settingsRevision'))
        bill=billing.invoice_data(service,invoice)
        if role!='admin' and (bill['paidCents'] or bill['paymentState']=='paid'): abort(403)
        list(billing.deductions(cur,bill,service['inspectionReport']))
    tile,token_hash=archive.make_qr()
    pdf,_,mime=archive.image(request.files.get('page'),'page',tile,data.get('qrBox'))
    doc=uuid.uuid4().hex
    key=f"{archive.prefix(service)}/invoices/{bill['invoiceNo']}/{doc}.pdf"
    archive.put(key,pdf,mime)
    archive.save_qr(key,tile)
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin' and (bill['paidCents'] or bill['paymentState']=='paid'): abort(403)
        service=invoice_source(cur,uid,data)
        site_config.apply_invoice(cur,service,invoice,data.get('settingsRevision'),True)
        billing.issue(cur,bill,actor,service['inspectionReport'],doc,key,hashlib.sha256(pdf).digest())
        cur.execute('UPDATE documents SET token_hash=%s WHERE id=%s',(token_hash,doc))
        conn.commit()
        return bill,201


@app.get('/api/services/<uuid:service_id>/files/<file_id>/qr')
def document_qr(service_id,file_id):
    with db() as conn,conn.cursor() as cur:
        check_file_access(cur,str(service_id))
        cur.execute("""SELECT object_key FROM documents WHERE service_id=%s AND id=%s
          AND token_hash IS NOT NULL AND status IN ('signed','issued')""",(str(service_id),file_id))
        row=cur.fetchone()
        if not row: abort(404)
    return Response(archive.get(row[0]+'.qr.png'),mimetype='image/png',
                    headers={'Cache-Control':'private, no-store'})

def active_document(cur, file_id, service_id):
    cur.execute("""SELECT object_key,checksum,kind,token_hash,(SELECT code FROM services WHERE id=documents.service_id) FROM documents
        WHERE id=%s AND service_id=%s AND token_hash IS NOT NULL AND
        ((kind='inspection' AND status='signed') OR (kind IN ('invoice','pest','survey') AND status='issued'))""",
        (file_id,service_id))
    row=cur.fetchone()
    if not row: abort(404)
    return row


def pdf_signer(secret):
    from itsdangerous import URLSafeTimedSerializer
    return URLSafeTimedSerializer(secret,salt='xt-field-document-v1',signer_kwargs={'digest_method':hashlib.sha256})


def document_filename(kind,code):
    prefix={'survey':'Pest-Inspection-Report','pest':'General-Pest-Report','inspection':'Service-Quote','invoice':'Invoice'}[kind]
    return prefix+'_'+re.sub('[^A-Za-z0-9_-]','_',code)+'.pdf'


def verified_pdf(row):
    pdf=archive.get(row[0])
    if not secrets.compare_digest(hashlib.sha256(pdf).digest(),row[1]): abort(503)
    return pdf


@app.post('/api/services/<uuid:service_id>/files/<file_id>/deliver')
def deliver_document(service_id,file_id):
    data=request.get_json()
    if not isinstance(data,dict): abort(400)
    uid,doc=str(service_id),file_id
    if not re.fullmatch('(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})',doc): abort(404)
    with db() as conn,conn.cursor() as cur:
        check_file_access(cur,uid)
        # Provision a private signing key on demand, including reports archived before sharing.
        if data.get('action') in ('share','email'):
            cur.execute("""UPDATE documents SET token_hash=%s WHERE service_id=%s AND id=%s
                AND kind='pest' AND status='issued' AND token_hash IS NULL""",(secrets.token_bytes(32),uid,doc))
            if cur.rowcount: conn.commit()
        row=active_document(cur,doc,uid)
        if data.get('action')=='share':
            token=pdf_signer(row[3]).dumps([uid,doc])
            return {'path':f'/api/pdf/view/{uid}/{doc}/{token}'},200,{'Cache-Control':'no-store'}
        if data.get('action')!='email': abort(400)
        address=data.get('recipient')
        if not isinstance(address,str) or len(address)>254 or not re.fullmatch(r'[-A-Za-z0-9_+]+(?:[.][-A-Za-z0-9_+]+)*@(?:[A-Za-z0-9-]+[.])+[A-Za-z]{2,}',address):
            return {'error':'invalid_email'},400
        site=site_config.read(cur)
    from email.message import EmailMessage
    from email.headerregistry import Address
    config=mailer.configuration(site)
    prefs=mailer.preferences(site)
    title={'survey':'Pest inspection report','invoice':'Invoice','pest':'General pest report','inspection':'Signed Service Quote'}[row[2]]
    msg=EmailMessage()
    msg['From']=Address(prefs['name'],addr_spec=config['sender'])
    if prefs['reply']: msg['Reply-To']=Address(addr_spec=prefs['reply'])
    msg['To']=address
    msg['Subject']='X Termite | '+title
    msg.set_content('Hello,\n\nYour '+title.lower()+' is attached as a PDF.\n\n'+site['company']['name'])
    msg.add_attachment(verified_pdf(row),maintype='application',subtype='pdf',filename=document_filename(row[2],row[4]))
    mailer._deliver(config,msg)
    return '',204


@app.get('/api/pdf/view/<uuid:service_id>/<file_id>/<token>')
def view_document(service_id,file_id,token):
    from itsdangerous import BadData
    uid,doc=str(service_id),file_id
    if not re.fullmatch('(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})',doc): abort(404)
    with db() as conn,conn.cursor() as cur:
        row=active_document(cur,doc,uid)
    try:
        if pdf_signer(row[3]).loads(token,max_age=604800)!=[uid,doc]: abort(404)
    except BadData:
        abort(404)
    return Response(verified_pdf(row),mimetype='application/pdf',headers={
        'Content-Disposition':f'inline; filename="{document_filename(row[2],row[4])}"',
        'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive',
        'X-Frame-Options':'DENY'})


@app.get('/api/pdf/<token>')
def shared_pdf(token):
    if not re.fullmatch('[a-zA-Z0-9_-]{32}',token): abort(404)
    with db() as conn,conn.cursor() as cur:
        cur.execute("""SELECT object_key,checksum,kind,(SELECT code FROM services WHERE id=documents.service_id) FROM documents WHERE token_hash=%s AND
            ((kind='inspection' AND status='signed') OR (kind='invoice' AND status='issued'))""",(digest(token),))
        row=cur.fetchone()
        if not row: abort(404)
    key,checksum,kind,uid=row
    pdf=archive.get(key)
    if not secrets.compare_digest(hashlib.sha256(pdf).digest(),checksum): abort(503)
    mode='attachment' if request.args.get('download')=='1' else 'inline'
    return Response(pdf,mimetype='application/pdf',headers={
        'Content-Disposition':f'{mode}; filename="{document_filename(kind,uid)}"',
        'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive',
        'X-Frame-Options':'DENY'})

import site_config

@app.get('/api/site')
def public_site():
    with db() as conn,conn.cursor() as cur:
        cfg=site_config.read(cur)
        return dict(company=cfg['company'],modules=cfg['modules']),{'Cache-Control':'no-store'}

def contact_keys(cur):
    cur.execute("SELECT config FROM settings WHERE name='contactCaptcha'")
    row=cur.fetchone()
    if not row: abort(503)
    return json.loads(row[0])


def require_enquiries(site):
    modules=site['modules']
    if not modules['enquiries'] or not (modules.get('contact') or modules.get('availability')):
        abort(403)

@app.get('/api/contact')
def contact_key():
    with db() as conn,conn.cursor() as cur:
        require_enquiries(site_config.read(cur))
        return {'key':contact_keys(cur)['key']},{'Cache-Control':'no-store'}


def verify_contact(keys, token):
    import requests
    from urllib.parse import urlsplit
    try:
        secret=mailer._cipher().decrypt(keys['secret'].encode()).decode()
        response=requests.post('https://www.google.com/recaptcha/api/siteverify',
            data={'secret':secret,'response':token},timeout=6,allow_redirects=False)
        response.raise_for_status()
        result=response.json()
    except (requests.RequestException, ValueError, mailer.InvalidToken):
        abort(503)
    if result.get('success') is not True or result.get('hostname')!=urlsplit(mailer._origin()).hostname:
        abort(403)


@app.post('/api/contact')
def contact_send():
    import re
    data={k:v.strip() for k,v in payload().items()}
    if not 1<=len(data.get('title',''))<=60 or not data['title'].isprintable(): abort(400)
    phone=data.get('phone','')
    if not re.fullmatch(r'\+?[0-9 ()-]{8,32}',phone) or not 8<=len(re.sub(r'\D','',phone))<=15: abort(400)
    if data.get('email') and (len(data['email'])>200 or not re.fullmatch(r'[-A-Za-z0-9_+]+(?:[.][-A-Za-z0-9_+]+)*@(?:[A-Za-z0-9-]+[.])+[A-Za-z]{2,}',data['email'])): abort(400)
    if len(data.get('address',''))>240 or len(data.get('message',''))>2000: abort(400)
    if not 1<=len(data.get('token',''))<=8192: abort(403)
    with db() as conn,conn.cursor() as cur:
        site=site_config.read(cur)
        require_enquiries(site)
        keys=contact_keys(cur)
        # Bound Google requests independently of visitor-controlled headers.
        cur.execute("""UPDATE settings SET config=JSON_SET(config,'$.count',
            IF(config->>'$.day'=UTC_DATE(),CAST(COALESCE(config->>'$.count',0) AS UNSIGNED)+1,1),'$.day',CAST(UTC_DATE() AS CHAR))
            WHERE name='contactCaptcha' AND (COALESCE(config->>'$.day','')<>CAST(UTC_DATE() AS CHAR)
            OR CAST(config->>'$.count' AS UNSIGNED)<200)""")
        if not cur.rowcount: abort(429)
    verify_contact(keys,data['token'])
    eid=str(uuid.uuid4())
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        require_enquiries(site_config.read(cur,lock=True))
        cur.execute('''INSERT INTO enquiries(id,title,phone,email,address,message,created_at)
                       VALUES(%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP())''',
                    (eid, data['title'], phone, data.get('email',''), data.get('address',''), data.get('message','')))
        for admin in notifications._active_admins(cur):
            notifications._insert(cur,admin,'contact.new','contact.new:'+eid,eid,json.dumps({'enquiryId':eid}))
        audit.record(cur,None,'enquiries','received','enquiry',eid,data['title'],
                     'New website enquiry received','收到新的官网客户留言',
                     after={'title':data['title'],'phone_provided':bool(phone),
                            'email_provided':bool(data.get('email')),'address_provided':bool(data.get('address')),
                            'message_length':len(data.get('message','')),'delivery':'pending','source':'website'})
        conn.commit()
    try:
        mailer.contact_message(site,data)
        delivery='accepted'
    except (mailer.MailNotConfigured,mailer.MailDeliveryError,ValueError):
        delivery='failed'
    with db() as conn,conn.cursor() as cur:
        cur.execute('UPDATE enquiries SET delivery=%s WHERE id=%s',(delivery,eid))
    return {'accepted':True},{'Cache-Control':'no-store'}


@app.get('/api/enquiries')
def enquiries():
    with db() as conn,conn.cursor() as cur:
        if identity(cur)[1]!='admin': abort(403)
        cur.execute('''SELECT id,title,phone,email,address,message,created_at,handled_at,customer_id,delivery
                       FROM enquiries ORDER BY created_at DESC,id DESC''')
        items=[dict(id=i,title=t,phone=p,email=e,address=a,message=m,created=d.isoformat()+'Z',
                    handled=bool(h),customer=c,delivery=s) for i,t,p,e,a,m,d,h,c,s in cur.fetchall()]
    return {'items':items},{'Cache-Control':'private, no-store'}


@app.put('/api/enquiries/<uuid:eid>')
def handle_enquiry(eid):
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        state=payload().get('handled')
        if state not in ('yes','no'): abort(400)
        cur.execute('SELECT handled_at,title FROM enquiries WHERE id=%s FOR UPDATE',(str(eid),))
        row=cur.fetchone()
        if not row: abort(404)
        if bool(row[0])!=(state=='yes'):
            if state=='yes':
                cur.execute('UPDATE enquiries SET handled_at=UTC_TIMESTAMP(),handled_by=%s WHERE id=%s',(actor,str(eid)))
                notifications.resolve_subject(cur,'contact.new',str(eid))
            else:
                cur.execute('UPDATE enquiries SET handled_at=NULL,handled_by=NULL WHERE id=%s',(str(eid),))
                cur.execute("UPDATE notifications SET resolved_at=NULL WHERE kind='contact.new' AND subject_id=%s",(str(eid),))
            if state=='yes':
                audit.record(cur,actor,'enquiries','handled','enquiry',str(eid),row[1],
                             'Marked enquiry as handled','将客户留言标记为已处理',
                             before={'handled':False},after={'handled':True})
            else:
                audit.record(cur,actor,'enquiries','reopened','enquiry',str(eid),row[1],
                             'Reopened enquiry','将客户留言重新打开',
                             before={'handled':True},after={'handled':False})
        conn.commit()
    return {'ok':True}

@app.post('/api/enquiries/<uuid:eid>/link')
def link_enquiry(eid):
    with db() as conn, conn.cursor() as cur:
        if not customer_write_lock(cur):
            return {'error':'customer_write_busy'},503,CUSTOMER_NO_STORE
        try:
            conn.begin()
            actor,role=identity(cur)
            if role!='admin': abort(403)
            data=payload()
            if data.get('confirm')!='yes': abort(400)
            try:
                customer_id=str(uuid.UUID(data.get('customerId','')))
            except (ValueError,AttributeError):
                abort(400)
            cur.execute('SELECT customer_id,phone,email,title FROM enquiries WHERE id=%s FOR UPDATE',(str(eid),))
            row=cur.fetchone()
            if not row: abort(404)
            if row[0]:
                conn.rollback()
                return {'error':'enquiry_already_linked','customerId':row[0]},409,CUSTOMER_NO_STORE
            matches=customer_identity.find_matches(
                cur,customer_identity.normalize_phone(row[1]),customer_identity.normalize_email(row[2]),lock=True)
            target_match=next((match for match in matches if match['id']==customer_id),None)
            if not target_match:
                conn.rollback()
                return {'error':'enquiry_match_changed','matches':matches},409,CUSTOMER_NO_STORE
            cur.execute('UPDATE enquiries SET customer_id=%s WHERE id=%s AND customer_id IS NULL',
                        (customer_id,str(eid)))
            if cur.rowcount!=1:
                conn.rollback()
                return {'error':'enquiry_already_linked'},409,CUSTOMER_NO_STORE
            # Only the enquiry link changes. Customer fields and handled_at/handled_by stay untouched.
            audit.record(cur,actor,'enquiries','customer_linked','enquiry',str(eid),row[3],
                         f"Linked enquiry to existing customer {target_match['name']}",
                         f"将客户留言关联至已有客户 {target_match['name']}",
                         before={'customer_id':None},
                         after={'customer_id':customer_id,'customer_name':target_match['name']})
            conn.commit()
            return {'ok':True,'customerId':customer_id},200,CUSTOMER_NO_STORE
        except Exception:
            conn.rollback()
            raise
        finally:
            release_customer_write_lock(cur)


@app.post('/api/settings/email/test')
def email_test():
    with db() as conn,conn.cursor() as cur:
        if identity(cur)[1]!='admin': abort(403)
        cfg=site_config.read(cur)
        if payload().get('revision')!=cfg['revision']: abort(409)
        prefs=mailer.preferences(cfg)
        mailer.send_temporary_password('Admin',prefs['recipient'],None,site=cfg)
    return {'accepted':True},{'Cache-Control':'no-store'}

@app.get('/api/settings')
def get_settings():
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        cfg=site_config.read(cur)
        if role!='admin':
            cfg.pop('bank',None)
            cfg.pop('emailSettings',None)
        else:
            cfg['emailSettings']=mailer.preferences(cfg)
        return cfg,{'Cache-Control':'private, no-store'}

@app.put('/api/settings/<section>')
def update_settings(section):
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        data=payload()
        before=site_config.read(cur)
        before_prefs=mailer.preferences(before) if section=='email' else None
        cfg=site_config.write(cur,section,data)
        after_prefs=mailer.preferences(cfg) if section=='email' else None
        if section=='home':
            key=data.get('module'); old=bool(before.get('modules',{}).get(key)); new=cfg['modules'].get(key)
            if old!=new:
                audit.record(cur,actor,'settings','homepage_updated','settings','home','home',
                             f"Homepage module {key}: {'shown' if new else 'hidden'}",
                             f"官网模块 {key}：{'显示' if new else '隐藏'}",
                             before={'module':key,'enabled':old},after={'module':key,'enabled':new})
        elif section=='company':
            old={'license_no':before['company']['controllerLicense'],'name':before.get('company',{}).get('name'),'abn':before.get('company',{}).get('abn'),
                 'phone':before.get('company',{}).get('phone'),'email':before.get('company',{}).get('email'),
                 'invoice_terms':before.get('invoiceTerms')}
            new={'license_no':cfg['company']['controllerLicense'],'name':cfg.get('company',{}).get('name'),'abn':cfg.get('company',{}).get('abn'),
                 'phone':cfg.get('company',{}).get('phone'),'email':cfg.get('company',{}).get('email'),
                 'invoice_terms':cfg.get('invoiceTerms')}
            audit.record(cur,actor,'settings','company_updated','settings','company','company',
                         'Updated company and invoicing settings','修改公司与开票设置',before=old,after=new)
        elif section=='bank':
            old_bank=before.get('bank') or {}; new_bank=cfg.get('bank') or {}
            old_number=str(old_bank.get('bankNumber') or ''); new_number=str(new_bank.get('bankNumber') or '')
            old={'bank_name':old_bank.get('bankName') or '','bsb':old_bank.get('bsb') or '',
                 'bank_number_last4':old_number[-4:] if old_number else None}
            new={'bank_name':new_bank.get('bankName') or '','bsb':new_bank.get('bsb') or '',
                 'bank_number_last4':new_number[-4:] if new_number else None}
            if old_number!=new_number:
                new['bank_account_changed']=True
            audit.record(cur,actor,'settings','bank_updated','settings','bank','bank',
                         'Updated bank payment settings','修改银行收款设置',before=old,after=new)
        elif section=='email':
            def safe_transport(prefs):
                return {'smtp_name':prefs.get('name') or '','smtp_reply':prefs.get('reply') or '',
                        'smtp_recipient':prefs.get('recipient') or '','smtp_host':prefs.get('host') or '',
                        'smtp_port':str(prefs.get('port') or ''),'smtp_username':prefs.get('username') or '',
                        'smtp_sender':prefs.get('sender') or ''}
            old=safe_transport(before_prefs); new=safe_transport(after_prefs)
            credentials_updated=bool(data.get('password')) or bool(before_prefs.get('hasPassword'))!=bool(after_prefs.get('hasPassword'))
            if credentials_updated:
                new['smtp_credentials_updated']=True
            audit.record(cur,actor,'settings','email_updated','settings','email','email',
                         'Updated email and SMTP settings'+(' · SMTP credentials updated' if credentials_updated else ''),
                         '修改邮箱与 SMTP 设置'+(' · SMTP 凭据已更新' if credentials_updated else ''),
                         before=old,after=new)
        cfg['emailSettings']=after_prefs if section=='email' else mailer.preferences(cfg)
        conn.commit()
        return cfg,{'Cache-Control':'private, no-store'}

@app.get('/api/services/<uuid:service_id>/invoice-settings')
def invoice_settings(service_id):
    with db() as conn,conn.cursor() as cur:
        actor,role=identity(cur)
        cur.execute(SERVICE_SELECT+' WHERE s.id=%s',(str(service_id),))
        row=cur.fetchone()
        if not row: abort(404)
        service=with_media(cur,service_row(row))
        if actor!=service['staff'] and role!='admin': abort(403)
        if not service.get('pdfUrl'): abort(409)
        cfg=site_config.read(cur)
        cfg['company']=site_config.issuer(cur,service,cfg['company'])
        cfg.pop('emailSettings',None)
        return cfg,{'Cache-Control':'private, no-store'}

@app.get('/api/notifications/summary')
def notification_summary():
    with db() as conn,conn.cursor() as cur:
        uid,role=identity(cur)
        return notifications.summary(cur,uid,role),{'Cache-Control':'private, no-store'}

@app.get('/api/notifications')
def notification_list():
    with db() as conn,conn.cursor() as cur:
        uid,role=identity(cur)
        return notifications.list_notifications(cur,uid,role,request.args),{'Cache-Control':'private, no-store'}

@app.post('/api/notifications/read-all')
def notification_read_all():
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        uid,role=identity(cur)
        if not request.is_json: abort(400)
        payload()
        notifications.mark_all_read(cur,uid,role)
        conn.commit()
        return '',204

@app.post('/api/notifications/<int:notification_id>/read')
def notification_read(notification_id):
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        uid,role=identity(cur)
        if not request.is_json: abort(400)
        payload()
        notifications.mark_read(cur,uid,role,notification_id)
        conn.commit()
        return '',204

def expense_upload():
    files = [(key, upload) for key, upload in request.files.items(multi=True) if upload.filename]
    if len(files) > 1 or (files and files[0][0] != 'receipt'):
        abort(400)
    return expenses.read_receipt(files[0][1]) if files else None

@app.route('/api/expenses',methods=['GET','POST'])
def expenses_collection():
    if request.method=='GET':
        with db() as conn,conn.cursor() as cur:
            conn.begin()
            _,role=identity(cur)
            if role!='admin': abort(403)
            result=expenses.list_expenses(cur,request.args)
            conn.commit()
            return result,200,{'Cache-Control':'private, no-store'}
    request.max_content_length=expenses.MAX_REQUEST_BYTES
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
    receipt=expense_upload()
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result,created=expenses.create_expense(cur,conn,actor,request.form,receipt)
        conn.commit()
    return result,201 if created else 200,{'Cache-Control':'private, no-store'}

@app.route('/api/expenses/<int:expense_id>',methods=['GET','PUT'])
def expense_item(expense_id):
    if request.method=='GET':
        with db() as conn,conn.cursor() as cur:
            _,role=identity(cur)
            if role!='admin': abort(403)
            result=expenses.get_expense(cur,expense_id)
            return result,200,{'Cache-Control':'private, no-store'}
    request.max_content_length=expenses.MAX_REQUEST_BYTES
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
    receipt=expense_upload()
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result=expenses.update_expense(cur,actor,expense_id,request.form,receipt)
        conn.commit()
    return result,200,{'Cache-Control':'private, no-store'}

@app.post('/api/expenses/<int:expense_id>/void')
def expense_void(expense_id):
    data=payload()
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        expenses.void_expense(cur,actor,expense_id,data)
        conn.commit()
    return '',204,{'Cache-Control':'private, no-store'}

@app.get('/api/expenses/<int:expense_id>/attachment')
def expense_attachment(expense_id):
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
        meta=expenses.attachment(cur,expense_id)
    try:
        data=archive.get_private(meta['key'],'expenses/')
    except Exception:
        abort(503)
    if not secrets.compare_digest(hashlib.sha256(data).digest(),bytes(meta['checksum'])):
        abort(503)
    mode='attachment' if request.args.get('download')=='1' else 'inline'
    safe=re.sub(r'[^A-Za-z0-9._ -]','_',meta['name'] or '').strip()[:160] or 'receipt'
    return Response(data,mimetype=meta['mime'],headers={
        'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
        'Content-Disposition':f'{mode}; filename="{safe}"',
        'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
        'X-Robots-Tag':'noindex, nofollow, noarchive'})


@app.route('/api/payments',methods=['GET','POST'])
def payment_journal():
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        if request.method=='POST':
            result,created=finance.record(cur,actor,payload())
            status=201 if created else 200
        else:
            result=finance.journal(cur,request.args)
            status=200
        conn.commit()
        return result,status,{'Cache-Control':'private, no-store'}

@app.route('/api/payroll',methods=['GET','POST'])
def payroll_collection():
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        if request.method=='GET':
            result=payroll.list_records(cur,request.args)
            status=200
        else:
            result,created=payroll.create_record(cur,conn,actor,payload())
            status=201 if created else 200
        conn.commit()
        return result,status,{'Cache-Control':'private, no-store'}

@app.get('/api/payroll/<int:payroll_id>')
def payroll_detail(payroll_id):
    with db() as conn,conn.cursor() as cur:
        # Read the summary and components from the same database snapshot.
        conn.begin()
        _,role=identity(cur)
        if role!='admin': abort(403)
        result=payroll.get_record(cur,payroll_id)
        conn.commit()
        return result,200,{'Cache-Control':'private, no-store'}

@app.put('/api/payroll/<int:payroll_id>')
def payroll_update(payroll_id):
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result=payroll.update_record(cur,actor,payroll_id,payload())
        conn.commit()
        return result,200,{'Cache-Control':'private, no-store'}

@app.post('/api/payroll/<int:payroll_id>/void')
def payroll_void(payroll_id):
    data=payload()
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result=payroll.void_record(cur,actor,payroll_id,data)
        conn.commit()
        return result,200,{'Cache-Control':'private, no-store'}

@app.post('/api/payroll/<int:payroll_id>/pay')
def payroll_pay(payroll_id):
    request.max_content_length=expenses.MAX_REQUEST_BYTES
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
    files=[(key,upload) for key,upload in request.files.items(multi=True) if upload.filename]
    if len(files)>1 or (files and files[0][0]!='voucher'): abort(400)
    if any(len(values)!=1 for _,values in request.form.lists()): abort(400)
    voucher=expenses.read_receipt(files[0][1]) if files else None
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result=payroll.pay_record(cur,actor,payroll_id,request.form,voucher)
        conn.commit()
        return result,200,{'Cache-Control':'private, no-store'}

@app.post('/api/payroll/<int:payroll_id>/reverse')
def payroll_reverse(payroll_id):
    data=payload()
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,role=identity(cur)
        if role!='admin': abort(403)
        result=payroll.reverse_record(cur,actor,payroll_id,data)
        conn.commit()
        return result,200,{'Cache-Control':'private, no-store'}

@app.get('/api/payroll/<int:payroll_id>/voucher')
def payroll_voucher(payroll_id):
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
        meta=payroll.voucher(cur,payroll_id)
    try:
        data=archive.get_private(meta['key'],'payroll/')
    except Exception:
        abort(503)
    if not secrets.compare_digest(hashlib.sha256(data).digest(),bytes(meta['checksum'])):
        abort(503)
    mode='attachment' if request.args.get('download')=='1' else 'inline'
    safe=re.sub(r'[^A-Za-z0-9._ -]','_',meta['name'] or '').strip()[:160] or 'voucher'
    return Response(data,mimetype=meta['mime'],headers={
        'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
        'Content-Disposition':f'{mode}; filename="{safe}"',
        'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
        'X-Robots-Tag':'noindex, nofollow, noarchive'})


@app.get('/api/finance/summary', defaults={'details': False})
@app.get('/api/finance/details', defaults={'details': True})
def financial_report(details):
    with db() as conn, conn.cursor() as cur:
        cur.execute("SET time_zone='+00:00'")
        cur.execute("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        conn.begin()
        _,role=identity(cur)
        if role!='admin': abort(403)
        result=reports.report(conn,request.args,details)
        conn.commit()
        return result,200,{'Cache-Control':'private, no-store'}

@app.get('/api/document')
def admin_handbook():
    import json
    from pathlib import Path
    with db() as conn, conn.cursor() as cur:
        if identity(cur)[1] != 'admin':
            abort(403)
    lang = request.args.get('lang', 'en')
    if lang not in ('en', 'zh'):
        abort(400)
    root = Path(__file__).parent
    version = root / 'handbook.version'
    release = version.read_text().strip() if version.exists() else None
    chapters = json.loads((root / 'handbook.json').read_text(encoding='utf8'))
    index = 0 if lang == 'zh' else 1
    return dict(version=release, chapters=[
        dict(route=c['route'], title=c['steps'][0][index],
             steps=[pair[index] for pair in c['steps'][1:]]) for c in chapters
    ]), 200, {'Cache-Control': 'private, no-store'}


@app.get('/api/audit-logs')
def audit_logs():
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
        result=audit.list_logs(cur,request.args)
    return result,200,{'Cache-Control':'private, no-store'}

@app.get('/api/audit-logs/<int:audit_id>')
def audit_log_detail(audit_id):
    with db() as conn,conn.cursor() as cur:
        _,role=identity(cur)
        if role!='admin': abort(403)
        result=audit.get_log(cur,audit_id)
    return result,200,{'Cache-Control':'private, no-store'}

import remote_sign

@app.post('/api/services/<uuid:service_id>/invite')
def invite_inspection(service_id):
    uid=str(service_id)
    data=request.get_json()
    if not isinstance(data,dict): abort(400)
    token=secrets.token_urlsafe(32)
    url=mailer._origin()+'/sign.html#'+token
    with db() as conn,conn.cursor() as cur:
        conn.begin()
        actor,_=identity(cur)
        service=check_write(cur,uid,data)
        if service['stage']!='unsigned': abort(409)
        report=service['inspectionReport']
        if site_visit.expired(report): abort(410)
        cur.execute('SELECT email FROM customers WHERE id=%s',(service['customer'],))
        address=cur.fetchone()[0] or ''
        contact_hash=digest(address)
        if data.get('email'):
            recipient=data.get('recipient',address)
            if not isinstance(recipient,str): abort(400)
            address=recipient.strip()
            if len(address)>254 or not re.fullmatch(r'[-A-Za-z0-9_+]+(?:[.][-A-Za-z0-9_+]+)*@(?:[A-Za-z0-9-]+[.])+[A-Za-z]{2,}',address):
                return {'error':'invalid_email'},400
        site=site_config.read(cur)
        cutoff=datetime.utcnow()+timedelta(days=7)
        if report.get('validUntil'):
            from datetime import timezone
            until=datetime.fromisoformat(report['validUntil'])+timedelta(days=1)
            cutoff=min(cutoff,until.replace(tzinfo=site_visit.ZONE).astimezone(timezone.utc).replace(tzinfo=None))
        cur.execute("""INSERT INTO inspection_links(inspection_id,token_hash,expires_at,recipient,contact_hash)
            VALUES(%s,%s,%s,%s,%s)
            ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),expires_at=VALUES(expires_at),
            recipient=VALUES(recipient),contact_hash=VALUES(contact_hash)""",(report['revision'],digest(token),cutoff,address,contact_hash))
        audit.record(cur,actor,'services','inspection_invited','service',uid,service['code'],
                     'Created remote signing link','生成远程签署链接')
        conn.commit()
    if data.get('email'):
        remote_sign.send(site,report,address,url,False)
    return {'url':url},200,{'Cache-Control':'no-store'}

@app.post('/api/pdf/remote/<action>')
def sign_by_link(action):
    request.max_content_length=524288
    token=request.form.get('token','')
    if len(token)!=43: abort(404)
    headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
    with db() as conn,conn.cursor() as cur:
        cur.execute("""SELECT m.service_id FROM inspection_links l JOIN service_media m
            ON m.inspection_id=l.inspection_id WHERE l.token_hash=%s""",(digest(token),))
        row=cur.fetchone()
        if not row: abort(404)
        uid=row[0]
        signing=action=='sign'
        if signing: conn.begin()
        lock=' FOR UPDATE' if signing else ''
        cur.execute('SELECT stage FROM services WHERE id=%s'+lock,(uid,))
        state=cur.fetchone()
        cur.execute("""SELECT i.snapshot,l.expires_at>UTC_TIMESTAMP(),l.recipient,l.contact_hash,l.completed,d.object_key,d.checksum
            FROM inspection_links l JOIN inspections i ON i.id=l.inspection_id
            JOIN service_media m ON m.inspection_id=i.id
            LEFT JOIN documents d ON d.id=m.document_id AND d.status='signed'
            WHERE l.token_hash=%s AND m.service_id=%s"""+lock,(digest(token),uid))
        row=cur.fetchone()
        if not row or not state: abort(404)
        snapshot,valid,address,contact_hash,completed,key,checksum=row
        if completed and key:
            if action=='view': return {'signed':True},200,headers
            if action!='pdf': abort(409)
            pdf=archive.get(key)
            if hashlib.sha256(pdf).digest()!=checksum: abort(503)
            return Response(pdf,mimetype='application/pdf',headers=headers)
        cur.execute('SELECT management FROM service_actions WHERE service_id=%s ORDER BY id DESC LIMIT 1'+lock,(uid,))
        management=cur.fetchone()
        if management and management[0] in ('held','cancelled'): abort(409)
        if not valid or state[0]!='unsigned' or key: abort(410)
        r=json.loads(snapshot)
        if site_visit.expired(r): abort(410)
        cur.execute("SELECT object_key FROM photos WHERE service_id=%s AND phase='before' ORDER BY object_key",(uid,))
        keys=[row[0] for row in cur.fetchall()]
        if r.get('quoteNo'): keys=[]
        if action=='view':
            public={k:r[k] for k in ('code','day','time','customer','place','technician','pest','diagnosis','work','payment','quote')}
            if r.get('quoteNo'):
                public.update({k:r[k] for k in ('quoteNo','validUntil','quoteDate','customerEmail')})
                if r.get('termsVersion') == 2:
                    public.update(termsVersion=2,quoteMode=r['quoteMode'])
                public.update(customerPhone=r.get('customerPhone',''),abn=r['company'].get('abn',''),gstNote=r.get('gstNote') or r['company'].get('gstNote',''))
            public.update(discount=r.get('discount','0.00'),discountReason=r.get('discountReason',''))
            public['items']=[{k:i[k] for k in ('description','qty','unit')} for i in r['items']]
            public.update(photos=len(keys),pricingNotice=[remote_sign.pricing_notice(r,z) for z in (False,True)],terms=[remote_sign.consent(r,z) for z in (False,True)],
                          company={k:r['company'][k] for k in ('name','phone','email','controllerLicense','technicianLicense') if k in r['company']})
            return public,200,headers
        if action=='photo':
            index=request.form.get('index',type=int)
            if index is None or not 0<=index<len(keys): abort(404)
            raw=archive.get(keys[index])
            with remote_sign.Image.open(remote_sign.io.BytesIO(raw)) as image:
                return Response(raw,mimetype=remote_sign.Image.MIME[image.format],headers=headers)
        if not signing: abort(404)
        name=request.form.get('name','').strip()
        if not name or not name.isprintable() or len(name)>160 or request.form.get('agree')!='yes': abort(400)
        if request.form.get('pricingAccepted')!='yes': abort(400)
        terms=remote_sign.signed_terms(r,request.form.get('lang')=='zh')
        at=remote_sign.datetime.now(remote_sign.timezone.utc).replace(tzinfo=None,microsecond=0)
        cur.execute("""SELECT c.email FROM services s JOIN customers c ON c.id=s.customer_id
                       WHERE s.id=%s""",(uid,))
        current=cur.fetchone()[0] or ''
        if digest(current)!=(contact_hash or digest(address)): address=''
        sig,pdf,checksum,qr=remote_sign.build(r,keys,name,terms,at)
        doc=uuid.uuid4().hex
        cur.execute("""INSERT INTO approvals(inspection_id,signer,consent,signature_object,signed_at)
                       VALUES(%s,%s,%s,%s,%s)""",(r['revision'],name,terms,sig,at))
        cur.execute("""INSERT INTO documents(id,service_id,kind,revision,object_key,checksum,status,token_hash)
                       VALUES(%s,%s,'inspection',1,%s,%s,'signed',%s)""",(doc,uid,pdf,checksum,qr))
        cur.execute('UPDATE service_media SET document_id=%s,version=%s WHERE service_id=%s',(doc,uuid.uuid4().hex,uid))
        cur.execute("UPDATE services SET stage='inspected' WHERE id=%s",(uid,))
        cur.execute("UPDATE inspection_links SET completed=TRUE WHERE inspection_id=%s",(r['revision'],))
        notifications.inspection_signed(cur,uid,r['revision'])
        audit.record(cur,None,'services','inspection_signed','service',uid,r['code'],
                     'Customer signed remotely','客户远程签署服务报价单',before={'stage':'unsigned'},
                     after={'stage':'inspected','signer_name':name,'signer_role':'customer','signed_at':at})
        site=site_config.read(cur)
        conn.commit()
    if address:
        try: remote_sign.send(site,r,address,mailer._origin()+'/sign.html#'+token,True)
        except Exception: app.logger.warning('Signed report email failed for service %s',uid)
    return {'signed':True},200,headers

import report_updates
report_updates.register(app, db, identity)
