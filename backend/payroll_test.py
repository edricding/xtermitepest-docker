"""Isolated CI tests for admin-only payroll, corrections and private vouchers."""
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
    raise SystemExit('Payroll integration tests only run with XT_ENV=ci')

password = os.environ['DEV_PASSWORD']
run = uuid.uuid4().hex[:8]
marker = 'payroll-suite-' + run


def ok(response, expected):
    if response.status_code != expected:
        raise AssertionError(f'{response.request.method} {response.request.path}: expected {expected}, '
                             f'got {response.status_code}: {response.get_data(as_text=True)[:500]}')
    return response


def login(address, current_password):
    client = app.test_client()
    ok(client.post('/api/login', json=dict(email=address, password=current_password)), 204)
    return client


def money(value):
    text = f'{value:.2f}'
    return text


def salary(employee_id, start, end, basic='100.00', method='fixed', hours='', rate='', notes='', **extra):
    data = dict(kind='salary', employeeId=employee_id, periodStart=start, periodEnd=end,
                basicMethod=method, basicAmount=basic if method == 'fixed' else '',
                hours=hours, hourlyRate=rate, overtime='', bonus='', commission='', allowance='',
                deduction='', other='', notes=notes)
    data.update(extra)
    return data


def bonus(employee_id, day, amount, notes=''):
    return dict(kind='bonus', employeeId=employee_id, periodStart=day, periodEnd=day,
                basicMethod='', basicAmount='', hours='', hourlyRate='', overtime='',
                bonus=amount, commission='', allowance='', deduction='', other='', notes=notes)


def create_pay(client, data, request_id=None):
    body = dict(data)
    body['requestId'] = request_id or str(uuid.uuid4())
    return client.post('/api/payroll', json=body)


def update_pay(client, payroll_id, data, version):
    body = dict(data)
    body['version'] = str(version)
    return client.put('/api/payroll/' + str(payroll_id), json=body)


def pay(client, payroll_id, version, payment_date, method='transfer', reference='', voucher=None, extra=None):
    data = dict(version=str(version), paymentDate=payment_date, method=method, reference=reference)
    if extra:
        data.update(extra)
    if voucher:
        data['voucher'] = (io.BytesIO(voucher['data']), voucher['name'], voucher.get('mime', 'application/octet-stream'))
    return client.post('/api/payroll/' + str(payroll_id) + '/pay', data=data,
                       content_type='multipart/form-data')


def action(client, payroll_id, operation, version, reason='Correction reason'):
    return client.post('/api/payroll/' + str(payroll_id) + '/' + operation,
                       json=dict(version=str(version), reason=reason))


def detail(client, payroll_id):
    return ok(client.get('/api/payroll/' + str(payroll_id)), 200).json


def listing(client, **params):
    return ok(client.get('/api/payroll', query_string=params), 200).json


def image_bytes(fmt='PNG'):
    buffer = io.BytesIO()
    Image.new('RGB', (96, 72), '#f0a23c').save(buffer, fmt)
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


def db_counts():
    with db() as conn, conn.cursor() as cur:
        result = {}
        for table in ('payroll_records', 'payroll_items', 'payroll_adjustments', 'expenses', 'payments',
                      'invoices', 'products', 'stock_movements'):
            cur.execute('SELECT COUNT(*) FROM ' + table)
            result[table] = int(cur.fetchone()[0])
        return result


def payroll_row(payroll_id):
    with db() as conn, conn.cursor() as cur:
        cur.execute("""SELECT id,number,kind,employee_id,employee_no,employee_name,status,payable_cents,
            paid_cents,payment_date,payment_method,payment_reference,voucher_key,voucher_name,voucher_mime,
            voucher_size,voucher_sha256,version FROM payroll_records WHERE id=%s""", (payroll_id,))
        return cur.fetchone()


def raw_user(user_id):
    with db() as conn, conn.cursor() as cur:
        cur.execute('SELECT id,employee_no,name FROM users WHERE id=%s', (user_id,))
        return cur.fetchone()


