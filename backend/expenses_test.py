"""Isolated CI tests for admin-only operating expenses and private receipts."""
import hashlib
import io
import os
import tempfile
import threading
import uuid
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from pypdf import PdfWriter
from pypdf.actions import JavaScript

from xtapi import app, db

if os.environ.get('XT_ENV') != 'ci':
    raise SystemExit('Expense integration tests only run with XT_ENV=ci')

password = os.environ['DEV_PASSWORD']
run = uuid.uuid4().hex[:8]
base_marker = 'expense-suite-' + run


def ok(response, expected):
    if response.status_code != expected:
        raise AssertionError(f'{response.request.method} {response.request.path}: '
                             f'expected {expected}, got {response.status_code}: '
                             f'{response.get_data(as_text=True)[:400]}')
    return response


def login(address, current_password):
    client = app.test_client()
    ok(client.post('/api/login', json=dict(email=address, password=current_password)), 204)
    return client


def count_rows(where='1=1', params=()):
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM expenses WHERE ' + where, params)
        return int(cur.fetchone()[0])


def db_row(expense_id):
    with db() as conn, conn.cursor() as cur:
        cur.execute("""SELECT id,category,employee_id,service_id,amount_cents,incurred,paid,notes,
            created_by,updated_by,created_at,updated_at,version,voided_at,voided_by,void_reason,request_key,
            attachment_key,attachment_name,attachment_mime,attachment_size,attachment_sha256
            FROM expenses WHERE id=%s""", (expense_id,))
        return cur.fetchone()


def payload(marker, **overrides):
    data = dict(category='fuel', amount='20.25', incurred='2026-01-20', paid='',
                employeeId='', serviceId='', notes=marker)
    data.update({key: str(value) for key, value in overrides.items()})
    return data


def create(client, data, receipt=None):
    body = dict(data)
    body.setdefault('requestId', str(uuid.uuid4()))
    if receipt:
        body['receipt'] = (io.BytesIO(receipt['data']), receipt['name'], receipt.get('mime', 'application/octet-stream'))
    return client.post('/api/expenses', data=body, content_type='multipart/form-data')


def update(client, expense_id, data, version, receipt=None, remove=False):
    body = dict(data)
    body['version'] = str(version)
    if remove:
        body['removeReceipt'] = '1'
    if receipt:
        body['receipt'] = (io.BytesIO(receipt['data']), receipt['name'], receipt.get('mime', 'application/octet-stream'))
    return client.put('/api/expenses/' + str(expense_id), data=body, content_type='multipart/form-data')


def void(client, expense_id, version, reason='Entered twice by mistake'):
    return client.post('/api/expenses/' + str(expense_id) + '/void',
                       json=dict(version=str(version), reason=reason))


def image_bytes(fmt='PNG'):
    buffer = io.BytesIO()
    Image.new('RGB', (80, 60), '#f4b25a').save(buffer, fmt)
    return buffer.getvalue()


