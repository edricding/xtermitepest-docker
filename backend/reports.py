"""Administrator management reports. All arithmetic uses signed integer AUD cents."""
from calendar import monthrange
from collections import Counter, defaultdict
from datetime import datetime, time, timedelta, timezone
from hashlib import sha256
from itertools import groupby
from heapq import heappush, heapreplace
import json
import re

from flask import abort
from pymysql.cursors import SSCursor

from finance import LOCAL, day, local_day


# Signed contributions let the detail endpoint explain every subtotal.
FORMULAS = {
    'netRevenue': {'invoiced': 1, 'refundAdjustments': -1, 'voidAdjustments': -1},
    'grossProfit': {'netRevenue': 1, 'materials': -1},
    'operatingCosts': {'expenses': 1, 'payroll': 1},
    'operatingProfit': {'grossProfit': 1, 'operatingCosts': -1},
    'netReceipts': {'receipts': 1, 'refunds': -1},
    'recordedCashChange': {'netReceipts': 1, 'expensePayments': -1, 'payrollPayments': -1},
}
BASE = ('invoiced', 'refundAdjustments', 'voidAdjustments', 'materials', 'expenses',
        'payroll', 'receipts', 'refunds', 'expensePayments', 'payrollPayments',
        'purchases', 'outstanding', 'overdue')
BALANCES = ('outstanding', 'overdue')


def calculate(values):
    result = {k: values.get(k, 0) for k in BASE}
    for name, terms in FORMULAS.items():
        result[name] = sum(result[k]*sign for k, sign in terms.items())
    return result


def totals(values):
    result = calculate(values)
    if any(abs(n) > 9007199254740991 for n in result.values()):
        abort(422)
    net = result['netRevenue']
    profit = result['operatingProfit']
    # Basis points, rounded to nearest with ties away from zero.
    result['marginBps'] = ((abs(profit)*20000+net)//(2*net) * (-1 if profit < 0 else 1)
                           if net > 0 else None)
    if result['marginBps'] is not None and abs(result['marginBps']) > 9007199254740991:
        result['marginBps'] = None
    return result


def utc_start(d):
    return datetime.combine(d, time.min, LOCAL).astimezone(timezone.utc).replace(tzinfo=None)


def periods(start, end):
    while start <= end:
        last = min(end, start.replace(day=monthrange(start.year, start.month)[1]))
        yield start, last
        start = last + timedelta(days=1)


def invoice_events(cur, end, cutoffs, emit):
    # One pass per invoice, including pre-range receipts for closing balances.
    cur.execute("""SELECT i.id,i.number,i.service_id,i.issued_at,i.due_at,i.total_cents,
        i.voided_at,p.id,p.kind,p.amount_cents,p.business_date,p.received_at,p.method
        FROM invoices i LEFT JOIN payments p ON p.invoice_id=i.id
        WHERE i.issued_at < %s ORDER BY i.id,p.id""", (end+timedelta(days=1),))
    for uid, rows in groupby(cur, key=lambda row: row[0]):
        records = list(rows)
        _, number, service, issued, due, face, voided = records[0][:7]
        issued = issued.date()
        void = local_day(None, voided) if voided else None
        source = dict(invoiceNumber=number, serviceId=service)
        emit(issued, 'invoice', uid, {'invoiced': face}, **source)
        credited = 0
        receipts = Counter()
        for row in records:
            pid, kind, amount, business, stamp, method = row[7:]
            if not pid:
                continue
            when = local_day(business, stamp)
            if kind == 'receipt':
                receipts[when] += amount
                amounts = {'receipts': amount}
            else:
                amounts = {'refunds': amount}
                # A historical cancelled invoice may be refunded after its void.
                if not void or when <= void:
                    credited += amount
                    amounts['refundAdjustments'] = amount
            emit(when, kind, pid, amounts, method=method, **source)
        if void:
            emit(void, 'void', uid, {'voidAdjustments': face-credited}, **source)
        paid = 0
        dates = iter(sorted(receipts.items()))
        entry = next(dates, None)
        for cutoff in cutoffs:
            if void and void <= cutoff:
                break
            if issued > cutoff:
                continue
            while entry and entry[0] <= cutoff:
                paid += entry[1]
                entry = next(dates, None)
            balance = face-paid
            if balance <= 0:
                break
            amounts = {'outstanding': balance}
            if due and due.date() < cutoff:
                amounts['overdue'] = balance
            emit(cutoff, 'balance', uid, amounts, **source)


