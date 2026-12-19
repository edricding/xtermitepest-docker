"""Admin-only employee payroll ledger. Amounts are AUD integer cents.

Payroll is independent from operating expenses and customer payments. Only actual
payments are cash flow; period-end attribution and reversal adjustments are
provided by the read-only views created in migrations 0017 and 0018.
"""
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import hashlib
import json
import re
import uuid
from zoneinfo import ZoneInfo

import pymysql
from flask import abort

import archive
import expenses
import audit


LOCAL = ZoneInfo('Australia/Adelaide')
MAX_CENTS = expenses.MAX_CENTS
PAGE_SIZE = 10
KINDS = ('salary', 'bonus')
STATUSES = ('unpaid', 'paid', 'reversed', 'voided')
ADDITIONS = ('overtime', 'bonus', 'commission', 'allowance')
PAYMENT_METHODS = ('cash', 'transfer')
AMOUNT_RE = r'[0-9]{1,8}(?:\.[0-9]{1,2})?'


def _utc_now():
    return datetime.now(ZoneInfo('UTC')).replace(tzinfo=None)


def _stamp(value):
    return value.isoformat() + 'Z' if value else None


def _day(value, label='date', required=True):
    if value is None:
        value = ''
    if not isinstance(value, str):
        abort(400)
    raw = value.strip()
    if not raw:
        if required:
            abort(400)
        return None
    if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', raw):
        abort(400)
    try:
        parsed = date.fromisoformat(raw)
    except ValueError:
        abort(400)
    if parsed.year < 1000 or parsed.isoformat() != raw:
        abort(400)
    return parsed


def _text(value, limit=200, required=False):
    if value is None:
        value = ''
    if not isinstance(value, str):
        abort(400)
    raw = value.strip()
    if (required and not raw) or len(raw) > limit:
        abort(400)
    return raw


def _amount(value, required=True, optional_zero=False):
    if value is None:
        value = ''
    if not isinstance(value, str):
        abort(400)
    raw = value.strip()
    if not raw:
        if required:
            abort(400)
        return None
    if not re.fullmatch(AMOUNT_RE, raw):
        abort(400)
    try:
        cents = int((Decimal(raw) * 100).to_integral_value())
    except (InvalidOperation, ValueError):
        abort(400)
    if optional_zero and cents == 0:
        return None
    if cents <= 0 or cents > MAX_CENTS:
        abort(400)
    return cents


def _hours(value):
    if not isinstance(value, str):
        abort(400)
    raw = value.strip()
    if not re.fullmatch(r'[0-9]{1,4}(?:\.[0-9]{1,2})?', raw):
        abort(400)
    try:
        parsed = Decimal(raw)
    except InvalidOperation:
        abort(400)
    if parsed <= 0 or parsed > Decimal('9999.99'):
        abort(400)
    return parsed


def _version(value):
    if not isinstance(value, str) or not re.fullmatch(r'[1-9][0-9]{0,9}', value.strip()):
        abort(400)
    return int(value.strip())


def _request_id(data):
    value = data.get('requestId', '')
    if not isinstance(value, str):
        abort(400)
    try:
        parsed = uuid.UUID(value)
    except (ValueError, AttributeError):
        abort(400)
    if str(parsed).lower() != value.lower():
        abort(400)
    return str(parsed)


def _page(value):
    if value is None or value == '':
        return 1
    if not isinstance(value, str) or not re.fullmatch(r'[1-9][0-9]{0,8}', value):
        abort(400)
    return int(value)


def _employee(cur, employee_id, require_active):
    if not isinstance(employee_id, str):
        abort(400)
    employee_id = employee_id.strip()
    if not employee_id or len(employee_id) > 64:
        abort(400)
    cur.execute("""SELECT id,employee_no,name,active,password_hash FROM users
        WHERE id=%s AND role IN ('admin','staff') FOR UPDATE""", (employee_id,))
    row = cur.fetchone()
    if not row or row[0] != employee_id:
        abort(400)
    if require_active and (not row[3] or not row[4]):
        abort(400)
    return dict(id=row[0], number=row[1] or '', name=row[2])