def main():
    original_archive = os.environ.get('XT_ARCHIVE_DIR')
    with tempfile.TemporaryDirectory(prefix='xt-payroll-') as archive_root:
        os.environ['XT_ARCHIVE_DIR'] = archive_root
        try:
            admin = login('admin@example.invalid', password)
            admin_b = login('admin@example.invalid', password)
            employee_a = login('staff@example.invalid', password + '2')
            employee_b = login('other@example.invalid', password)
            directory = admin.get('/api/directory').json
            staff = next(account for account in directory['accounts'] if account['name'] == 'Test')
            other = next(account for account in directory['accounts'] if account['name'] == 'Other')
            admin_account = next(account for account in directory['accounts'] if account['role'] == 'admin')
            staff_id, other_id, admin_id = staff['id'], other['id'], admin_account['id']
            before_data = db_counts()
            assert before_data['payroll_records'] == 0 and before_data['payroll_items'] == 0
            ledger_before = admin.get('/api/ledger').json
            empty = listing(admin)
            assert empty['total'] == 0 and empty['pages'] == 1 and empty['items'] == []
            assert empty['totals'] == {'totalCents': 0, 'paidCents': 0, 'outstandingCents': 0}
            assert empty['employees'] == []

            # Two employees, different custom periods and both pay methods with exact integer-cent calculation.
            fields_a = salary(staff_id, '2026-11-05', '2026-11-30', basic='2000.00', notes=marker + ' a1',
                              overtime='100.00', bonus='50.00', commission='20.00', allowance='30.00',
                              deduction='15.00', other='5.00')
            request_a = str(uuid.uuid4())
            response = ok(create_pay(admin, fields_a, request_a), 201)
            first_a = response.json
            assert first_a['payableCents'] == 219000 and first_a['status'] == 'unpaid'
            assert first_a['paidCents'] == 0 and first_a['version'] == 1
            assert first_a['number'].startswith('PAY-') and len(first_a['number'].split('-')) == 3
            assert first_a['employeeId'] == staff_id and first_a['employeeNo'] == raw_user(staff_id)[1]
            assert first_a['employeeName'] == 'Test'
            assert first_a['createdBy']['id'] == 'admin' and first_a['updatedBy']['id'] == 'admin'
            assert first_a['createdAt'].endswith('Z') and first_a['updatedAt'].endswith('Z')
            assert first_a['periodStart'] == '2026-11-05' and first_a['periodEnd'] == '2026-11-30'
            assert [(item['kind'], item['amountCents']) for item in first_a['items']] == [
                ('basic', 200000), ('overtime', 10000), ('bonus', 5000), ('commission', 2000),
                ('allowance', 3000), ('deduction', -1500), ('other', 500)]
            assert first_a['items'][0]['hours'] is None and sum(item['amountCents'] for item in first_a['items']) == 219000
            replay = ok(create_pay(admin, fields_a, request_a), 200).json
            assert replay['id'] == first_a['id'] and db_counts()['payroll_records'] == 1
            changed_replay = dict(fields_a, basicAmount='2001.00')
            ok(create_pay(admin, changed_replay, request_a), 409)
            assert db_counts()['payroll_records'] == 1

            fields_b = salary(other_id, '2026-11-01', '2026-11-14', method='hourly', hours='7.25',
                               rate='20.05', notes=marker + ' b1 hourly')
            first_b = ok(create_pay(admin, fields_b), 201).json
            assert first_b['payableCents'] == 14536 and first_b['items'][0] == {
                'kind': 'basic', 'amountCents': 14536, 'hours': '7.25', 'hourlyRateCents': 2005}
            b_round = ok(create_pay(admin, salary(other_id, '2026-12-01', '2026-12-15', method='hourly',
                                                  hours='1.33', rate='20.05', notes=marker + ' b2 rounding')), 201).json
            assert b_round['payableCents'] == 2667, '1.33 * 2005 cents must round half up to 2667'
            admin_draft = ok(create_pay(admin, salary(admin_id, '2026-12-01', '2026-12-15', basic='1000.00',
                                                        notes=marker + ' admin payee')), 201).json
            assert admin_draft['employeeId'] == 'admin' and admin_draft['employeeNo'] == raw_user('admin')[1]
            assert admin_draft['payableCents'] == 100000 and admin_draft['status'] == 'unpaid'
            ok(create_pay(admin, salary('ADMIN', '2025-01-01', '2025-01-10')), 400)
            ok(pay(admin, admin_draft['id'], 1, '2026-12-16', extra={'method':['cash','transfer']}), 400)
            assert detail(admin, admin_draft['id'])['status'] == 'unpaid'
            summary = listing(admin)
            assert summary['total'] == 4 and summary['totals'] == {
                'totalCents': 219000 + 14536 + 2667 + 100000, 'paidCents': 0,
                'outstandingCents': 219000 + 14536 + 2667 + 100000}

            # Invalid amount/date/period/employee/component inputs never write a row.
            baseline = db_counts()['payroll_records']
            for bad in ('0', '0.00', '-1', '1.234', '100000000.00', 'abc', '1e2', '.50'):
                ok(create_pay(admin, salary(staff_id, '2026-10-01', '2026-10-02', basic=bad)), 400)
            for data in (
                salary(staff_id, 'bad-date', '2026-10-02'), salary(staff_id, '2026-10-02', '2026-10-01'),
                salary(staff_id, '2026-02-30', '2026-02-30'), salary('missing-employee', '2026-10-01', '2026-10-02'),
                salary(staff_id, '2026-10-01', '2026-10-02', method='hourly', hours='0', rate='20.00'),
                salary(staff_id, '2026-10-01', '2026-10-02', method='hourly', hours='1.234', rate='20.00'),
                salary(staff_id, '2026-10-01', '2026-10-02', method='hourly', hours='1.00', rate='0'),
                salary(staff_id, '2026-10-01', '2026-10-02', method='hourly', hours='10000.00', rate='20.00'),
                salary(staff_id, '2026-10-01', '2026-10-02', method='fixed', hours='1.00'),
                salary(staff_id, '2026-10-01', '2026-10-02', deduction='600.00'),
                salary(staff_id, '2026-10-01', '2026-10-02', method='unknown'),
                bonus(staff_id, '2026-10-01', '0'), bonus(staff_id, '2026-10-01', '1.234'),
                dict(bonus(staff_id, '2026-10-01', '10.00'), periodEnd='2026-10-02'),
                dict(bonus(staff_id, '2026-10-01', '10.00'), overtime='5.00')
            ):
                ok(create_pay(admin, data), 400)
            ok(admin.post('/api/payroll', json=dict(
                salary(staff_id, '2026-10-01', '2026-10-02'), requestId='bad-uuid')), 400)
            assert db_counts()['payroll_records'] == baseline

            # Paying records: one real image voucher, one PNG for the concurrency record, one PDF later.
            png = image_bytes('PNG')
            voucher_png = dict(name='salary-proof.png', data=png, mime='image/png')
            paid_b = ok(pay(admin, first_b['id'], 1, '2026-12-10', 'transfer', 'PAYROLL REF 001', voucher_png), 200).json
            assert paid_b['status'] == 'paid' and paid_b['paidCents'] == first_b['payableCents']
            assert paid_b['paidAt'].endswith('Z') and paid_b['paymentDate'] == '2026-12-10'
            assert paid_b['paymentMethod'] == 'transfer' and paid_b['paymentReference'] == 'PAYROLL REF 001'
            assert paid_b['paidBy']['id'] == 'admin' and paid_b['version'] == 2
            assert paid_b['attachment']['mime'] == 'image/png' and paid_b['attachment']['name'] == 'salary-proof.png'
            assert b'voucher_key' not in ok(admin.get('/api/payroll/' + first_b['id']), 200).data
            assert b'payroll/2026/12' not in ok(admin.get('/api/payroll/' + first_b['id']), 200).data
            row_b = payroll_row(first_b['id'])
            key = row_b[12]
            assert key.startswith('payroll/2026/12/' + first_b['id'] + '/') and key.endswith('.png')
            assert len(key.rsplit('/', 1)[-1].split('.')[0]) == 32
            assert row_b[13] == 'salary-proof.png' and row_b[14] == 'image/png' and row_b[15] == len(png)
            assert bytes(row_b[16]) == hashlib.sha256(png).digest() and Path(archive_root, key).read_bytes() == png
            inline = ok(admin.get('/api/payroll/' + first_b['id'] + '/voucher'), 200)
            assert inline.data == png and inline.mimetype == 'image/png'
            assert inline.headers['Cache-Control'] == 'private, no-store'
            assert inline.headers['Content-Disposition'].startswith('inline;')
            download = ok(admin_b.get('/api/payroll/' + first_b['id'] + '/voucher?download=1'), 200)
            assert download.data == png and download.headers['Content-Disposition'].startswith('attachment;')
            assert ok(app.test_client().get('/api/payroll/' + first_b['id'] + '/voucher'), 401).status_code == 401
            for employee in (employee_a, employee_b):
                denied = ok(employee.get('/api/payroll/' + first_b['id'] + '/voucher'), 403)
                assert png not in denied.data and b'salary-proof' not in denied.data
            assert ok(app.test_client().get('/uploads/' + key), 404).status_code == 404
            ok(pay(admin, first_b['id'], 2, '2026-12-10', 'cash'), 409)
            ok(action(admin, first_b['id'], 'void', 2), 409)
            ok(update_pay(admin, first_b['id'], fields_b, 2), 409)
            assert detail(admin, first_b['id'])['status'] == 'paid'
            after_paid = listing(admin)
            assert after_paid['totals']['paidCents'] == 14536
            assert after_paid['totals']['outstandingCents'] == 219000 + 2667 + 100000
            assert after_paid['totals']['totalCents'] == 219000 + 14536 + 2667 + 100000

            # Draft editing with version checks; two simultaneous editors cannot overwrite each other.
            fields_a_v2 = dict(fields_a, basicAmount='2100.00')
            updated_a = ok(update_pay(admin, first_a['id'], fields_a_v2, 1), 200).json
            assert updated_a['version'] == 2 and updated_a['payableCents'] == 229000
            ok(update_pay(admin_b, first_a['id'], dict(fields_a, basicAmount='3000.00'), 1), 409)
            updated_a_v3 = ok(update_pay(admin, first_a['id'], dict(fields_a, basicAmount='2200.00'), 2), 200).json
            assert updated_a_v3['version'] == 3 and updated_a_v3['payableCents'] == 239000
            barrier = threading.Barrier(2)
            results = []
            def edit_worker(client, amount):
                barrier.wait()
                response = client.put('/api/payroll/' + first_a['id'], json={
                    **fields_a, 'basicAmount': amount, 'version': '3'})
                results.append((response.status_code, response.get_json().get('payableCents') if response.status_code == 200 else None))
            threads = [threading.Thread(target=edit_worker, args=(admin, '2220.00')),
                       threading.Thread(target=edit_worker, args=(admin_b, '2230.00'))]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            assert sorted(status for status, _ in results) == [200, 409], results
            final_a = detail(admin, first_a['id'])
            assert final_a['version'] == 4
            assert final_a['payableCents'] in (241000, 242000)
            assert final_a['payableCents'] in {cents for status, cents in results if status == 200}
            a_cents = final_a['payableCents']
            ok(update_pay(admin, first_a['id'], dict(fields_a, basicAmount='2000.00'), 3), 409)

            # Concurrent confirmation of payment: exactly one succeeds.
            barrier = threading.Barrier(2)
            pay_results = []
            def pay_worker(client, method):
                barrier.wait()
                response = client.post('/api/payroll/' + b_round['id'] + '/pay',
                                       data={'version': '1', 'paymentDate': '2026-12-12',
                                             'method': method, 'reference': 'CONCURRENT'},
                                       content_type='multipart/form-data')
                pay_results.append(response.status_code)
            threads = [threading.Thread(target=pay_worker, args=(admin, 'cash')),
                       threading.Thread(target=pay_worker, args=(admin_b, 'transfer'))]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            assert sorted(pay_results) == [200, 409], pay_results
            final_b_round = detail(admin, b_round['id'])
            assert final_b_round['status'] == 'paid' and final_b_round['version'] == 2
            assert final_b_round['paidCents'] == 2667 and final_b_round['paidBy']['id'] == 'admin'
            ok(pay(admin, b_round['id'], 2, '2026-12-12', 'cash'), 409)

            # Two simultaneous creates for an overlapping salary period: the employee lock and
            # locking overlap read must allow exactly one insert.
            barrier = threading.Barrier(2)
            create_results = []
            overlap_fields = salary(staff_id, '2027-03-01', '2027-03-15', basic='777.77',
                                    notes=marker + ' concurrent overlap')
            def create_worker(client):
                barrier.wait()
                created_response = create_pay(client, overlap_fields)
                create_results.append(created_response.status_code)
            threads = [threading.Thread(target=create_worker, args=(admin,)),
                       threading.Thread(target=create_worker, args=(admin_b,))]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            assert sorted(create_results) == [201, 409], create_results
            with db() as conn, conn.cursor() as cur:
                cur.execute("""SELECT COUNT(*) FROM payroll_records WHERE employee_id=%s
                    AND kind='salary' AND period_start='2027-03-01' AND period_end='2027-03-15'""", (staff_id,))
                assert cur.fetchone()[0] == 1

            # A simultaneous retry with the same requestId returns the first committed record.
            barrier = threading.Barrier(2)
            replay_results = []
            replay_fields = salary(staff_id, '2027-04-01', '2027-04-15', basic='888.88',
                                   notes=marker + ' concurrent idempotent retry')
            replay_key = str(uuid.uuid4())
            def replay_worker(client):
                barrier.wait()
                retry_response = create_pay(client, replay_fields, replay_key)
                replay_results.append((retry_response.status_code,
                                       retry_response.get_json().get('id') if retry_response.status_code in (200, 201) else None))
            threads = [threading.Thread(target=replay_worker, args=(admin,)),
                       threading.Thread(target=replay_worker, args=(admin_b,))]
            for thread in threads: thread.start()
            for thread in threads: thread.join()
            assert sorted(status for status, _ in replay_results) == [200, 201], replay_results
            assert len({identity for _, identity in replay_results}) == 1, replay_results
            with db() as conn, conn.cursor() as cur:
                cur.execute('SELECT COUNT(*) FROM payroll_records WHERE request_key=%s', (replay_key,))
                assert cur.fetchone()[0] == 1

            # Reversal of a paid record: original payment remains, adjustment is negative, re-record is possible.
            reversed_b = ok(action(admin, first_b['id'], 'reverse', 2, 'Hours were entered incorrectly'), 200).json
            assert reversed_b['status'] == 'reversed' and reversed_b['version'] == 3
            assert reversed_b['paidCents'] == 14536 and reversed_b['paidAt'] == paid_b['paidAt']
            assert reversed_b['reversal']['amountCents'] == -14536
            assert reversed_b['reversal']['reason'] == 'Hours were entered incorrectly'
            assert reversed_b['reversal']['by']['id'] == 'admin'
            assert reversed_b['paymentReference'] == 'PAYROLL REF 001' and reversed_b['attachment'] is not None
            with db() as conn, conn.cursor() as cur:
                cur.execute('SELECT payroll_id,amount_cents,reason,actor FROM payroll_adjustments')
                assert cur.fetchall() == ((int(first_b['id']), -14536, 'Hours were entered incorrectly', 'admin'),)
            ok(action(admin, first_b['id'], 'reverse', 3, 'Again'), 409)
            ok(action(admin, first_b['id'], 'void', 3), 409)
            ok(update_pay(admin, first_b['id'], dict(fields_b, basicAmount='1.00', basicMethod='fixed'), 3), 409)
            ok(pay(admin, first_b['id'], 3, '2026-12-12', 'cash'), 409)
            assert ok(admin.get('/api/payroll/' + first_b['id'] + '/voucher'), 200).data == png
            replacement = ok(create_pay(admin, salary(other_id, '2026-11-01', '2026-11-14', basic='180.00',
                                                         notes=marker + ' corrected b1')), 201).json
            assert replacement['id'] != first_b['id'] and replacement['payableCents'] == 18000
            replacement_paid = ok(pay(admin, replacement['id'], 1, '2026-12-11', 'cash', 'CORRECTED CASH'), 200).json
            assert replacement_paid['status'] == 'paid' and replacement_paid['attachment'] is None

            # Reversed/voided records do not block the period; duplicate or overlapping salary does.
            ok(create_pay(admin, salary(staff_id, '2026-11-20', '2026-12-05', basic='10.00')), 409)
            ok(create_pay(admin, salary(staff_id, '2026-11-05', '2026-11-30', basic='10.00')), 409)
            adjacent = ok(create_pay(admin, salary(staff_id, '2026-12-01', '2026-12-15', basic='500.00',
                                                    notes=marker + ' adjacent')), 201).json
            ok(action(admin, adjacent['id'], 'void', 1, ''), 400)
            voided = ok(action(admin, adjacent['id'], 'void', 1, 'Draft no longer needed'), 200).json
            assert voided['status'] == 'voided' and voided['version'] == 2
            assert voided['voidReason'] == 'Draft no longer needed' and voided['voidedBy']['id'] == 'admin'
            ok(action(admin, adjacent['id'], 'void', 2, 'Again'), 409)
            ok(update_pay(admin, adjacent['id'], salary(staff_id, '2026-12-01', '2026-12-15', basic='500.00'), 2), 409)
            reuse = ok(create_pay(admin, salary(staff_id, '2026-12-01', '2026-12-15', basic='100.00',
                                                 notes=marker + ' reuse period')), 201).json
            ok(action(admin, reuse['id'], 'void', 1, 'Temporary overlap fixture'), 200)

            # Standalone one-day bonus may overlap salary periods but cannot duplicate itself.
            daily_bonus = ok(create_pay(admin, bonus(staff_id, '2026-11-15', '75.50',
                                                       notes=marker + ' one day bonus')), 201).json
            assert daily_bonus['kind'] == 'bonus' and daily_bonus['periodStart'] == daily_bonus['periodEnd'] == '2026-11-15'
            assert daily_bonus['payableCents'] == 7550 and [item['kind'] for item in daily_bonus['items']] == ['bonus']
            ok(create_pay(admin, bonus(staff_id, '2026-11-15', '10.00')), 409)
            ok(action(admin, daily_bonus['id'], 'void', 1, 'Temporary bonus fixture'), 200)
            assert ok(create_pay(admin, bonus(staff_id, '2026-10-01', '10.00')), 201).status_code == 201

            # Administrator draft: invalid/failed uploads roll back; valid PDF payment succeeds and is private.
            fake = dict(name='fake.pdf', data=b'%PDF-1.7\nnot a document')
            ok(pay(admin, admin_draft['id'], 1, '2026-12-16', 'transfer', 'BAD FILE', fake), 400)
            ok(pay(admin, admin_draft['id'], 1, '2026-12-16', 'transfer', 'BAD FILE',
                   dict(name='script.pdf', data=pdf_bytes(javascript=True))), 400)
            ok(pay(admin, admin_draft['id'], 1, '2099-01-01', 'transfer'), 400)
            ok(pay(admin, admin_draft['id'], 1, '2026-12-16', 'bank'), 400)
            large = b'%PDF-1.7\n' + b'0' * (10 * 1024 * 1024)
            ok(pay(admin, admin_draft['id'], 1, '2026-12-16', 'transfer', 'BIG FILE',
                   dict(name='large.pdf', data=large)), 413)
            with patch('archive.put', side_effect=OSError('simulated private storage outage')):
                failed = pay(admin, admin_draft['id'], 1, '2026-12-16', 'transfer', 'OUTAGE',
                             dict(name='voucher.png', data=png, mime='image/png'))
                assert ok(failed, 503).json == {'error': 'receipt_upload_failed'}
                assert b'simulated private storage outage' not in failed.data
            still_draft = detail(admin, admin_draft['id'])
            assert still_draft['status'] == 'unpaid' and still_draft['version'] == 1
            assert still_draft['paidCents'] == 0 and still_draft['attachment'] is None
            pdf = pdf_bytes()
            paid_admin = ok(pay(admin, admin_draft['id'], 1, '2026-12-16', 'transfer', 'BANK-REF-001',
                                dict(name='payslip.pdf', data=pdf, mime='application/pdf')), 200).json
            assert paid_admin['status'] == 'paid' and paid_admin['paidCents'] == 100000
            assert paid_admin['paidBy']['id'] == 'admin' and paid_admin['attachment']['mime'] == 'application/pdf'
            admin_key = payroll_row(admin_draft['id'])[12]
            assert admin_key.startswith('payroll/2026/12/' + admin_draft['id'] + '/') and admin_key.endswith('.pdf')
            assert Path(archive_root, admin_key).read_bytes() == pdf
            pdf_response = ok(admin.get('/api/payroll/' + admin_draft['id'] + '/voucher'), 200)
            assert pdf_response.data == pdf and pdf_response.mimetype == 'application/pdf'
            assert pdf_response.headers['X-Content-Type-Options'] == 'nosniff'
            assert ok(admin.get('/api/payroll/' + admin_draft['id'] + '/voucher?download=1'), 200).headers[
                'Content-Disposition'].startswith('attachment;')

            # Disabled and renamed account: historical snapshot and employee filter remain readable.
            temp_email = 'payroll-temp-' + run + '@example.invalid'
            temp_password = 'Payroll Temp Pass 123!'
            temp_name = 'Payroll Temp ' + run
            ok(admin.post('/api/accounts/create', json=dict(
                name=temp_name, email=temp_email, role='staff', passwordMode='custom',
                password=temp_password, confirm=temp_password)), 204)
            temp_account = next(account for account in admin.get('/api/directory').json['accounts']
                                if account['name'] == temp_name)
            temp_id = temp_account['id']
            temp_number = raw_user(temp_id)[1]
            temp_pay = ok(create_pay(admin, salary(temp_id, '2026-10-01', '2026-10-15', basic='333.33',
                                                   notes=marker + ' disabled history')), 201).json
            assert temp_pay['employeeName'] == temp_name and temp_pay['employeeNo'] == temp_number
            ok(admin.post('/api/accounts/edit', json=dict(id=temp_id, name='Payroll Renamed ' + run,
                email=temp_email, avatar=temp_account['avatar'] or 'default')), 204)
            after_rename = detail(admin, temp_pay['id'])
            assert after_rename['employeeName'] == temp_name and after_rename['employeeNo'] == temp_number
            ok(admin.post('/api/accounts/status', json=dict(id=temp_id, active='no')), 204)
            after_disable = detail(admin, temp_pay['id'])
            assert after_disable['employeeName'] == temp_name and after_disable['status'] == 'unpaid'
            filtered = listing(admin, employee=temp_id)
            assert [item['id'] for item in filtered['items']] == [temp_pay['id']]
            assert filtered['employees'][0]['id'] == temp_id or any(item['id'] == temp_id for item in filtered['employees'])
            ok(create_pay(admin, salary(temp_id, '2026-10-16', '2026-10-31', basic='10.00')), 400)

            ok(admin.post('/api/accounts/delete', json=dict(id=temp_id)), 204)
            assert not any(a['id']==temp_id for a in admin.get('/api/directory').json['accounts'])
            historical = listing(admin, employee=temp_id)
            assert historical['items'][0]['employeeName'] == temp_name
            assert any(a['id']==temp_id for a in historical['employees'])
            ok(create_pay(admin, bonus(temp_id, '2026-10-17', '1.00')), 400)

            # More than one page of cross-month records, all statuses, totals, stable sorting and filters.
            batch = []
            for index in range(23):
                month = 7 + index // 8
                day = 1 + index % 8
                occurred = date(2026, month, day)
                cents = (index + 1) * 777
                record = ok(create_pay(admin, bonus(admin_id, occurred.isoformat(),
                                                    f'{cents // 100}.{cents % 100:02d}',
                                                    notes=marker + ' batch bonus')), 201).json
                assert record['payableCents'] == cents and record['status'] == 'unpaid'
                assert record['periodStart'] == record['periodEnd'] == occurred.isoformat()
                batch.append(dict(id=record['id'], number=record['number'], cents=cents, date=occurred, status='unpaid', version=1))
            for index in range(0, 23, 2):
                row = batch[index]
                paid = ok(pay(admin, row['id'], 1, (row['date'] + timedelta(days=1)).isoformat(),
                              'transfer' if index % 4 == 0 else 'cash', 'BATCH-' + str(index)), 200).json
                assert paid['status'] == 'paid' and paid['version'] == 2 and paid['paidCents'] == row['cents']
                row['status'], row['version'] = 'paid', 2
            void_index, reverse_index = 1, 2
            void_row = ok(action(admin, batch[void_index]['id'], 'void', 1, 'Batch test void'), 200).json
            assert void_row['status'] == 'voided'
            batch[void_index]['status'] = 'voided'
            reverse_row = ok(action(admin, batch[reverse_index]['id'], 'reverse', 2, 'Batch test reversal'), 200).json
            assert reverse_row['status'] == 'reversed' and reverse_row['reversal']['amountCents'] == -batch[reverse_index]['cents']
            batch[reverse_index]['status'] = 'reversed'
            active = [row for row in batch if row['status'] in ('paid', 'unpaid')]
            expected_paid = sum(row['cents'] for row in active if row['status'] == 'paid')
            expected_unpaid = sum(row['cents'] for row in active if row['status'] == 'unpaid')
            expected_total = expected_paid + expected_unpaid
            base_query = dict(employee=admin_id, **{'from': '2026-07-01', 'to': '2026-09-30'})
            full = listing(admin, **base_query)
            assert full['total'] == 23 and full['pages'] == 3 and full['limit'] == 10
            assert full['totals'] == {'totalCents': expected_total, 'paidCents': expected_paid,
                                      'outstandingCents': expected_unpaid}
            expected_order = [row['id'] for row in sorted(batch, key=lambda row: (row['date'], int(row['id'])), reverse=True)]
            for number in (1, 2, 3):
                page = listing(admin, page=str(number), **base_query)
                assert [item['id'] for item in page['items']] == expected_order[(number - 1) * 10:number * 10]
                assert page['totals'] == full['totals'] and page['page'] == number and page['pages'] == 3
            assert listing(admin, **base_query, status='voided')['total'] == 1
            assert listing(admin, **base_query, status='voided')['totals'] == {'totalCents': 0, 'paidCents': 0, 'outstandingCents': 0}
            assert listing(admin, **base_query, status='reversed')['total'] == 1
            assert listing(admin, **base_query, status='reversed')['totals'] == {'totalCents': 0, 'paidCents': 0, 'outstandingCents': 0}
            paid_only = listing(admin, **base_query, status='paid')
            assert paid_only['total'] == 11 and paid_only['totals']['paidCents'] == expected_paid
            assert paid_only['totals']['totalCents'] == expected_paid and paid_only['totals']['outstandingCents'] == 0
            unpaid_only = listing(admin, **base_query, status='unpaid')
            assert unpaid_only['total'] == 10 and unpaid_only['totals']['outstandingCents'] == expected_unpaid
            assert unpaid_only['totals']['totalCents'] == expected_unpaid and unpaid_only['totals']['paidCents'] == 0
            multiple_status = listing(admin, **base_query, status='paid,reversed')
            assert multiple_status['total'] == 12 and multiple_status['totals']['paidCents'] == expected_paid
            assert multiple_status['totals']['totalCents'] == expected_paid and multiple_status['totals']['outstandingCents'] == 0
            assert listing(admin, **base_query, status='paid,unpaid')['totals'] == full['totals']
            by_number = listing(admin, q=batch[0]['number'])
            assert by_number['total'] == 1 and by_number['items'][0]['id'] == batch[0]['id']
            by_name = listing(admin, q='Local Admin', **base_query)
            assert by_name['total'] == 23 and by_name['totals'] == full['totals']
            by_emp_no = listing(admin, q=raw_user('admin')[1], **base_query)
            assert by_emp_no['total'] == 23
            by_other_employee = listing(admin, employee=staff_id, **{'from': '2026-07-01', 'to': '2026-09-30'})
            assert by_other_employee['total'] == 0 and by_other_employee['totals']['totalCents'] == 0
            august = listing(admin, **{**base_query, 'from': '2026-08-01', 'to': '2026-08-31'})
            assert august['total'] == 8
            partial = listing(admin, **{**base_query, 'from': '2026-08-05', 'to': '2026-08-10'})
            assert partial['total'] == 4
            assert any(option['id'] == temp_id for option in full['employees'])
            for bad_query in [dict(**base_query, status='unknown'), dict(**base_query, status='paid,bad'),
                              dict(**base_query, page='0'), dict(**base_query, page='x'),
                              {'employee': admin_id, 'from': '2026-09-02', 'to': '2026-09-01'},
                              dict(employee=admin_id, **{'from': 'bad'})]:
                ok(admin.get('/api/payroll', query_string=bad_query), 400)

            # Independent SQL totals and both read-only finance views.
            with db() as conn, conn.cursor() as cur:
                cur.execute("""SELECT COUNT(*),COALESCE(SUM(CASE WHEN status='paid' THEN paid_cents ELSE 0 END),0),
                    COALESCE(SUM(CASE WHEN status='unpaid' THEN payable_cents ELSE 0 END),0)
                    FROM payroll_records WHERE employee_id=%s AND period_end>=%s AND period_start<=%s""",
                            (admin_id, '2026-07-01', '2026-09-30'))
                count, sql_paid, sql_unpaid = cur.fetchone()
                assert int(count) == 23 and int(sql_paid) == expected_paid and int(sql_unpaid) == expected_unpaid
                cur.execute("""SELECT COALESCE(SUM(amount_cents),0) FROM payroll_cost_read
                    WHERE employee_id=%s AND period_end>=%s AND period_start<=%s""",
                            (admin_id, '2026-07-01', '2026-09-30'))
                assert int(cur.fetchone()[0]) == expected_total
                cur.execute("""SELECT COUNT(*),COALESCE(SUM(amount_cents),0) FROM payroll_cashflow_read
                    WHERE employee_id=%s AND cash_date>=%s AND cash_date<=%s""",
                            (admin_id, '2026-07-01', '2026-09-30'))
                cash_count, cash_total = cur.fetchone()
                assert int(cash_count) == 12 and int(cash_total) == sum(row['cents'] for row in batch if row['status'] in ('paid', 'reversed'))
                cur.execute("""SELECT COALESCE(SUM(amount_cents),0) FROM payroll_cost_read
                    WHERE employee_id=%s AND payroll_id=%s""", (other_id, first_b['id']))
                assert int(cur.fetchone()[0]) == 0
                cur.execute("""SELECT COALESCE(SUM(amount_cents),0) FROM payroll_cashflow_read
                    WHERE payroll_id=%s""", (first_b['id'],))
                assert int(cur.fetchone()[0]) == 14536
                assert payroll_row(first_b['id'])[6] == 'reversed'
                cur.execute("""SELECT COALESCE(SUM(amount_cents),0) FROM payroll_cost_read""")
                all_cost = int(cur.fetchone()[0])
                cur.execute("""SELECT COALESCE(SUM(payable_cents),0) FROM payroll_records WHERE status IN ('unpaid','paid')""")
                assert all_cost == int(cur.fetchone()[0])

            # Permission matrix: both employees, guessed IDs, forged employeeId and anonymous requests.
            anon = app.test_client()
            ids = [first_a['id'], first_b['id'], admin_draft['id']]
            for client, expected in ((anon, 401), (employee_a, 403), (employee_b, 403)):
                for path in ('/api/payroll', '/api/payroll/' + first_a['id'],
                             '/api/payroll/' + first_b['id'] + '/voucher'):
                    response = ok(client.get(path), expected)
                    assert b'Payroll' not in response.data and b'2190' not in response.data
                forged = salary(employee_a.get('/api/directory').json['me'], '2026-09-20', '2026-09-21', basic='1.00')
                forged['requestId'] = str(uuid.uuid4())
                ok(client.post('/api/payroll', json=forged), expected)
                ok(client.put('/api/payroll/' + first_a['id'], json=dict(fields_a, version='1')), expected)
                ok(client.post('/api/payroll/' + first_a['id'] + '/pay', data=dict(version='1'), content_type='multipart/form-data'), expected)
                ok(client.post('/api/payroll/' + first_a['id'] + '/void', json=dict(version='1', reason='x')), expected)
                ok(client.post('/api/payroll/' + first_b['id'] + '/reverse', json=dict(version='3', reason='x')), expected)
            assert db_counts()['payroll_records'] == before_data['payroll_records'] + 35, db_counts()['payroll_records']

            # Payroll is independent from expenses, customer cash journal, invoices, stock and notifications.
            after_data = db_counts()
            assert after_data['payroll_adjustments'] == before_data['payroll_adjustments'] + 2
            for table in ('expenses', 'payments', 'invoices', 'products', 'stock_movements', 'payroll_adjustments'):
                if table != 'payroll_adjustments':
                    assert after_data[table] == before_data[table], table
            ledger_after = admin.get('/api/ledger').json
            for key in ('inventory', 'movements', 'bills', 'nextInvoice'):
                assert ledger_after[key] == ledger_before[key], 'payroll changed ledger ' + key
            print(f'PASS payroll integration tests ({run}): fixed/hourly Decimal rounding, components, custom periods, '
                  'overlap and standalone bonus, version/concurrent pay conflicts, locked paid records, reversal '
                  'and re-record, private image/PDF validation and rollback, historical snapshots, pagination/filters/'
                  'SQL and cost/cashflow views, role isolation and no expense/payment/inventory changes')
        finally:
            if original_archive is None:
                os.environ.pop('XT_ARCHIVE_DIR', None)
            else:
                os.environ['XT_ARCHIVE_DIR'] = original_archive


if __name__ == '__main__':
    main()
