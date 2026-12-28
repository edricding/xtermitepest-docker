"""Admin-only operating expenses. Amounts are AUD integer cents.

Dates are calendar dates in the Adelaide business calendar and are supplied as
YYYY-MM-DD. Attachments are private bytes in the existing archive service;
no client filename or path is ever used as an object key.
"""
import hashlib
import io
import json
import re
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation

import pymysql
import audit
from flask import abort
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, NameObject

import archive


CATEGORIES = ('fuel', 'travel', 'advertising', 'office', 'repairs', 'insurance', 'other')
STATUSES = ('all', 'unpaid', 'paid', 'voided')
PAGE_SIZE = 10
MAX_CENTS = 9_999_999_999
MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_REQUEST_BYTES = 12 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
MAX_PDF_PAGES = 100
FORBIDDEN_PDF_NAMES = {
    '/JavaScript', '/Launch', '/GoToR', '/GoToE', '/SubmitForm', '/ImportData',
    '/RichMedia', '/EmbeddedFile', '/XFA', '/Movie', '/Sound', '/Rendition'
}


class ReceiptStorageError(RuntimeError):
    pass


def _utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso_timestamp(value):
    return value.isoformat() + 'Z' if value else None


def _date(value, required=False):
    if value is None:
        value = ''
    if not isinstance(value, str):
        abort(400)
    value = value.strip()
    if not value:
        if required:
            abort(400)
        return None
    if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
        abort(400)
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        abort(400)
    if parsed.year < 1000 or parsed.isoformat() != value:
        abort(400)
    return parsed


def money_cents(value):
    if not isinstance(value, str):
        abort(400)
    raw = value.strip()
    if not re.fullmatch(r'[0-9]{1,8}(?:\.[0-9]{1,2})?', raw):
        abort(400)
    try:
        cents = int((Decimal(raw) * 100).to_integral_value())
    except (InvalidOperation, ValueError):
        abort(400)
    if cents <= 0 or cents > MAX_CENTS:
        abort(400)
    return cents


def _text(value, limit, required=False):
    if value is None:
        value = ''
    if not isinstance(value, str):
        abort(400)
    value = value.strip()
    if (required and not value) or len(value) > limit:
        abort(400)
    return value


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


def _version(value):
    if not isinstance(value, str) or not re.fullmatch(r'[1-9][0-9]{0,9}', value.strip()):
        abort(400)
    return int(value.strip())


def _page(value):
    if value is None or value == '':
        return 1
    if not isinstance(value, str) or not re.fullmatch(r'[1-9][0-9]{0,8}', value):
        abort(400)
    return int(value)


def validate_fields(cur, data):
    category = data.get('category')
    if not isinstance(category, str) or category not in CATEGORIES:
        abort(400)
    amount_cents = money_cents(data.get('amount'))
    incurred = _date(data.get('incurred'), required=True)
    paid = _date(data.get('paid'))
    employee_id = _text(data.get('employeeId', ''), 64) or None
    service_id = _text(data.get('serviceId', ''), 64) or None
    notes = _text(data.get('notes', ''), 2000)
    if employee_id:
        cur.execute("""SELECT 1 FROM users WHERE id=%s AND role IN ('admin','staff')
                       AND password_hash IS NOT NULL""", (employee_id,))
        if not cur.fetchone():
            abort(400)
    if service_id:
        cur.execute('SELECT 1 FROM services WHERE id=%s', (service_id,))
        if not cur.fetchone():
            abort(400)
    return dict(category=category, amount_cents=amount_cents, incurred=incurred, paid=paid,
                employee_id=employee_id, service_id=service_id, notes=notes)


class _UnsafePdf(Exception):
    pass


def _destination(dest, refs):
    from pypdf.generic import NullObject, NumberObject, FloatObject
    if not isinstance(dest, ArrayObject) or len(dest) < 2:
        return False
    page, mode, *args = dest
    sizes = {'/Fit':0, '/FitB':0, '/FitH':1, '/FitV':1, '/FitBH':1,
             '/FitBV':1, '/XYZ':3, '/FitR':4}
    return (isinstance(page, IndirectObject) and (page.idnum, page.generation) in refs
            and isinstance(mode, NameObject) and sizes.get(mode) == len(args)
            and all(isinstance(x, (NullObject, NumberObject, FloatObject)) for x in args))