def _payroll_values(cur, data, existing=None, check_overlap=True, require_active=True):
    kind = data.get('kind')
    if kind not in KINDS:
        abort(400)
    start, end = _day(data.get('periodStart')), _day(data.get('periodEnd'))
    if end < start:
        abort(400)
    employee_id = _text(data.get('employeeId'), 64, True)
    same_employee = existing is not None and existing['employeeId'] == employee_id
    employee = _employee(cur, employee_id, require_active=require_active and not same_employee)
    notes = _text(data.get('notes', ''), 2000)
    exclude_id = int(existing['id']) if existing else 0
    if kind == 'bonus':
        if start != end:
            abort(400)
        for field in ('basicMethod', 'basicAmount', 'hours', 'hourlyRate',
                      'overtime', 'commission', 'allowance', 'deduction', 'other'):
            value = data.get(field, '')
            if value is not None and str(value).strip():
                abort(400)
        bonus = _amount(data.get('bonus'))
        if check_overlap:
            cur.execute("""SELECT id FROM payroll_records WHERE employee_id=%s AND kind='bonus'
                AND status IN ('unpaid','paid') AND period_start=%s AND id<>%s LIMIT 1 FOR UPDATE""",
                        (employee_id, start, exclude_id))
            if cur.fetchone():
                abort(409)
        items = [dict(kind='bonus', amount_cents=bonus, hours=None, rate_cents=None)]
    else:
        method = data.get('basicMethod')
        if method not in ('fixed', 'hourly'):
            abort(400)
        if method == 'fixed':
            amount = _amount(data.get('basicAmount'))
            if str(data.get('hours', '')).strip() or str(data.get('hourlyRate', '')).strip():
                abort(400)
            basic = dict(kind='basic', amount_cents=amount, hours=None, rate_cents=None)
        else:
            hours, rate_cents = _hours(data.get('hours')), _amount(data.get('hourlyRate'))
            if str(data.get('basicAmount', '')).strip():
                abort(400)
            amount = int((hours * Decimal(rate_cents)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
            if amount <= 0 or amount > MAX_CENTS:
                abort(400)
            basic = dict(kind='basic', amount_cents=amount, hours=hours, rate_cents=rate_cents)
        items = [basic]
        for field in ADDITIONS:
            cents = _amount(data.get(field, ''), required=False, optional_zero=True)
            if cents:
                items.append(dict(kind=field, amount_cents=cents, hours=None, rate_cents=None))
        deduction = _amount(data.get('deduction', ''), required=False, optional_zero=True)
        if deduction:
            items.append(dict(kind='deduction', amount_cents=-deduction, hours=None, rate_cents=None))
        other = _amount(data.get('other', ''), required=False, optional_zero=True)
        if other:
            items.append(dict(kind='other', amount_cents=other, hours=None, rate_cents=None))
        if check_overlap:
            cur.execute("""SELECT id FROM payroll_records WHERE employee_id=%s AND kind='salary'
                AND status IN ('unpaid','paid') AND id<>%s AND period_start<=%s AND period_end>=%s LIMIT 1 FOR UPDATE""",
                        (employee_id, exclude_id, end, start))
            if cur.fetchone():
                abort(409)
    payable = sum(item['amount_cents'] for item in items)
    if payable <= 0 or payable > MAX_CENTS:
        abort(400)
    return dict(kind=kind, period_start=start, period_end=end, employee_id=employee_id,
                employee_no=employee['number'], employee_name=employee['name'], notes=notes,
                items=items, payable_cents=payable)


def _fingerprint(values):
    payload = {
        'kind': values['kind'], 'periodStart': values['period_start'].isoformat(),
        'periodEnd': values['period_end'].isoformat(), 'employeeId': values['employee_id'],
        'notes': values['notes'], 'payableCents': values['payable_cents'],
        'items': [dict(kind=item['kind'], amountCents=item['amount_cents'],
                       hours=str(item['hours']) if item['hours'] is not None else None,
                       rateCents=item['rate_cents']) for item in values['items']]
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(',', ':')).encode('utf8')).digest()


def _insert_items(cur, payroll_id, items):
    cur.executemany("""INSERT INTO payroll_items(parent_id,line_no,kind,amount_cents,hours,rate_cents)
        VALUES(%s,%s,%s,%s,%s,%s)""",
                    [(payroll_id, n, item['kind'], item['amount_cents'], item['hours'], item['rate_cents'])
                     for n, item in enumerate(items, 1)])


PAYROLL_COLUMNS = (
    'id', 'number', 'kind', 'employee_id', 'employee_no', 'employee_name',
    'period_start', 'period_end', 'payable_cents', 'paid_cents', 'status', 'notes',
    'payment_date', 'paid_at', 'payment_method', 'payment_reference', 'paid_by', 'paid_by_name',
    'created_by', 'created_by_name', 'created_at', 'updated_by', 'updated_by_name', 'updated_at', 'version',
    'voided_at', 'voided_by', 'voided_by_name', 'void_reason',
    'reversed_at', 'reversed_by', 'reversed_by_name', 'reversed_reason',
    'voucher_key', 'voucher_name', 'voucher_mime', 'voucher_size', 'voucher_sha256'
)
PAYROLL_SELECT = """SELECT r.id,r.number,r.kind,r.employee_id,r.employee_no,r.employee_name,
    r.period_start,r.period_end,r.payable_cents,r.paid_cents,r.status,r.notes,
    r.payment_date,r.paid_at,r.payment_method,r.payment_reference,r.paid_by,pu.name,
    r.created_by,cu.name,r.created_at,r.updated_by,uu.name,r.updated_at,r.version,
    r.voided_at,r.voided_by,vu.name,r.void_reason,r.reversed_at,r.reversed_by,ru.name,r.reversed_reason,
    r.voucher_key,r.voucher_name,r.voucher_mime,r.voucher_size,r.voucher_sha256
    FROM payroll_records r
    LEFT JOIN users pu ON pu.id=r.paid_by
    LEFT JOIN users cu ON cu.id=r.created_by
    LEFT JOIN users uu ON uu.id=r.updated_by
    LEFT JOIN users vu ON vu.id=r.voided_by
    LEFT JOIN users ru ON ru.id=r.reversed_by
"""


def _person(uid, name):
    return {'id': uid, 'name': name or ''} if uid else None


def _items(cur, ids):
    result = {int(uid): [] for uid in ids}
    if not ids:
        return result
    marks = ','.join(['%s'] * len(ids))
    cur.execute("""SELECT parent_id,kind,amount_cents,hours,rate_cents FROM payroll_items
        WHERE parent_id IN (""" + marks + """) ORDER BY parent_id,line_no""", tuple(ids))
    for parent, kind, amount, hours, rate in cur.fetchall():
        result[int(parent)].append({'kind': kind, 'amountCents': int(amount),
                                    'hours': str(hours) if hours is not None else None,
                                    'hourlyRateCents': int(rate) if rate is not None else None})
    return result


def _records(cur, rows, include_items=True):
    item_map = _items(cur, [row[0] for row in rows]) if include_items else {}
    records = []
    for row in rows:
        d = dict(zip(PAYROLL_COLUMNS, row))
        item_map_list = item_map.get(int(row[0]), [])
        attachment = None
        if d['voucher_key']:
            attachment = {
                'name': d['voucher_name'] or '', 'mime': d['voucher_mime'] or '',
                'size': int(d['voucher_size'] or 0),
                'url': '/api/payroll/' + str(d['id']) + '/voucher',
                'downloadUrl': '/api/payroll/' + str(d['id']) + '/voucher?download=1'
            }
        reversed_by = _person(d['reversed_by'], d['reversed_by_name'])
        records.append({
            'id': str(d['id']), 'number': d['number'], 'kind': d['kind'],
            'employeeId': d['employee_id'], 'employeeNo': d['employee_no'] or '',
            'employeeName': d['employee_name'] or '',
            'periodStart': d['period_start'].isoformat(), 'periodEnd': d['period_end'].isoformat(),
            'items': item_map_list, 'payableCents': int(d['payable_cents'] or 0),
            'paidCents': int(d['paid_cents'] or 0), 'status': d['status'], 'notes': d['notes'] or '',
            'paymentDate': d['payment_date'].isoformat() if d['payment_date'] else None,
            'paidAt': _stamp(d['paid_at']), 'paymentMethod': d['payment_method'],
            'paymentReference': d['payment_reference'] or '',
            'paidBy': _person(d['paid_by'], d['paid_by_name']),
            'createdBy': _person(d['created_by'], d['created_by_name']),
            'createdAt': _stamp(d['created_at']),
            'updatedBy': _person(d['updated_by'], d['updated_by_name']),
            'updatedAt': _stamp(d['updated_at']), 'version': int(d['version'] or 0),
            'voidedAt': _stamp(d['voided_at']), 'voidedBy': _person(d['voided_by'], d['voided_by_name']),
            'voidReason': d['void_reason'] or '',
            'reversedAt': _stamp(d['reversed_at']), 'reversedBy': reversed_by,
            'reversedReason': d['reversed_reason'] or '',
            'reversal': ({'amountCents': -int(d['payable_cents'] or 0), 'reason': d['reversed_reason'] or '',
                          'by': reversed_by, 'at': _stamp(d['reversed_at'])}
                         if d['status'] == 'reversed' else None),
            'attachment': attachment
        })
    return records


def _one(cur, where, params=(), lock=False, include_items=True):
    cur.execute(PAYROLL_SELECT + where + (' FOR UPDATE' if lock else ''), params)
    rows = cur.fetchall()
    if not rows:
        abort(404)
    return _records(cur, rows, include_items)[0]


def get_record(cur, payroll_id, lock=False):
    return _one(cur, ' WHERE r.id=%s', (payroll_id,), lock=lock)

def audit_fields(item):
    return {'payroll_id':item['id'],'number':item['number'],'kind':item['kind'],
            'employee_id':item['employeeId'],'employee_name':item['employeeName'],'employee_no':item['employeeNo'],
            'period_start':item['periodStart'],'period_end':item['periodEnd'],
            'payable_cents':item['payableCents'],'paid_cents':item['paidCents'],'status':item['status'],
            'notes_recorded':bool(item['notes']),
            'items':[{'kind':part['kind'],'amount_cents':part['amountCents'],'hours':part.get('hours'),
                      'hourly_rate_cents':part.get('hourlyRateCents')} for part in item.get('items',[])],
            'payment_date':item.get('paymentDate'),'payment_method':item.get('paymentMethod'),
            'payment_reference_recorded':bool(item.get('paymentReference')),
            'voucher_present':item.get('attachment') is not None}

def audit_money(cents):
    return f"${cents/100:.2f}"


def _lock_state(cur, payroll_id):
    """Lock only the payroll row; joined display names must not widen the lock set."""
    cur.execute("""SELECT id,status,version,employee_id,employee_no,employee_name,payable_cents
        FROM payroll_records WHERE id=%s FOR UPDATE""", (payroll_id,))
    row = cur.fetchone()
    if not row:
        abort(404)
    return {'id': str(row[0]), 'status': row[1], 'version': int(row[2]),
            'employeeId': row[3], 'employeeNo': row[4] or '', 'employeeName': row[5] or '',
            'payableCents': int(row[6])}


def _statuses(args):
    raw = args.getlist('status') if hasattr(args, 'getlist') else [args.get('status', '')]
    values = []
    for item in raw:
        if not item:
            continue
        values.extend(part for part in str(item).split(',') if part)
    if not values:
        return list(STATUSES)
    if any(value not in STATUSES for value in values):
        abort(400)
    return [status for status in STATUSES if status in set(values)]


def list_records(cur, args):
    keyword = _text(args.get('q', ''), 160)
    start, end = _day(args.get('from'), required=False), _day(args.get('to'), required=False)
    if start and end and start > end:
        abort(400)
    employee = _text(args.get('employee', ''), 64)
    statuses = _statuses(args)
    page = _page(args.get('page', '1'))
    clauses, params = [], []
    if keyword:
        clauses.append("""(LOCATE(%s,r.employee_name)>0 OR LOCATE(%s,r.employee_no)>0
            OR LOCATE(%s,r.number)>0)""")
        params.extend([keyword] * 3)
    if start:
        clauses.append('r.period_end>=%s')
        params.append(start)
    if end:
        clauses.append('r.period_start<=%s')
        params.append(end)
    if employee:
        clauses.append('r.employee_id=%s')
        params.append(employee)
    clauses.append('r.status IN (' + ','.join(['%s'] * len(statuses)) + ')')
    all_params = params + statuses
    where = ' WHERE ' + ' AND '.join('(' + item + ')' for item in clauses)
    cur.execute('SELECT COUNT(*) FROM payroll_records r' + where, tuple(all_params))
    total = int(cur.fetchone()[0])
    pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    page = min(page, pages)
    cur.execute(PAYROLL_SELECT + where + ' ORDER BY r.period_end DESC,r.id DESC LIMIT %s OFFSET %s',
                tuple(all_params + [PAGE_SIZE, (page - 1) * PAGE_SIZE]))
    items = _records(cur, cur.fetchall())
    active = [status for status in statuses if status in ('paid', 'unpaid')]
    if active:
        totals_clauses = clauses[:-1] + ['r.status IN (' + ','.join(['%s'] * len(active)) + ')']
        totals_params = params + active
        cur.execute("""SELECT
            COALESCE(SUM(CASE WHEN r.status='paid' THEN r.paid_cents ELSE 0 END),0),
            COALESCE(SUM(CASE WHEN r.status='unpaid' THEN r.payable_cents ELSE 0 END),0)
            FROM payroll_records r WHERE """ + ' AND '.join('(' + item + ')' for item in totals_clauses),
                    tuple(totals_params))
        paid_cents, outstanding_cents = cur.fetchone()
    else:
        paid_cents, outstanding_cents = 0, 0
    paid_cents, outstanding_cents = int(paid_cents), int(outstanding_cents)
    cur.execute("""SELECT r.employee_id,r.employee_no,r.employee_name FROM payroll_records r
        JOIN (SELECT employee_id,MAX(id) latest FROM payroll_records GROUP BY employee_id) x ON x.latest=r.id
        ORDER BY r.employee_name,r.employee_id""")
    employees = [dict(id=i, employeeNo=no or '', employeeName=name or '') for i, no, name in cur.fetchall()]
    return {'items': items, 'page': page, 'pages': pages, 'total': total, 'limit': PAGE_SIZE,
            'totals': {'totalCents': paid_cents + outstanding_cents,
                       'paidCents': paid_cents, 'outstandingCents': outstanding_cents},
            'employees': employees,
            'scope': {'periodFilter': 'overlap', 'totalsStatuses': ['paid', 'unpaid']}}


def _number(cur):
    month = datetime.now(LOCAL).strftime('%Y%m')
    key = 'payroll-' + month
    cur.execute("""INSERT INTO sequences(name,last_number) VALUES(%s,1)
        ON DUPLICATE KEY UPDATE last_number=last_number+1""", (key,))
    cur.execute('SELECT last_number FROM sequences WHERE name=%s', (key,))
    value = int(cur.fetchone()[0])
    return 'PAY-' + month + '-' + str(value).zfill(4)


def create_record(cur, conn, actor, data):
    request_id = _request_id(data)
    target_employee = _text(data.get('employeeId'), 64, True)
    # Serialize per employee before checking the idempotency key again. A concurrent
    # identical retry waits for the first transaction to commit, then returns that
    # record instead of mistaking it for an overlapping new salary.
    _employee(cur, target_employee, require_active=False)
    cur.execute('SELECT id,request_hash FROM payroll_records WHERE created_by=%s AND request_key=%s',
                (actor, request_id))
    prior = cur.fetchone()
    values = _payroll_values(cur, data, check_overlap=not bool(prior), require_active=not bool(prior))
    fingerprint = _fingerprint(values)
    if prior:
        if prior[1] != fingerprint:
            abort(409)
        return get_record(cur, prior[0]), False
    number = _number(cur)
    try:
        cur.execute("""INSERT INTO payroll_records(number,kind,employee_id,employee_no,employee_name,
            period_start,period_end,payable_cents,paid_cents,status,notes,created_by,updated_by,
            created_at,updated_at,version,request_key,request_hash)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,0,'unpaid',%s,%s,%s,UTC_TIMESTAMP(),UTC_TIMESTAMP(),1,%s,%s)""",
                    (number, values['kind'], values['employee_id'], values['employee_no'],
                     values['employee_name'], values['period_start'], values['period_end'],
                     values['payable_cents'], values['notes'], actor, actor, request_id, fingerprint))
    except pymysql.err.IntegrityError as error:
        if not error.args or error.args[0] != 1062:
            raise
        conn.rollback()
        cur.execute('SELECT id,request_hash FROM payroll_records WHERE created_by=%s AND request_key=%s',
                    (actor, request_id))
        prior = cur.fetchone()
        if not prior or prior[1] != fingerprint:
            abort(409)
        return get_record(cur, prior[0]), False
    payroll_id = cur.lastrowid
    _insert_items(cur, payroll_id, values['items'])
    result=get_record(cur,payroll_id)
    audit.record(cur,actor,'payroll','created','payroll',str(payroll_id),result['number'],
                 f"Created payroll {result['number']} for {result['employeeName']} · {audit_money(result['payableCents'])}",
                 f"创建工资记录 {result['number']}（{result['employeeName']}）· {audit_money(result['payableCents'])}",
                 after=audit_fields(result))
    return result, True


def update_record(cur, actor, payroll_id, data):
    target_employee = _text(data.get('employeeId'), 64, True)
    _employee(cur, target_employee, require_active=False)
    current = _lock_state(cur, payroll_id)
    before_record=get_record(cur,payroll_id)
    if current['status'] != 'unpaid':
        abort(409)
    if _version(data.get('version')) != current['version']:
        abort(409)
    values = _payroll_values(cur, data, existing=current)
    if values['employee_id'] != current['employeeId']:
        employee_no, employee_name = values['employee_no'], values['employee_name']
    else:
        employee_no, employee_name = current['employeeNo'], current['employeeName']
    cur.execute("""UPDATE payroll_records SET kind=%s,employee_id=%s,employee_no=%s,employee_name=%s,
        period_start=%s,period_end=%s,payable_cents=%s,notes=%s,updated_by=%s,
        updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=%s""",
                (values['kind'], values['employee_id'], employee_no, employee_name,
                 values['period_start'], values['period_end'], values['payable_cents'],
                 values['notes'], actor, payroll_id))
    cur.execute('DELETE FROM payroll_items WHERE parent_id=%s', (payroll_id,))
    _insert_items(cur, payroll_id, values['items'])
    updated=get_record(cur,payroll_id)
    before_fields,after_fields=audit_fields(before_record),audit_fields(updated)
    if before_record['notes']!=updated['notes']:
        after_fields['notes_changed']=True
    audit.record(cur,actor,'payroll','updated','payroll',str(payroll_id),updated['number'],
                 f"Updated payroll {updated['number']} · {audit_money(updated['payableCents'])}",
                 f"修改工资记录 {updated['number']} · {audit_money(updated['payableCents'])}",
                 before=before_fields,after=after_fields)
    return updated


def void_record(cur, actor, payroll_id, data):
    current = _lock_state(cur, payroll_id)
    before_record=get_record(cur,payroll_id)
    if current['status'] != 'unpaid':
        abort(409)
    if _version(data.get('version')) != current['version']:
        abort(409)
    reason = _text(data.get('reason'), 500, True)
    cur.execute("""UPDATE payroll_records SET status='voided',voided_at=UTC_TIMESTAMP(),voided_by=%s,
        void_reason=%s,updated_by=%s,updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=%s""",
                (actor, reason, actor, payroll_id))
    updated=get_record(cur,payroll_id)
    audit.record(cur,actor,'payroll','voided','payroll',str(payroll_id),updated['number'],
                 f"Voided payroll {updated['number']}",f"作废工资记录 {updated['number']}",
                 before=audit_fields(before_record),after=audit_fields(updated),reason=reason)
    return updated


def pay_record(cur, actor, payroll_id, data, voucher):
    current = _lock_state(cur, payroll_id)
    before_record=get_record(cur,payroll_id)
    if current['status'] != 'unpaid':
        abort(409)
    if _version(data.get('version')) != current['version']:
        abort(409)
    pay_date = _day(data.get('paymentDate'))
    today = datetime.now(LOCAL).date()
    if pay_date > today:
        abort(400)
    method = data.get('method')
    if method not in PAYMENT_METHODS:
        abort(400)
    reference = _text(data.get('reference', ''), 160)
    voucher_key = voucher_name = voucher_mime = voucher_size = voucher_digest = None
    if voucher:
        voucher_key = 'payroll/%s/%s/%s.%s' % (pay_date.strftime('%Y/%m'), payroll_id,
                                                uuid.uuid4().hex, voucher['ext'])
        try:
            archive.put(voucher_key, voucher['data'], voucher['mime'])
        except Exception:
            raise expenses.ReceiptStorageError() from None
        voucher_name, voucher_mime = voucher['name'], voucher['mime']
        voucher_size, voucher_digest = voucher['size'], voucher['digest']
    cur.execute("""UPDATE payroll_records SET status='paid',paid_cents=payable_cents,
        paid_at=UTC_TIMESTAMP(),paid_by=%s,payment_date=%s,payment_method=%s,payment_reference=%s,
        voucher_key=%s,voucher_name=%s,voucher_mime=%s,voucher_size=%s,voucher_sha256=%s,
        updated_by=%s,updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=%s""",
                (actor, pay_date, method, reference, voucher_key, voucher_name, voucher_mime,
                 voucher_size, voucher_digest, actor, payroll_id))
    updated=get_record(cur,payroll_id)
    audit.record(cur,actor,'payroll','paid','payroll',str(payroll_id),updated['number'],
                 f"Paid payroll {updated['number']} to {updated['employeeName']} · {audit_money(updated['payableCents'])}",
                 f"确认支付工资 {updated['number']}（{updated['employeeName']}）· {audit_money(updated['payableCents'])}",
                 before=audit_fields(before_record),after=audit_fields(updated))
    return updated


def reverse_record(cur, actor, payroll_id, data):
    current = _lock_state(cur, payroll_id)
    before_record=get_record(cur,payroll_id)
    if current['status'] != 'paid':
        abort(409)
    if _version(data.get('version')) != current['version']:
        abort(409)
    reason = _text(data.get('reason'), 500, True)
    cur.execute("""INSERT INTO payroll_adjustments(payroll_id,amount_cents,reason,actor,created_at)
        VALUES(%s,%s,%s,%s,UTC_TIMESTAMP())""", (payroll_id, -current['payableCents'], reason, actor))
    cur.execute("""UPDATE payroll_records SET status='reversed',reversed_at=UTC_TIMESTAMP(),reversed_by=%s,
        reversed_reason=%s,updated_by=%s,updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=%s""",
                (actor, reason, actor, payroll_id))
    updated=get_record(cur,payroll_id)
    after_fields=audit_fields(updated)
    after_fields['adjustment_amount_cents']=-before_record['payableCents']
    audit.record(cur,actor,'payroll','reversed','payroll',str(payroll_id),updated['number'],
                 f"Reversed payroll {updated['number']} · adjustment {audit_money(-before_record['payableCents'])}",
                 f"冲销工资记录 {updated['number']} · 调整 {audit_money(-before_record['payableCents'])}",
                 before=audit_fields(before_record),after=after_fields,reason=reason)
    return updated


def voucher(cur, payroll_id):
    cur.execute("""SELECT voucher_key,voucher_name,voucher_mime,voucher_size,voucher_sha256
        FROM payroll_records WHERE id=%s""", (payroll_id,))
    row = cur.fetchone()
    if not row or not row[0]:
        abort(404)
    return dict(zip(('key', 'name', 'mime', 'size', 'checksum'), row))