def cost_events(cur, start, end, emit):
    cur.execute("""SELECT m.id,m.kind,m.cost_cents,m.created_at,m.product_id,p.category,
                   i.number,m.service_id FROM stock_movements m
                   JOIN products p ON p.id=m.product_id
                   LEFT JOIN invoices i ON i.id=m.invoice_id
                   WHERE m.created_at >= %s AND m.created_at < %s
                   AND m.kind IN ('receive','issue','reverse') ORDER BY m.id""",
                (utc_start(start), utc_start(end+timedelta(days=1))))
    for mid, kind, amount, stamp, product, category, number, service in cur:
        values = {'purchases': amount} if kind == 'receive' else {
            'materials': amount if kind == 'issue' else -amount}
        emit(local_day(None, stamp), kind, mid, values, productId=product,
             productCategory=category, invoiceNumber=number, serviceId=service)
    cur.execute("""SELECT expense_id,category,amount_cents,incurred,paid FROM expense_finance_read
                   WHERE incurred BETWEEN %s AND %s OR paid BETWEEN %s AND %s ORDER BY expense_id""",
                (start,end,start,end))
    for eid, category, amount, incurred, paid in cur:
        emit(incurred, 'expense', eid, {'expenses': amount}, category=category)
        if paid:
            emit(paid, 'expensePayment', eid, {'expensePayments': amount}, category=category)
    cur.execute("""SELECT payroll_id,number,entry_type,amount_cents,attribution_date
                   FROM payroll_cost_read WHERE attribution_date BETWEEN %s AND %s ORDER BY entry_key""",
                (start,end))
    for pid, number, kind, amount, attributed in cur:
        emit(attributed, kind, pid, {'payroll': amount}, payrollNumber=number)
    cur.execute("""SELECT payroll_id,number,amount_cents,cash_date FROM payroll_cashflow_read
                   WHERE cash_date BETWEEN %s AND %s ORDER BY payroll_id""", (start,end))
    for pid, number, amount, paid in cur:
        emit(paid, 'payrollPayment', pid, {'payrollPayments': amount}, payrollNumber=number)

def report(conn, args, details=False):
    today = datetime.now(LOCAL).date()
    allowed = {'from','to'}
    if details:
        allowed.update(('metric','page','month','category','version'))
    if any(k not in allowed or len(args.getlist(k)) != 1 for k in args):
        abort(400)
    if ('from' in args) != ('to' in args):
        abort(400)
    start = day(args['from']) if 'from' in args else today.replace(day=1)
    end = day(args['to']) if 'to' in args else today
    if start > end or (end.year-start.year)*12+end.month-start.month >= 60:
        abort(400)
    windows = {a.isoformat()[:7]: (a,b) for a,b in periods(start,end)}
    metric, month, category = args.get('metric'), args.get('month'), args.get('category')
    page = args.get('page','1')
    if details:
        if metric not in BASE and metric not in FORMULAS:
            abort(400)
        if month is not None and month not in windows:
            abort(400)
        if category is not None and (metric != 'expenses' or not category or len(category)>64):
            abort(400)
        if not re.fullmatch('[1-9][0-9]{0,7}',page):
            abort(400)
    page = int(page)
    selected_end = windows[month][1] if month else end
    series = defaultdict(Counter)
    summary, categories = Counter(), Counter()
    rows = []
    row_count = amount = 0
    digest = sha256(f'v1:{start}:{end}'.encode())
    count = 0

    def emit(when, kind, key, values, **source):
        nonlocal count, row_count, amount
        if not start <= when <= end:
            return
        stamp = when.isoformat()
        period = stamp[:7]
        digest.update(json.dumps([stamp,kind,str(key),values,source],sort_keys=True).encode())
        series[period].update(values)
        if kind != 'balance' or when == end:
            summary.update(values)
        if kind != 'balance':
            count += 1
        if kind == 'expense':
            categories[source['category']] += values['expenses']
        if not details or (month and period != month):
            return
        if category and source.get('category') != category:
            return
        if metric in BALANCES and when != selected_end:
            return
        contribution = calculate(values)[metric]
        if contribution:
            row_count += 1
            amount += contribution
            # Retain only the newest rows needed for this page on the micro VM.
            row = (stamp,kind,str(key),row_count,contribution,source)
            if len(rows) < page*10:
                heappush(rows,row)
            elif row > rows[0]:
                heapreplace(rows,row)

    # Stream rows; no attachments, notes, names or invoice JSON enter the report.
    with conn.cursor(SSCursor) as cur:
        invoice_events(cur,end,[b for _,b in windows.values()],emit)
        cost_events(cur,start,end,emit)
    version = digest.hexdigest()
    common = {'from':start.isoformat(), 'to':end.isoformat(), 'asOf':today.isoformat(),
              'currency':'AUD', 'unit':'cent', 'timeZone':str(LOCAL), 'version':version,
              'includesPurchasePayments':False}
    if details:
        if 'version' in args and args['version'] != version:
            abort(409)
        pages = max(1,(row_count+9)//10)
        page = min(page,pages)
        items = [dict(date=d,source=k,sourceId=i,contributionCents=value,**data)
                 for d,k,i,_,value,data in sorted(rows,reverse=True)[(page-1)*10:]]
        if abs(amount)>9007199254740991:
            abort(422)
        return dict(common,metric=metric, month=month, category=category, totalCents=amount,
                    total=row_count, page=page, pages=pages, limit=10, items=items)
    return dict(common, eventCount=count, totals=totals(summary),
                months=[{'month':k,'from':a.isoformat(),'to':b.isoformat(),'totals':totals(series[k])}
                        for k,(a,b) in windows.items()],
                expenseCategories=[dict(category=k, amountCents=v)
                                   for k,v in sorted(categories.items(),key=lambda x:(-x[1],x[0]))])