def _walk_pdf(value, seen, depth=0, refs=None):
    if depth > 80:
        raise _UnsafePdf()
    if isinstance(value, IndirectObject):
        key = (getattr(value, 'idnum', None), getattr(value, 'generation', None))
        if key in seen:
            return
        seen.add(key)
        value = value.get_object()
    if isinstance(value, NameObject) and str(value) in FORBIDDEN_PDF_NAMES:
        raise _UnsafePdf()
    if isinstance(value, DictionaryObject):
        for key, child in value.items():
            name = str(key)
            if refs and name == '/OpenAction' and _destination(child, refs):
                continue
            if name in ('/AcroForm', '/OpenAction', '/AA', '/JS', '/EmbeddedFiles', '/Collection'):
                raise _UnsafePdf()
            if isinstance(child, NameObject) and str(child) in FORBIDDEN_PDF_NAMES:
                raise _UnsafePdf()
            if isinstance(child, (DictionaryObject, ArrayObject, IndirectObject)):
                _walk_pdf(child, seen, depth + 1)
    elif isinstance(value, ArrayObject):
        for child in value:
            if isinstance(child, (DictionaryObject, ArrayObject, IndirectObject)):
                _walk_pdf(child, seen, depth + 1)
            elif isinstance(child, NameObject) and str(child) in FORBIDDEN_PDF_NAMES:
                raise _UnsafePdf()


def _pdf_is_safe(data):
    return pdf_problem(data) is None


def pdf_problem(data, *, final_upload=False):
    try:
        reader = PdfReader(io.BytesIO(data), strict=True)
        if reader.is_encrypted:
            return 'encrypted'
        pages = reader.pages
        if not len(pages):
            return 'empty'
        if len(pages) > MAX_PDF_PAGES:
            return 'pages'
        refs = {(p.indirect_reference.idnum, p.indirect_reference.generation)
                for p in pages} if final_upload else None
        seen = set()
        _walk_pdf(reader.trailer.get('/Root'), seen, refs=refs)
        for page in pages:
            _walk_pdf(page, seen)
    except _UnsafePdf:
        return 'restricted'
    except Exception:
        return 'invalid'


def _clean_filename(filename, ext):
    base = (filename or '').replace('\\', '/').rsplit('/', 1)[-1]
    base = ''.join(ch for ch in base if ch.isprintable() and ch not in '\x00\r\n').strip()
    if not base:
        base = 'receipt.' + ext
    if len(base) > 200:
        base = base[:max(1, 200 - len(ext) - 1)].rstrip('. ') + '.' + ext
    return base


def read_receipt(upload):
    """Read and validate one optional receipt before any database mutation."""
    if not upload or not getattr(upload, 'filename', ''):
        return None
    filename = upload.filename.replace('\\', '/').rsplit('/', 1)[-1]
    extension = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''
    data = upload.stream.read(MAX_FILE_BYTES + 1)
    if not data:
        abort(400)
    if len(data) > MAX_FILE_BYTES:
        abort(413)
    digest = hashlib.sha256(data).digest()
    if extension == 'pdf':
        if not data.startswith(b'%PDF-') or not _pdf_is_safe(data):
            abort(400)
        mime, canonical, allowed_ext = 'application/pdf', 'pdf', {'pdf'}
    else:
        try:
            image = Image.open(io.BytesIO(data), formats=['JPEG', 'PNG', 'WEBP'])
            image_format = image.format
            if image.width * image.height > MAX_IMAGE_PIXELS:
                abort(413)
            image.verify()
            # verify() alone does not decode JPEG pixels.
            with Image.open(io.BytesIO(data), formats=[image_format]) as decoded:
                decoded.load()
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
            abort(400)
        types = {
            'JPEG': ('image/jpeg', 'jpg', {'jpg', 'jpeg'}),
            'PNG': ('image/png', 'png', {'png'}),
            'WEBP': ('image/webp', 'webp', {'webp'})
        }
        if image_format not in types:
            abort(400)
        mime, canonical, allowed_ext = types[image_format]
    if extension not in allowed_ext:
        abort(400)
    return dict(data=data, name=_clean_filename(filename, canonical), ext=canonical, mime=mime,
                size=len(data), sha256=hashlib.sha256(data).hexdigest(), digest=digest)


