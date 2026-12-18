"""Invoice issue, immutable documents and inventory ledger. Amounts in AUD cents."""
import hashlib
import json
import re
import uuid
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from flask import abort, request
import archive
import notifications

def now():
    return datetime.now(timezone.utc).isoformat()

def text(value, limit=200, optional=False):
    if not isinstance(value,str) or len(value)>limit or (not optional and not value.strip()):
        abort(400)
    return value.strip()

def money(value):
    if not re.fullmatch(r'[0-9]{1,8}(?:\.[0-9]{1,2})?',str(value)):
        abort(400)
    whole,_,fraction=str(value).partition('.')
    return int(whole)*100+int(fraction.ljust(2,'0'))

def quantity(value, minimum=1):
    if not re.fullmatch('[0-9]{1,7}',str(value)) or int(value)<minimum:
        abort(400)
    return int(value)

def rounded(n,d):
    return (2*n+d)//(2*d) if d else 0

PRODUCTS='SELECT id,name,brand,notes,category,unit,quantity,stock_value,sale_price,archived,low_stock_threshold FROM products'

def product(row):
    if not row: abort(409)
    item=dict(zip(('id','name','brand','notes','type','unit','qty','value','price','archived','lowStockThreshold'),row))
    item.update(cost=rounded(item['value'],item['qty']),revision=hashlib.sha256(repr(row).encode()).hexdigest())
    return item

def locked(cur,uid):
    cur.execute(PRODUCTS+' WHERE id=%s FOR UPDATE',(uid,))
    return product(cur.fetchone())

