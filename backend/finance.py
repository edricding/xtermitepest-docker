"""Admin cash journal. Monetary values are positive AUD cents, direction is explicit."""
import hashlib
import json
import re
import uuid
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from flask import abort
from billing import money, text
import notifications
import audit

LOCAL = ZoneInfo("Australia/Adelaide")


def day(value):
    try:
        parsed = date.fromisoformat(value)
    except (ValueError, TypeError):
        abort(400)
    if parsed.isoformat() != value or parsed.year < 1000 or parsed > datetime.now(LOCAL).date():
        abort(400)
    return parsed


def local_day(business, stamp):
    return business or stamp.replace(tzinfo=timezone.utc).astimezone(LOCAL).date()


def journal(cur, args):
    clauses, params = [], []
    for field, column in (("number", "i.number"), ("kind", "p.kind"), ("method", "p.method")):
        if args.get(field):
            clauses.append(column + "=%s")
            params.append(text(args[field], 64))
    if args.get("q", "").strip():
        term = text(args["q"], 160)
        clauses.append("(LOCATE(%s,i.number) OR LOCATE(%s,s.code) OR LOCATE(%s,p.reference_no) OR LOCATE(%s,i.snapshot->>'$.billTo'))")
        params.extend([term] * 4)
    for key, op in (("from", ">="), ("to", "<")):
        if args.get(key):
            boundary = day(args[key]) + timedelta(days=int(key == "to"))
            utc = datetime.combine(boundary, time.min, LOCAL).astimezone(timezone.utc).replace(tzinfo=None)
            clauses.append(f"(p.business_date{op}%s OR (p.business_date IS NULL AND p.received_at{op}%s))")
            params.extend([boundary, utc])
    if args.get("from") and args.get("to") and args["from"] > args["to"]:
        abort(400)
    page = args.get("page", "1")
    if not re.fullmatch("[1-9][0-9]{0,7}", page):
        abort(400)
    sql = """ FROM payments p JOIN invoices i ON i.id=p.invoice_id
        JOIN services s ON s.id=i.service_id LEFT JOIN users u ON u.id=p.actor"""
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    cur.execute("""SELECT COUNT(*),SUM(IF(p.kind='receipt',p.amount_cents,0)),
        SUM(IF(p.kind='refund',p.amount_cents,0))""" + sql, params)
    count, receipts, refunds = cur.fetchone()
    pages = max(1, (count + 9) // 10)
    page = min(int(page), pages)
    cur.execute("""SELECT i.number,i.service_id,i.snapshot->>'$.billTo',p.kind,p.method,p.amount_cents,
        p.business_date,p.received_at,p.reference_no,p.memo,u.name,i.status,s.code""" + sql +
        " ORDER BY p.received_at DESC,p.id DESC LIMIT 10 OFFSET %s", params + [(page - 1) * 10])
    items = [dict(number=n, serviceId=s, customer=c, kind=k, method=m, cents=a,
                  date=local_day(d,t).isoformat(), recorded=t.isoformat()+"Z", reference=r,
                  memo=note, operator=user, status=status, code=code)
             for n,s,c,k,m,a,d,t,r,note,user,status,code in cur.fetchall()]
    return dict(items=items, total=count, receipts=int(receipts or 0), refunds=int(refunds or 0),
                limit=10, page=page, pages=pages)


def record(cur, actor, data):
    number = text(data.get('number'), 64)
    kind, method = data.get('kind'), data.get('method')
    if kind not in ('receipt','refund') or method not in ('cash','transfer','card'):
        abort(400)
    amount = money(data.get('amount'))
    if amount <= 0:
        abort(400)
    memo = text(data.get('memo',''), 500, kind != 'refund')
    reference = text(data.get('reference',''), 160, True)
    occurred = day(data.get('date'))
    key = text(data.get('requestId'), 36)
    try:
        if str(uuid.UUID(key)) != key:
            abort(400)
    except ValueError:
        abort(400)
    fingerprint = hashlib.sha256(json.dumps([actor,data], sort_keys=True).encode()).digest()
    cur.execute("""SELECT id,status,total_cents,paid_cents,issued_at,service_id FROM invoices
                   WHERE number=%s FOR UPDATE""", (number,))
    invoice = cur.fetchone()
    if not invoice:
        abort(404)
    uid, status, total, paid, issued, service_id = invoice
    cur.execute("SELECT id,request_hash FROM payments WHERE invoice_id=%s AND request_key=%s",
                (uid,key))
    prior = cur.fetchone()
    if prior:
        if prior[1] != fingerprint:
            abort(409)
        return dict(id=prior[0]), False
    if occurred < issued.date():
        abort(400)
    cur.execute("""SELECT kind,amount_cents,business_date,received_at
                   FROM payments WHERE invoice_id=%s""", (uid,))
    events = cur.fetchall()
    gross = sum(a for k,a,_,_ in events if k == 'receipt')
    refunded = sum(a for k,a,_,_ in events if k == 'refund')
    if (str(paid) != data.get('expectedPaid') or str(refunded) != data.get('expectedRefunded')
            or status != data.get('expected')):
        abort(409)
    if paid != gross or status not in ('open','paid','cancelled'):
        abort(409)
    if kind == 'receipt':
        if status != 'open' or paid + amount > total:
            abort(409)
        settled = paid + amount == total
        cur.execute("""UPDATE invoices SET paid_cents=%s,status=%s,
            paid_at=IF(%s,UTC_TIMESTAMP(),NULL) WHERE id=%s""",
            (paid+amount, 'paid' if settled else 'open', settled, uid))
        if settled:
            notifications.resolve_subject(cur,'invoice.overdue',uid)
    if kind == 'refund':
        available = sum(a if k == 'receipt' else -a for k,a,d,t in events
                        if local_day(d,t) <= occurred)
        if amount > available or amount > gross - refunded:
            abort(409)
        # A backdated refund must not overdraw funds on any subsequent day.
        for d,k,a in sorted((local_day(d,t),k,a) for k,a,d,t in events if local_day(d,t)>occurred):
            available += a if k == 'receipt' else -a
            if available < amount:
                abort(409)
    event_id = uuid.uuid4().hex
    cur.execute("""INSERT INTO payments
        (id,invoice_id,kind,amount_cents,method,reference_no,received_at,actor,
         business_date,memo,request_key,request_hash)
        VALUES(%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(),%s,%s,%s,%s,%s)""",
        (event_id,uid,kind,amount,method,reference,actor,occurred,memo,key,fingerprint))
    if kind=='receipt':
        after_status='paid' if settled else 'open'
        audit.record(cur,actor,'invoices','payment_received','invoice',uid,number,
                     f"Recorded receipt of ${amount/100:.2f} for invoice {number}",
                     f"登记发票 {number} 收款 ${amount/100:.2f}",
                     before={'status':status,'paid_cents':paid,'refunded_cents':refunded},
                     after={'status':after_status,'paid_cents':paid+amount,'refunded_cents':refunded,
                            'amount_cents':amount,'payment_method':method,'business_date':occurred.isoformat(),
                            'service_id':service_id,'invoice_id':uid,'invoice_number':number},reason=memo or None)
    else:
        audit.record(cur,actor,'invoices','payment_refunded','invoice',uid,number,
                     f"Recorded refund of ${amount/100:.2f} for invoice {number}",
                     f"登记发票 {number} 退款 ${amount/100:.2f}",
                     before={'status':status,'paid_cents':paid,'refunded_cents':refunded},
                     after={'status':status,'paid_cents':paid,'refunded_cents':refunded+amount,
                            'amount_cents':amount,'payment_method':method,'business_date':occurred.isoformat(),
                            'service_id':service_id,'invoice_id':uid,'invoice_number':number},reason=memo or None)
    return dict(id=event_id), True