def _fingerprint(values, receipt):
    payload = {key: (value.isoformat() if isinstance(value, date) else value)
               for key, value in values.items()}
    if receipt:
        payload.update(receiptName=receipt['name'], receiptMime=receipt['mime'],
                       receiptSize=receipt['size'], receiptSha256=receipt['sha256'])
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False, sort_keys=True,
                                     separators=(',', ':')).encode('utf8')).hexdigest()


EXPENSE_COLUMNS = (
    'id', 'category', 'amount_cents', 'incurred', 'paid', 'notes',
    'employee_id', 'employee_name', 'service_id', 'service_code',
    'attachment_key', 'attachment_name', 'attachment_mime', 'attachment_size',
    'created_by', 'created_by_name', 'created_at',
    'updated_by', 'updated_by_name', 'updated_at',
    'voided_by', 'voided_by_name', 'voided_at', 'void_reason', 'version'
)
EXPENSE_SELECT = """SELECT e.id,e.category,e.amount_cents,e.incurred,e.paid,e.notes,
    e.employee_id,emp.name,e.service_id,s.code,
    e.attachment_key,e.attachment_name,e.attachment_mime,e.attachment_size,
    e.created_by,cu.name,e.created_at,e.updated_by,uu.name,e.updated_at,
    e.voided_by,vu.name,e.voided_at,e.void_reason,e.version
    FROM expenses e
    LEFT JOIN users emp ON emp.id=e.employee_id
    LEFT JOIN services s ON s.id=e.service_id
    LEFT JOIN users cu ON cu.id=e.created_by
    LEFT JOIN users uu ON uu.id=e.updated_by
    LEFT JOIN users vu ON vu.id=e.voided_by
"""


def _person(uid, name):
    return {'id': uid, 'name': name or ''} if uid else None


def record(row):
    data = dict(zip(EXPENSE_COLUMNS, row))
    expense_id = str(data['id'])
    attachment = None
    if data['attachment_key']:
        attachment = {
            'name': data['attachment_name'] or '', 'mime': data['attachment_mime'] or '',
            'size': int(data['attachment_size'] or 0),
            'url': '/api/expenses/' + expense_id + '/attachment',
            'downloadUrl': '/api/expenses/' + expense_id + '/attachment?download=1'
        }
    return {
        'id': expense_id,
        'category': data['category'] or '',
        'amountCents': int(data['amount_cents'] or 0),
        'incurred': data['incurred'].isoformat() if data['incurred'] else '',
        'paid': data['paid'].isoformat() if data['paid'] else None,
        'status': 'voided' if data['voided_at'] else ('paid' if data['paid'] else 'unpaid'),
        'notes': data['notes'] or '',
        'employeeId': data['employee_id'],
        'employeeName': data['employee_name'] or '',
        'serviceId': data['service_id'],
        'serviceCode': data['service_code'] or '',
        'attachment': attachment,
        'createdBy': _person(data['created_by'], data['created_by_name']),
        'createdAt': _iso_timestamp(data['created_at']),
        'updatedBy': _person(data['updated_by'], data['updated_by_name']),
        'updatedAt': _iso_timestamp(data['updated_at']),
        'voidedBy': _person(data['voided_by'], data['voided_by_name']),
        'voidedAt': _iso_timestamp(data['voided_at']),
        'voidReason': data['void_reason'] or '',
        'version': int(data['version'] or 0)
    }, data

def audit_fields(item):
    return {'expense_id':item['id'],'category':item['category'],'amount_cents':item['amountCents'],
            'incurred':item['incurred'],'paid':item['paid'],'status':item['status'],
            'employee_id':item['employeeId'],'employee_name':item['employeeName'],
            'service_id':item['serviceId'],'service_code':item['serviceCode'],
            'notes_recorded':bool(item['notes']),'attachment_present':item['attachment'] is not None}

def audit_money(cents):
    return f"${cents/100:.2f}"


def _row(cur, expense_id, lock=False):
    cur.execute(EXPENSE_SELECT + ' WHERE e.id=%s' + (' FOR UPDATE' if lock else ''), (expense_id,))
    row = cur.fetchone()
    if not row:
        abort(404)
    return row


def get_expense(cur, expense_id, lock=False):
    return record(_row(cur, expense_id, lock))[0]