def move(cur,x,actor,kind,delta,cost,bill=None,sale=None,net=None):
    balance=x['qty']+delta
    value=x['value']+(-cost if delta<0 else cost)
    if not 0<=balance<=4294967295 or not 0<=value<=9007199254740991: abort(409)
    cur.execute('UPDATE products SET quantity=%s,stock_value=%s,archived=%s WHERE id=%s',
                (balance,value,kind=='archive' or (kind=='consumed' and x['archived']),x['id']))
    cur.execute('SELECT name FROM users WHERE id=%s',(actor,))
    event=dict(at=now(),type=kind,itemId=x['id'],brand=x['brand'],name=x['name'],unit=x['unit'],
               delta=delta,balance=balance,amount=cost,actorId=actor,actor=cur.fetchone()[0],
               saleUnit=sale,revenue=net)
    if bill:
        event.update(visitId=bill['id'],code=bill['code'],staff=bill['technician'],
                     invoice=bill['invoiceNo'],staffId=bill['staff'])
    cur.execute("""INSERT INTO stock_movements(id,product_id,service_id,invoice_id,actor,kind,delta,
        balance,cost_cents,revenue_cents,snapshot) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
        (uuid.uuid4().hex,x['id'],event.get('visitId'),(bill or {}).get('invoiceId'),actor,kind,
         delta,balance,cost,net,json.dumps(event)))
    notifications.sync_product(cur,x['id'])

def low_threshold(value):
    if value is None:return None
    value=str(value).strip()
    if not value:return None
    if not re.fullmatch('[0-9]{1,10}',value) or int(value)>4294967295:abort(400)
    return int(value)

def change_product(cur,actor,d):
    op=d.get('op')
    if op not in ('new','edit','archive','receive'): abort(400)
    # Serialize catalogue changes, including concurrent attempts to add the same product.
    cur.execute("INSERT INTO sequences VALUES('catalogue',1) ON DUPLICATE KEY UPDATE last_number=last_number+1")
    uid=uuid.uuid4().hex if op=='new' else text(d.get('id'),64)
    if op!='new':
        x=locked(cur,uid)
        if x['archived'] or x['revision']!=d.get('revision'): abort(409)
    if op in ('new','edit'):
        fields=(text(d.get('name')),text(d.get('brand',''),160,True),text(d.get('notes',''),4000,True),money(d.get('price')))
        cur.execute('SELECT id FROM products WHERE name=%s AND brand=%s AND id<>%s AND archived=0',(*fields[:2],uid))
        if cur.fetchone(): abort(409)
        if op=='new':
            if d.get('type') not in ('asset','equipment','consumable'): abort(400)
            threshold=low_threshold(d.get('lowStockThreshold'))
            if d['type']!='consumable' and threshold is not None:abort(400)
            cur.execute("""INSERT INTO products(name,brand,notes,sale_price,id,category,unit,quantity,stock_value,
                low_stock_threshold) VALUES(%s,%s,%s,%s,%s,%s,%s,0,0,%s)""",
                (*fields,uid,d['type'],text(d.get('unit'),32),threshold))
        else:
            threshold=low_threshold(d['lowStockThreshold']) if 'lowStockThreshold' in d else x['lowStockThreshold']
            if x['type']!='consumable' and threshold is not None:abort(400)
            cur.execute('UPDATE products SET name=%s,brand=%s,notes=%s,sale_price=%s,low_stock_threshold=%s WHERE id=%s',
                        (*fields,threshold,uid))
        x=locked(cur,uid)
    if op in ('new','receive'):
        qty=quantity(d.get('qty'),0 if op=='new' else 1)
        cost=money(d.get('cost'))
        if qty: move(cur,x,actor,'receive',qty,qty*cost)
    if op=='archive':
        move(cur,x,actor,'archive',-x['qty'],x['value'])
    notifications.sync_product(cur,uid)
    return dict(id=uid)

def invoice_data(service,d):
    report=service['inspectionReport']
    if not isinstance(d,dict) or not isinstance(d.get('issuer'),dict): abort(400)
    issuer={k:text(d['issuer'].get(k)) for k in ('name','phone','email','abn')}
    b={k:text(d.get(k),2000) for k in ('billTo','jobLocation','issuedOn','payBy','invoiceNo')}
    b.update(id=service['id'],customer=service['customer'],code=service['code'],invoiceId=uuid.uuid4().hex,
             staff=service['staff'],technician=report['technician'],invoicePayment=report['payment'],
             invoiceCreatedAt=now(),issuer=issuer)
    if report['payment']=='transfer':
        for k in ('bankName','bsb','bankNumber'): b[k]=text(d.get(k))
        if not re.fullmatch('[0-9]{6}',b['bsb']) or not re.fullmatch('[0-9]{5,12}',b['bankNumber']): abort(400)
    today=datetime.now(ZoneInfo('Australia/Adelaide')).date()
    try:
        issued=date.fromisoformat(b['issuedOn'])
        due=date.fromisoformat(b['payBy'])
    except ValueError: abort(400)
    if issued>today or due<issued or issued.year<1000: abort(400)
    if not re.fullmatch('INV-'+today.strftime('%Y%m%d')+'-[0-9]{4,10}',b['invoiceNo']): abort(409)
    lines=d.get('invoiceItems')
    if not isinstance(lines,list) or not 1<=len(lines)<=300: abort(400)
    gross=0
    for line in lines:
        if not isinstance(line,dict): abort(400)
        text(line.get('description'),2000)
        if 'stockId' in line and not re.fullmatch('[0-9a-f]{32}',str(line['stockId'])): abort(400)
        gross+=quantity(line.get('qty'))*money(line.get('unit'))
    discount=money(d.get('discount'))
    paid=money(d.get('received'))
    total=gross-discount
    if paid and report["payment"] not in ("cash","transfer"): abort(400)
    if paid>total or gross>9007199254740991: abort(400)
    b.update(invoiceItems=lines,cents=total,paidCents=paid,discount=d['discount'],received=d['received'],
             reason=text(d.get('reason',''),1000,not discount),paymentState='paid' if paid==total else 'open')
    if total==paid: b['paidAt']=now()
    return b

def deductions(cur,b,report):
    gross=b['cents']+money(b['discount'])
    allocation={}
    running=previous=0
    for line in b['invoiceItems']:
        qty=quantity(line['qty'])
        price=money(line['unit'])
        running+=qty*price
        net=rounded(b['cents']*running,gross)
        if 'stockId' in line:
            uid=line['stockId']
            item=allocation.setdefault(uid,dict(qty=0,net=0,price=price,description=line['description']))
            if item['price']!=price or item['description']!=line['description']: abort(400)
            item['qty']+=qty
            item['net']+=net-previous
        previous=net
    for uid,item in sorted(allocation.items()):
        x=locked(cur,uid)
        if x['archived'] or x['type']!='consumable' or x['qty']<item['qty']: abort(409)
        label=' · '.join(filter(None,[x['brand'],x['name']]))
        quoted=any(l.get('stockId')==uid and money(l['unit'])==item['price'] and
                   l['description']==item['description'] for l in report['items'])
        if not quoted and (item['price']!=x['price'] or item['description']!=label): abort(409)
        yield x,item

def payment(cur,b,actor,amount):
    if amount:
        cur.execute("""INSERT INTO payments(id,invoice_id,amount_cents,method,reference_no,received_at,actor,business_date)
            VALUES(%s,%s,%s,%s,%s,UTC_TIMESTAMP(),%s,%s)""",
            (uuid.uuid4().hex,b['invoiceId'],amount,b['invoicePayment'],b['invoiceNo'],actor,datetime.now(ZoneInfo('Australia/Adelaide')).date()))

def save_items(cur,kind,parent,items):
    table={'invoice':'invoice_items','inspection':'inspection_items'}[kind]
    cur.executemany(f"""INSERT INTO {table}(parent_id,line_no,product_id,description,qty,unit_cents)
        VALUES(%s,%s,%s,%s,%s,%s)""",[
        (parent,n,line.get('stockId'),line['description'],quantity(line['qty']),money(line['unit']))
        for n,line in enumerate(items,1)])

def issue(cur,b,actor,report,document,key,checksum):
    day=b['invoiceNo'].split('-')[1]
    seq='invoice-'+day
    cur.execute('INSERT INTO sequences VALUES(%s,1) ON DUPLICATE KEY UPDATE last_number=last_number+1',(seq,))
    cur.execute('SELECT last_number FROM sequences WHERE name=%s',(seq,))
    if b['invoiceNo']!='INV-'+day+'-'+str(cur.fetchone()[0]).zfill(4): abort(409)
    lines=list(deductions(cur,b,report))
    b['invoicePdf']='/api/services/'+b['id']+'/files/'+document
    b['invoiceQr']=b['invoicePdf']+'/qr'
    cur.execute("""INSERT INTO invoices(id,number,service_id,status,issued_at,due_at,total_cents,paid_cents,
        discount_cents,snapshot,paid_at) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,IF(%s,UTC_TIMESTAMP(),NULL))""",
        (b['invoiceId'],b['invoiceNo'],b['id'],b['paymentState'],b['issuedOn'],b['payBy'],b['cents'],
         b['paidCents'],money(b['discount']),json.dumps(b),b['paymentState']=='paid'))
    save_items(cur,"invoice",b["invoiceId"],b["invoiceItems"])
    cur.execute("""INSERT INTO documents(id,service_id,kind,revision,object_key,checksum,status)
        VALUES(%s,%s,'invoice',1,%s,%s,'issued')""",(document,b['id'],key,checksum))
    for x,item in lines:
        move(cur,x,actor,'issue',-item['qty'],rounded(x['value']*item['qty'],x['qty']),b,item['price'],item['net'])
    payment(cur,b,actor,b['paidCents'])

def change_status(cur,actor,role,d):
    cur.execute("SELECT status,snapshot,paid_cents FROM invoices WHERE number=%s FOR UPDATE",(text(d.get('number'),64),))
    row=cur.fetchone()
    if not row: abort(404)
    status,snapshot,paid=row
    b=json.loads(snapshot)
    if role!='admin': abort(403)
    if status!=d.get('expected') or status=='cancelled': abort(409)
    cur.execute("SELECT COALESCE(SUM(amount_cents),0) FROM payments WHERE invoice_id=%s AND kind='refund'",(b['invoiceId'],))
    refunded=int(cur.fetchone()[0])
    if d.get('expectedPaid','0')!=str(paid) or d.get('expectedRefunded','0')!=str(refunded): abort(409)
    if d.get('state')=='paid' and status=='open':
        if b['invoicePayment'] not in ('cash','transfer'): abort(400)
        payment(cur,b,actor,b['cents']-paid)
        cur.execute("UPDATE invoices SET status='paid',paid_at=UTC_TIMESTAMP(),paid_cents=total_cents WHERE id=%s",(b['invoiceId'],))
    elif d.get('state')=='cancelled':
        if d.get('restock') not in ('yes','no'): abort(400)
        if paid!=refunded: abort(409)
        restock=d['restock']=='yes'
        cur.execute('INSERT INTO invoice_voids(invoice_id,actor,restock) VALUES(%s,%s,%s)',(b['invoiceId'],actor,restock))
        cur.execute("SELECT snapshot FROM stock_movements WHERE invoice_id=%s AND kind='issue' ORDER BY product_id",(b['invoiceId'],))
        for event, in cur.fetchall():
            m=json.loads(event)
            move(cur,locked(cur,m['itemId']),actor,'reverse' if restock else 'consumed',
                 -m['delta'] if restock else 0,m['amount'] if restock else 0,b,m['saleUnit'],-m['revenue'])
        cur.execute("UPDATE invoices SET status='cancelled',voided_at=UTC_TIMESTAMP() WHERE id=%s",(b['invoiceId'],))
        cur.execute("UPDATE documents SET status='cancelled' WHERE id=%s",(b['invoicePdf'].split('/')[-1],))
    else: abort(400)
    notifications.resolve_subject(cur,'invoice.overdue',b['invoiceId'])