def pdf_bytes(javascript=False, attachment=False):
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=140)
    if javascript:
        writer.add_open_action(JavaScript('app.alert(1)'))
    if attachment:
        writer.add_attachment('evil.txt', 'not allowed')
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def main():
    original_archive = os.environ.get('XT_ARCHIVE_DIR')
    with tempfile.TemporaryDirectory(prefix='xt-expenses-') as archive_root:
        os.environ['XT_ARCHIVE_DIR'] = archive_root
        try:
            admin = login('admin@example.invalid', password)
            admin_b = login('admin@example.invalid', password)
            staff = login('staff@example.invalid', password + '2')
            other = login('other@example.invalid', password)
            staff_id = staff.get('/api/directory').json['me']
            other_id = other.get('/api/directory').json['me']
            services = admin.get('/api/services').json
            service = services[0]
            ledger_before = admin.get('/api/ledger').json
            assert count_rows() == 0, 'fresh expense fixture must not be auto-filled by stock, payroll or invoices'

            # Core acceptance: paid/unpaid totals, marking paid, permanent void and history.
            marker = base_marker + '-core'
            first_payload = payload(marker + '-first', category='fuel', amount='100.10',
                                    incurred='2026-01-15', paid='2026-01-16', employeeId=staff_id,
                                    serviceId=service['id'])
            first = ok(create(admin, first_payload), 201).json
            second_payload = payload(marker + '-second', category='travel', amount='20.25',
                                     incurred='2026-01-20', employeeId=other_id)
            second = ok(create(admin, second_payload), 201).json
            assert first['amountCents'] == 10010 and first['status'] == 'paid' and first['paid'] == '2026-01-16'
            assert first['employeeName'] and first['serviceCode'] == service['code']
            assert first['createdBy']['id'] == 'admin' and first['updatedBy']['id'] == 'admin'
            assert first['version'] == 1 and first['createdAt'].endswith('Z') and first['updatedAt'].endswith('Z')
            assert second['amountCents'] == 2025 and second['status'] == 'unpaid' and second['paid'] is None
            listing = ok(admin.get('/api/expenses', query_string=dict(q=marker)), 200).json
            assert listing['total'] == 2 and listing['limit'] == 10 and listing['page'] == 1
            assert {k: listing['totals'][k] for k in ('count', 'totalCents', 'paidCents', 'unpaidCents')} == dict(
                count=2, totalCents=12035, paidCents=10010, unpaidCents=2025)
            assert listing['scope'] == {'dateField': 'incurred', 'from': None, 'to': None, 'totalsExcludeVoided': True}
            marked = ok(update(admin, second['id'], {**second_payload, 'paid': '2026-01-22'}, 1), 200).json
            assert marked['status'] == 'paid' and marked['paid'] == '2026-01-22' and marked['version'] == 2
            assert marked['updatedBy']['id'] == 'admin'
            listing = ok(admin.get('/api/expenses', query_string=dict(q=marker)), 200).json
            assert listing['totals']['totalCents'] == 12035 and listing['totals']['paidCents'] == 12035 and listing['totals']['unpaidCents'] == 0
            ok(void(admin, first['id'], 1, 'Duplicate test invoice'), 204)
            listing = ok(admin.get('/api/expenses', query_string=dict(q=marker)), 200).json
            assert listing['total'] == 2 and [item['id'] for item in listing['items']] == [second['id'], first['id']]
            assert listing['totals'] == {'count': 1, 'totalCents': 2025, 'paidCents': 2025, 'unpaidCents': 0}
            voided = ok(admin.get('/api/expenses', query_string=dict(q=marker, status='voided')), 200).json
            assert [item['id'] for item in voided['items']] == [first['id']]
            assert voided['totals'] == {'count': 0, 'totalCents': 0, 'paidCents': 0, 'unpaidCents': 0}
            detail = ok(admin.get('/api/expenses/' + first['id']), 200).json
            assert detail['status'] == 'voided' and detail['voidReason'] == 'Duplicate test invoice'
            assert detail['voidedBy']['id'] == 'admin' and detail['voidedAt'].endswith('Z') and detail['version'] == 2
            ok(void(admin, first['id'], 2), 409)
            ok(void(admin, first['id'], 1), 409)
            ok(update(admin, first['id'], first_payload, 2), 409)
            paid_filter = ok(admin.get('/api/expenses', query_string=dict(q=marker, status='paid')), 200).json
            assert [item['id'] for item in paid_filter['items']] == [second['id']]
            assert paid_filter['totals'] == listing['totals']

            # Amount/date/category/link validation, including decimal boundary and forbidden zero/negative/3dp.
            marker_invalid = base_marker + '-invalid'
            baseline = count_rows()
            duplicate = payload(marker_invalid)
            duplicate.update(requestId=str(uuid.uuid4()), receipt=[
                (io.BytesIO(image_bytes()), 'one.png'), (io.BytesIO(image_bytes()), 'two.png')])
            ok(admin.post('/api/expenses', data=duplicate), 400)
            ok(create(admin, payload(marker_invalid),
                      {'name': 'incomplete.jpg', 'data': image_bytes('JPEG')[:-12]}), 400)
            bad_amounts = ['0', '0.00', '-0.01', '-1', '1.234', '100000000.00', '99999999.999', 'abc', '', '1e2', '.50', '1.']
            for value in bad_amounts:
                ok(create(admin, payload(marker_invalid, amount=value)), 400)
            for value in ['', '2026-02-30', '2026-13-01', '18/12/2026', '2026-2-3', '0000-01-01', '0999-12-31']:
                ok(create(admin, payload(marker_invalid, incurred=value)), 400)
            for value in ['2026-02-30', 'tomorrow', '9999-99-99']:
                ok(create(admin, payload(marker_invalid, paid=value)), 400)
            for value in ['', 'Fuel', 'salary', 'fuel ']:
                ok(create(admin, payload(marker_invalid, category=value)), 400)
            for key, value in [('employeeId', 'missing-employee'), ('employeeId', 'customer-account'),
                               ('serviceId', '00000000-0000-0000-0000-000000000000'), ('serviceId', 'x' * 65)]:
                ok(create(admin, payload(marker_invalid, **{key: value})), 400)
            ok(create(admin, payload(marker_invalid, notes='x' * 2001)), 400)
            ok(create(admin, {**payload(marker_invalid), 'requestId': 'not-a-uuid'}), 400)
            assert count_rows() == baseline
            maximum = ok(create(admin, payload(marker_invalid, amount='99999999.99', incurred='2025-12-31')), 201).json
            minimum = ok(create(admin, payload(marker_invalid, amount='0.01', incurred='2025-12-31')), 201).json
            assert maximum['amountCents'] == 9999999999 and minimum['amountCents'] == 1
            ok(void(admin, maximum['id'], 1), 204)
            ok(void(admin, minimum['id'], 1), 204)

            # Replayed create is idempotent; mismatched reuse is a conflict, not an overwrite.
            replay_marker = base_marker + '-replay'
            replay_id = str(uuid.uuid4())
            replay_payload = payload(replay_marker, amount='11.10', incurred='2026-02-02')
            barrier = threading.Barrier(2)
            replay_results = []
            def replay_worker(client):
                barrier.wait()
                response = client.post('/api/expenses', data={**replay_payload, 'requestId': replay_id},
                                       content_type='multipart/form-data')
                replay_results.append((response.status_code, response.get_json().get('id') if response.status_code in (200, 201) else None))
            threads = [threading.Thread(target=replay_worker, args=(client,)) for client in (admin, admin_b)]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            assert sorted(status for status, _ in replay_results) == [200, 201], replay_results
            assert len({identity for _, identity in replay_results}) == 1 and count_rows('notes=%s', (replay_marker,)) == 1
            replay_expense_id = replay_results[0][1]
            ok(admin.post('/api/expenses', data={**payload(replay_marker, amount='12.10', incurred='2026-02-02'),
                                                'requestId': replay_id}, content_type='multipart/form-data'), 409)
            assert count_rows('notes=%s', (replay_marker,)) == 1

            # Two concurrent editors: stale version gets 409 and cannot overwrite newer values.
            race_payload = payload(base_marker + '-edit', amount='50.00', incurred='2026-02-03', paid='')
            raced = ok(create(admin, race_payload), 201).json
            version_one = raced['version']
            first_edit = ok(update(admin, raced['id'], {**race_payload, 'amount': '50.10'}, version_one), 200).json
            assert first_edit['version'] == 2 and first_edit['amountCents'] == 5010
            stale = ok(update(admin_b, raced['id'], {**race_payload, 'amount': '99.99'}, version_one), 409)
            assert stale.status_code == 409
            still = ok(admin.get('/api/expenses/' + raced['id']), 200).json
            assert still['amountCents'] == 5010 and still['version'] == 2 and still['updatedBy']['id'] == 'admin'
            revised = ok(update(admin_b, raced['id'], {**race_payload, 'amount': '60.00'}, 2), 200).json
            assert revised['version'] == 3 and revised['amountCents'] == 6000 and revised['updatedBy']['id'] == 'admin'

            # Concurrent void requests: exactly one wins, history remains a single voided row.
            void_race = ok(create(admin, payload(base_marker + '-void-race', amount='9.99')), 201).json
            barrier = threading.Barrier(2)
            void_results = []
            def void_worker(client):
                barrier.wait()
                response = client.post('/api/expenses/' + void_race['id'] + '/void',
                                       json=dict(version='1', reason='Concurrent duplicate void'))
                void_results.append(response.status_code)
            threads = [threading.Thread(target=void_worker, args=(client,)) for client in (admin, admin_b)]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            assert sorted(void_results) == [204, 409], void_results
            assert ok(admin.get('/api/expenses/' + void_race['id']), 200).json['status'] == 'voided'
            assert count_rows('notes=%s', (base_marker + '-void-race',)) == 1

            # Private images and PDF: real content, extension consistency, random keys, auth and download headers.
            png = image_bytes('PNG')
            jpg = image_bytes('JPEG')
            pdf = pdf_bytes()
            attachment_payload = payload(base_marker + '-receipt', category='office', amount='12.30', incurred='2025-11-30')
            attached = ok(create(admin, attachment_payload, dict(name='Office Receipt.PNG', data=png, mime='image/png')), 201).json
            attachment_id = attached['id']
            assert attached['attachment']['name'] == 'Office Receipt.PNG' and attached['attachment']['mime'] == 'image/png'
            assert attached['attachment']['size'] == len(png)
            assert attached['attachment']['url'] == '/api/expenses/' + attachment_id + '/attachment'
            raw = ok(admin.get('/api/expenses/' + attachment_id), 200)
            assert b'expenses/2025/11' not in raw.data and b'attachment_key' not in raw.data and png not in raw.data
            stored = db_row(attachment_id)
            key = stored[17]
            assert key.startswith('expenses/2025/11/' + attachment_id + '/') and key.endswith('.png')
            assert len(key.rsplit('/', 1)[-1].split('.')[0]) == 32
            assert stored[18] == 'Office Receipt.PNG' and stored[19] == 'image/png' and stored[20] == len(png)
            assert bytes(stored[21]) == hashlib.sha256(png).digest() and Path(archive_root, key).read_bytes() == png
            inline = ok(admin.get('/api/expenses/' + attachment_id + '/attachment'), 200)
            assert inline.data == png and inline.mimetype == 'image/png'
            assert inline.headers['Cache-Control'] == 'private, no-store' and inline.headers['X-Content-Type-Options'] == 'nosniff'
            assert inline.headers['Content-Disposition'].startswith('inline;')
            download = ok(admin.get('/api/expenses/' + attachment_id + '/attachment?download=1'), 200)
            assert download.data == png and download.headers['Content-Disposition'].startswith('attachment;')
            assert ok(admin_b.get('/api/expenses/' + attachment_id + '/attachment'), 200).data == png
            assert ok(app.test_client().get('/api/expenses/' + attachment_id + '/attachment'), 401).status_code == 401
            for employee in (staff, other):
                for url in ('/api/expenses', '/api/expenses/' + attachment_id,
                            '/api/expenses/' + attachment_id + '/attachment'):
                    response = ok(employee.get(url), 403)
                    assert png not in response.data and b'expenses/2025/11' not in response.data
                ok(employee.post('/api/expenses', data=payload('forbidden', requestId=str(uuid.uuid4())),
                                 content_type='multipart/form-data'), 403)
                ok(employee.put('/api/expenses/' + attachment_id, data={**attachment_payload, 'version': '1'},
                                content_type='multipart/form-data'), 403)
                ok(employee.post('/api/expenses/' + attachment_id + '/void', json=dict(version='1', reason='x')), 403)
            assert ok(app.test_client().get('/uploads/' + key), 404).status_code == 404

            second_file = ok(update(admin, attachment_id, attachment_payload, 1,
                                    dict(name='second.jpg', data=jpg, mime='image/jpeg')), 200).json
            assert second_file['version'] == 2 and second_file['attachment']['mime'] == 'image/jpeg'
            second_row = db_row(attachment_id)
            assert second_row[17] != key and second_row[17].endswith('.jpg') and Path(archive_root, key).exists()
            ok(admin.get('/api/expenses/' + attachment_id + '/attachment'), 200).data == jpg
            pdf_attached = ok(update(admin, attachment_id, {**attachment_payload, 'amount': '13.30'}, 2,
                                     dict(name='vendor.PDF', data=pdf, mime='application/pdf')), 200).json
            assert pdf_attached['version'] == 3 and pdf_attached['attachment']['mime'] == 'application/pdf'
            assert db_row(attachment_id)[17].endswith('.pdf')
            pdf_response = ok(admin.get('/api/expenses/' + attachment_id + '/attachment'), 200)
            assert pdf_response.data == pdf and pdf_response.mimetype == 'application/pdf'
            assert ok(admin.get('/api/expenses/' + attachment_id + '/attachment?download=1'), 200).data == pdf
            removed = ok(update(admin, attachment_id, {**attachment_payload, 'amount': '13.30'}, 3, remove=True), 200).json
            assert removed['version'] == 4 and removed['attachment'] is None and db_row(attachment_id)[17] is None
            ok(admin.get('/api/expenses/' + attachment_id + '/attachment'), 404)

            # Spoofed type, active PDF content and oversized uploads are rejected with no DB record.
            invalid_attachment_baseline = count_rows()
            bad_files = [
                dict(name='fake.png', data=b'MZ\x90\x00 not an image'),
                dict(name='fake.pdf', data=b'%PDF-1.7\\nnot a parsed document'),
                dict(name='wrong.pdf', data=png),
                dict(name='wrong.png', data=pdf),
                dict(name='script.pdf', data=pdf_bytes(javascript=True)),
                dict(name='embedded.pdf', data=pdf_bytes(attachment=True)),
                dict(name='no-extension', data=png),
            ]
            for bad in bad_files:
                ok(create(admin, payload(base_marker + '-bad-file'), bad), 400)
            assert count_rows() == invalid_attachment_baseline
            before_stale = ok(admin.get('/api/expenses/' + attachment_id), 200).json
            ok(update(admin, attachment_id, attachment_payload, before_stale['version'],
                      dict(name='script.pdf', data=pdf_bytes(javascript=True))), 400)
            oversized = b'%PDF-1.7\n' + b'0' * (10 * 1024 * 1024)
            ok(create(admin, payload(base_marker + '-oversized'), dict(name='large.pdf', data=oversized)), 413)
            ok(update(admin, attachment_id, attachment_payload, before_stale['version'],
                      dict(name='large.pdf', data=oversized)), 413)
            after_failed_uploads = ok(admin.get('/api/expenses/' + attachment_id), 200).json
            assert after_failed_uploads['version'] == before_stale['version'] == 4
            assert after_failed_uploads['attachment'] is None and after_failed_uploads['amountCents'] == 1330

            # Storage failures return a contained 503 and roll back create/update without fake receipt metadata.
            with patch('archive.put', side_effect=OSError('simulated private storage outage')):
                failed_create = create(admin, payload(base_marker + '-storage-down'),
                                       dict(name='receipt.png', data=png))
                assert ok(failed_create, 503).json == {'error': 'receipt_upload_failed'}
                assert b'simulated private storage outage' not in failed_create.data
                assert count_rows('notes=%s', (base_marker + '-storage-down',)) == 0
                failed_update = update(admin, attachment_id, {**attachment_payload, 'amount': '777.77'}, 4,
                                       dict(name='receipt.png', data=png))
                assert ok(failed_update, 503).json == {'error': 'receipt_upload_failed'}
            after_storage_failure = ok(admin.get('/api/expenses/' + attachment_id), 200).json
            assert after_storage_failure['version'] == 4 and after_storage_failure['amountCents'] == 1330
            assert after_storage_failure['attachment'] is None and after_storage_failure['notes'] == attachment_payload['notes']

            # More than one page, cross-month dates and all server-side filters/totals.
            page_marker = base_marker + '-pages-'
            fixtures = []
            categories = ['fuel', 'travel', 'advertising', 'office', 'repairs', 'insurance', 'other']
            for index in range(23):
                incurred = date(2026, 1 + index % 3, 1 + (index * 2) % 27)
                if index < 2: incurred = date(2026, 2, 15)
                cents = (index + 1) * 137 + index * 11
                paired = index % 4 in (0, 1)
                paid = (incurred + timedelta(days=1)).isoformat() if paired else ''
                employee = staff_id if index % 3 == 0 else other_id if index % 3 == 1 else ''
                service_id = service['id'] if index % 5 == 0 else ''
                data = payload(page_marker + str(index), category=categories[index % 7],
                               amount=f'{cents // 100}.{cents % 100:02d}', incurred=incurred.isoformat(),
                               paid=paid, employeeId=employee, serviceId=service_id)
                created = ok(create(admin, data), 201).json
                fixtures.append(dict(id=created['id'], numeric_id=int(created['id']), cents=cents,
                                     incurred=incurred.isoformat(), paid=bool(paid),
                                     category=data['category'], employee=data['employeeId'], voided=False))
                if index in (5, 17):
                    ok(void(admin, created['id'], 1, 'Historical test void'), 204)
                    fixtures[-1]['voided'] = True

            def expected(filters):
                rows = list(fixtures)
                if filters.get('category'):
                    rows = [row for row in rows if row['category'] == filters['category']]
                if filters.get('employee'):
                    rows = [row for row in rows if row['employee'] == filters['employee']]
                if filters.get('from'):
                    rows = [row for row in rows if row['incurred'] >= filters['from']]
                if filters.get('to'):
                    rows = [row for row in rows if row['incurred'] <= filters['to']]
                status = filters.get('status', 'all')
                if status == 'paid':
                    rows = [row for row in rows if not row['voided'] and row['paid']]
                elif status == 'unpaid':
                    rows = [row for row in rows if not row['voided'] and not row['paid']]
                elif status == 'voided':
                    rows = [row for row in rows if row['voided']]
                active = [row for row in rows if not row['voided']]
                return {
                    'ids': [row['id'] for row in sorted(rows, key=lambda row: (row['incurred'], row['numeric_id']), reverse=True)],
                    'totals': {'count': len(active), 'totalCents': sum(row['cents'] for row in active),
                               'paidCents': sum(row['cents'] for row in active if row['paid']),
                               'unpaidCents': sum(row['cents'] for row in active if not row['paid'])}
                }

            for page in (1, 2, 3):
                response = ok(admin.get('/api/expenses', query_string=dict(q=page_marker, page=str(page))), 200).json
                calculation = expected({})
                assert response['page'] == page and response['pages'] == 3 and response['total'] == 23 and response['limit'] == 10
                assert [item['id'] for item in response['items']] == calculation['ids'][(page - 1) * 10:page * 10]
                assert response['totals'] == calculation['totals']
            page_one = admin.get('/api/expenses', query_string=dict(q=page_marker, page='1')).json
            page_two = admin.get('/api/expenses', query_string=dict(q=page_marker, page='2')).json
            assert page_one['totals'] == page_two['totals']
            beyond = ok(admin.get('/api/expenses', query_string=dict(q=page_marker, page='99')), 200).json
            assert beyond['items'] == [] and beyond['total'] == 23 and beyond['totals'] == page_one['totals']
            filter_cases = [
                dict(status='paid'), dict(status='unpaid'), dict(status='voided'),
                dict(category='fuel'), dict(employee=staff_id), {'from': '2026-02-01', 'to': '2026-02-28'},
                {'status': 'paid', 'category': 'travel', 'from': '2026-01-01', 'to': '2026-03-31'},
                dict(status='unpaid', employee=other_id, category='advertising')
            ]
            for case in filter_cases:
                params = dict(q=page_marker, **case)
                response = ok(admin.get('/api/expenses', query_string=params), 200).json
                calculation = expected(case)
                assert response['totals'] == calculation['totals'], (case, response['totals'], calculation['totals'])
                assert [item['id'] for item in response['items']] == calculation['ids'][:10], case
                assert response['total'] == len(calculation['ids'])
            assert ok(admin.get('/api/expenses', query_string=dict(q=page_marker, status='voided')), 200).json['totals'] == {
                'count': 0, 'totalCents': 0, 'paidCents': 0, 'unpaidCents': 0}
            for bad_query in [{'from': 'bad'}, {'to': '2026-02-30'}, {'from': '2026-03-02', 'to': '2026-03-01'},
                              dict(category='salary'), dict(status='nonsense'), dict(page='0'), dict(page='x')]:
                ok(admin.get('/api/expenses', query_string={**bad_query, 'q': page_marker}), 400)
            empty = ok(admin.get('/api/expenses', query_string=dict(q=base_marker + '-no-such-suffix')), 200).json
            assert empty['items'] == [] and empty['total'] == 0 and empty['pages'] == 1
            assert empty['totals'] == {'count': 0, 'totalCents': 0, 'paidCents': 0, 'unpaidCents': 0}

            # Independent SQL reconciliation, including the read-only contract view for future finance stats.
            with db() as conn, conn.cursor() as cur:
                cur.execute("""SELECT COUNT(*),COALESCE(SUM(amount_cents),0),
                    COALESCE(SUM(CASE WHEN paid IS NOT NULL THEN amount_cents ELSE 0 END),0),
                    COALESCE(SUM(CASE WHEN paid IS NULL THEN amount_cents ELSE 0 END),0)
                    FROM expenses WHERE notes LIKE %s AND voided_at IS NULL""", (page_marker + '%',))
                sql_totals = cur.fetchone()
                assert dict(zip(('count', 'totalCents', 'paidCents', 'unpaidCents'), sql_totals)) == page_one['totals']
                cur.execute("""SELECT COUNT(*),COALESCE(SUM(v.amount_cents),0)
                    FROM expense_finance_read v JOIN expenses e ON e.id=v.expense_id
                    WHERE e.notes LIKE %s""", (page_marker + '%',))
                assert cur.fetchone() == (page_one['totals']['count'], page_one['totals']['totalCents'])
                cur.execute("""SELECT COUNT(*) FROM expense_finance_read v JOIN expenses e ON e.id=v.expense_id
                    WHERE e.notes LIKE %s AND e.voided_at IS NOT NULL""", (page_marker + '%',))
                assert cur.fetchone()[0] == 0

            # Expense writes must not touch inventory, invoices or payments.
            ledger_after = admin.get('/api/ledger').json
            for key in ('inventory', 'movements', 'bills', 'nextInvoice'):
                assert ledger_after[key] == ledger_before[key], 'expense writes changed ' + key
            print(f'PASS expense integration tests ({run}): money/date/relations, totals and paid state, permanent void, '
                  'idempotent replay, concurrent edit/void, private image/PDF validation and removal, '
                  'upload rollback, server filters/pagination/SQL reconciliation, role guards and finance view')
        finally:
            if original_archive is None:
                os.environ.pop('XT_ARCHIVE_DIR', None)
            else:
                os.environ['XT_ARCHIVE_DIR'] = original_archive


if __name__ == '__main__':
    main()