def _query_args(args):
    keyword = (args.get('q') or '').strip()
    if len(keyword) > 200:
        abort(400)
    start = _date(args.get('from'))
    end = _date(args.get('to'))
    if start and end and start > end:
        abort(400)
    category = (args.get('category') or '').strip()
    if category and category not in CATEGORIES:
        abort(400)
    status = (args.get('status') or 'all').strip()
    if status not in STATUSES:
        abort(400)
    employee = (args.get('employee') or '').strip()
    if len(employee) > 64:
        abort(400)
    return keyword, start, end, category, status, employee, _page(args.get('page'))


def list_expenses(cur, args):
    keyword, start, end, category, status, employee, page = _query_args(args)
    joins = """ FROM expenses e
        LEFT JOIN users emp ON emp.id=e.employee_id
        LEFT JOIN services s ON s.id=e.service_id
    """
    conditions = []
    params = []
    if keyword:
        fields = ["COALESCE(e.notes,'')", "COALESCE(emp.name,'')", "COALESCE(s.code,'')",
                  "COALESCE(e.attachment_name,'')", "CAST(e.id AS CHAR)"]
        conditions.append('(' + ' OR '.join('LOCATE(%s,' + field + ')>0' for field in fields) + ')')
        params.extend([keyword] * len(fields))
    if start:
        conditions.append('e.incurred>=%s')
        params.append(start)
    if end:
        conditions.append('e.incurred<=%s')
        params.append(end)
    if category:
        conditions.append('e.category=%s')
        params.append(category)
    if status == 'voided':
        conditions.append('e.voided_at IS NOT NULL')
    elif status == 'paid':
        conditions.append('e.voided_at IS NULL AND e.paid IS NOT NULL')
    elif status == 'unpaid':
        conditions.append('e.voided_at IS NULL AND e.paid IS NULL')
    if employee:
        conditions.append('e.employee_id=%s')
        params.append(employee)
    where = ' WHERE ' + ' AND '.join('(' + item + ')' for item in conditions) if conditions else ''
    cur.execute('SELECT COUNT(*)' + joins + where, tuple(params))
    total = int(cur.fetchone()[0])
    pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    offset = (page - 1) * PAGE_SIZE
    cur.execute(EXPENSE_SELECT + where + ' ORDER BY e.incurred DESC,e.id DESC LIMIT %s OFFSET %s',
                tuple(params + [PAGE_SIZE, offset]))
    items = [record(row)[0] for row in cur.fetchall()]
    total_where = ' WHERE ' + ' AND '.join('(' + item + ')' for item in conditions + ['e.voided_at IS NULL'])
    cur.execute("""SELECT COUNT(*),COALESCE(SUM(e.amount_cents),0),
        COALESCE(SUM(CASE WHEN e.paid IS NOT NULL THEN e.amount_cents ELSE 0 END),0),
        COALESCE(SUM(CASE WHEN e.paid IS NULL THEN e.amount_cents ELSE 0 END),0)""" + joins + total_where,
        tuple(params))
    count, total_cents, paid_cents, unpaid_cents = cur.fetchone()
    return {
        'items': items, 'page': page, 'pages': pages, 'total': total, 'limit': PAGE_SIZE,
        'totals': {'count': int(count), 'totalCents': int(total_cents),
                   'paidCents': int(paid_cents), 'unpaidCents': int(unpaid_cents)},
        'scope': {'dateField': 'incurred', 'from': start.isoformat() if start else None,
                  'to': end.isoformat() if end else None, 'totalsExcludeVoided': True}
    }


def _insert_attachment(cur, expense_id, incurred, receipt):
    key = 'expenses/%s/%s/%s.%s' % (incurred.strftime('%Y/%m'), expense_id,
                                     uuid.uuid4().hex, receipt['ext'])
    try:
        archive.put(key, receipt['data'], receipt['mime'])
    except Exception:
        raise ReceiptStorageError() from None
    cur.execute("""UPDATE expenses SET attachment_key=%s,attachment_name=%s,attachment_mime=%s,
        attachment_size=%s,attachment_sha256=%s WHERE id=%s""",
                (key, receipt['name'], receipt['mime'], receipt['size'], receipt['digest'], expense_id))
    return key


def create_expense(cur, conn, actor, data, receipt):
    values = validate_fields(cur, data)
    request_id = _request_id(data)
    fingerprint = _fingerprint(values, receipt)
    cur.execute('SELECT id,request_hash FROM expenses WHERE created_by=%s AND request_key=%s',
                (actor, request_id))
    previous = cur.fetchone()
    if previous:
        if previous[1] != fingerprint:
            abort(409)
        return get_expense(cur, previous[0]), False
    try:
        cur.execute("""INSERT INTO expenses(category,employee_id,service_id,amount_cents,incurred,paid,notes,
            created_by,updated_by,created_at,updated_at,version,request_key,request_hash)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(),UTC_TIMESTAMP(),1,%s,%s)""",
                    (values['category'], values['employee_id'], values['service_id'], values['amount_cents'],
                     values['incurred'], values['paid'], values['notes'], actor, actor, request_id, fingerprint))
    except pymysql.err.IntegrityError as error:
        if not error.args or error.args[0] != 1062:
            raise
        conn.rollback()
        cur.execute('SELECT id,request_hash FROM expenses WHERE created_by=%s AND request_key=%s',
                    (actor, request_id))
        previous = cur.fetchone()
        if not previous or previous[1] != fingerprint:
            abort(409)
        return get_expense(cur, previous[0]), False
    expense_id = cur.lastrowid
    if receipt:
        _insert_attachment(cur, expense_id, values['incurred'], receipt)
    result=get_expense(cur,expense_id)
    audit.record(cur,actor,'expenses','created','expense',str(expense_id),result['category'],
                 f"Created {result['category']} expense for {audit_money(result['amountCents'])}",
                 f"新增{result['category']}支出 {audit_money(result['amountCents'])}",
                 after=audit_fields(result))
    return result, True


def update_expense(cur, actor, expense_id, data, receipt):
    current, raw = record(_row(cur, expense_id, lock=True))
    if current['status'] == 'voided':
        abort(409)
    if _version(data.get('version')) != current['version']:
        abort(409)
    values = validate_fields(cur, data)
    remove = data.get('removeReceipt', '')
    if remove not in ('', '0', '1'):
        abort(400)
    remove = remove == '1'
    if remove and receipt:
        abort(400)
    if receipt:
        _insert_attachment(cur, expense_id, values['incurred'], receipt)
    elif remove:
        cur.execute("""UPDATE expenses SET attachment_key=NULL,attachment_name=NULL,attachment_mime=NULL,
            attachment_size=NULL,attachment_sha256=NULL WHERE id=%s""", (expense_id,))
    cur.execute("""UPDATE expenses SET category=%s,employee_id=%s,service_id=%s,amount_cents=%s,
        incurred=%s,paid=%s,notes=%s,updated_by=%s,updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=%s""",
                (values['category'], values['employee_id'], values['service_id'], values['amount_cents'],
                 values['incurred'], values['paid'], values['notes'], actor, expense_id))
    updated=get_expense(cur,expense_id)
    before_fields,after_fields=audit_fields(current),audit_fields(updated)
    if raw['notes']!=updated['notes']:
        after_fields['notes_changed']=True
    if receipt or remove:
        after_fields['attachment_changed']=True
    audit.record(cur,actor,'expenses','updated','expense',str(expense_id),updated['category'],
                 f"Updated expense {audit_money(updated['amountCents'])}",f"修改支出 {audit_money(updated['amountCents'])}",
                 before=before_fields,after=after_fields)
    return updated


def void_expense(cur, actor, expense_id, data):
    current, _ = record(_row(cur, expense_id, lock=True))
    if current['status'] == 'voided':
        abort(409)
    if _version(data.get('version')) != current['version']:
        abort(409)
    reason = _text(data.get('reason'), 500, required=True)
    cur.execute("""UPDATE expenses SET voided_at=UTC_TIMESTAMP(),voided_by=%s,void_reason=%s,
        updated_by=%s,updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=%s""",
                (actor, reason, actor, expense_id))
    updated=get_expense(cur,expense_id)
    audit.record(cur,actor,'expenses','voided','expense',str(expense_id),updated['category'],
                 f"Voided expense {audit_money(updated['amountCents'])}",f"作废支出 {audit_money(updated['amountCents'])}",
                 before=audit_fields(current),after=audit_fields(updated),reason=reason)
    return updated


def attachment(cur, expense_id):
    cur.execute("""SELECT attachment_key,attachment_name,attachment_mime,attachment_size,attachment_sha256
        FROM expenses WHERE id=%s""", (expense_id,))
    row = cur.fetchone()
    if not row or not row[0]:
        abort(404)
    return dict(zip(('key', 'name', 'mime', 'size', 'checksum'), row))
