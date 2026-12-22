"""Isolated CI tests for account creation, password reset, email and forced change."""
import email
import email.policy
import os
import re
import socket
import socketserver
import threading
import uuid

from xtapi import app, db

if os.environ.get('XT_ENV') != 'ci':
    raise SystemExit('Account integration tests only run with XT_ENV=ci')

password = os.environ['DEV_PASSWORD']
run = uuid.uuid4().hex[:8]


class SmtpSink(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True
    messages = []
    lock = threading.Lock()


class SmtpHandler(socketserver.StreamRequestHandler):
    def reply(self, *lines):
        for line in lines:
            self.wfile.write(line + b'\r\n')
        self.wfile.flush()

    def handle(self):
        self.reply(b'220 test.localhost ESMTP')
        while True:
            line = self.rfile.readline()
            if not line:
                return
            command = line.decode('utf-8', 'replace').strip().upper()
            if command.startswith(('EHLO', 'HELO')):
                if command.startswith('EHLO'):
                    self.reply(b'250-test.localhost', b'250 SIZE 16777216')
                else:
                    self.reply(b'250 test.localhost')
            elif command.startswith(('MAIL FROM:', 'RCPT TO:', 'RSET', 'NOOP')):
                self.reply(b'250 OK')
            elif command == 'DATA':
                self.reply(b'354 End data with <CR><LF>.<CR><LF>')
                chunks = []
                while True:
                    data_line = self.rfile.readline()
                    if data_line in (b'.\r\n', b'.\n'):
                        break
                    if data_line.startswith(b'..'):
                        data_line = data_line[1:]
                    chunks.append(data_line)
                raw = b''.join(chunks).rstrip(b'\r\n')
                message = email.message_from_bytes(raw, policy=email.policy.default)
                with SmtpSink.lock:
                    SmtpSink.messages.append(message)
                self.reply(b'250 OK queued')
            elif command == 'QUIT':
                self.reply(b'221 Bye')
                return
            else:
                self.reply(b'502 Command not implemented')


def ok(response, expected):
    if response.status_code != expected:
        raise AssertionError(f'{response.request.method} {response.request.path}: '
                             f'expected {expected}, got {response.status_code}: '
                             f'{response.get_data(as_text=True)[:300]}')
    return response


def login(address, current_password):
    client = app.test_client()
    response = ok(client.post('/api/login', json=dict(email=address, password=current_password)), 204)
    return client, response


def account_row(address):
    with db() as conn, conn.cursor() as cur:
        cur.execute("""SELECT id,name,email,role,employee_no,password_hash,must_change_password,
                              active FROM users WHERE email=%s""", (address,))
        return cur.fetchone()


def messages_for(address):
    with SmtpSink.lock:
        return [message for message in SmtpSink.messages if str(message['To']) == address]


def temporary_from(message):
    body = message.get_body(preferencelist=('plain',)).get_content()
    markup = message.get_body(preferencelist=('html',)).get_content()
    assert not re.search(r'[一-龥]', str(message['Subject']) + body + markup)
    assert markup.index('Account') < markup.index(str(message['To'])) < markup.index('Temporary password')
    match = re.search(r'Temporary password:\s*(\S+)', body)
    assert match, 'temporary password missing from email'
    assert re.search(r'Temporary password:\s*'+re.escape(match.group(1))+r'\s*\n', body)
    return match.group(1).strip()


def main():
    sink = SmtpSink(('127.0.0.1', 0), SmtpHandler)
    thread = threading.Thread(target=sink.serve_forever, daemon=True)
    thread.start()
    previous = dict(os.environ)
    os.environ.update({
        'XT_SMTP_HOST': '127.0.0.1', 'XT_SMTP_PORT': str(sink.server_address[1]),
        'XT_SMTP_SECURITY': 'none', 'XT_SMTP_USERNAME': '', 'XT_SMTP_PASSWORD': '',
        'XT_SMTP_FROM': 'no-reply@example.invalid', 'XT_PUBLIC_ORIGIN': 'http://localhost:8080'
    })
    try:
        manager, _ = login('admin@example.invalid', password)

        # Missing mail configuration is explicit and rolls back the account insert.
        os.environ.pop('XT_SMTP_HOST')
        missing_address = f'account-missing-{run}@example.invalid'
        response = ok(manager.post('/api/accounts/create', json=dict(
            name='Missing Config', email=missing_address, role='staff', passwordMode='default')), 503)
        assert response.json == {'error': 'mail_not_configured'}
        assert account_row(missing_address) is None and not messages_for(missing_address)
        os.environ['XT_SMTP_HOST'] = '127.0.0.1'

        # An unreachable SMTP server reports delivery failure and rolls back the insert.
        probe = socket.socket()
        probe.bind(('127.0.0.1', 0))
        closed_port = probe.getsockname()[1]
        probe.close()
        os.environ['XT_SMTP_PORT'] = str(closed_port)
        delivery_address = f'account-delivery-{run}@example.invalid'
        response = ok(manager.post('/api/accounts/create', json=dict(
            name='Delivery Failure', email=delivery_address, role='staff', passwordMode='default')), 502)
        assert response.json == {'error': 'mail_delivery_failed'}
        assert account_row(delivery_address) is None and not messages_for(delivery_address)
        os.environ['XT_SMTP_PORT'] = str(sink.server_address[1])

        # Role escalation and malformed custom password requests never create accounts.
        forged_email = f'account-admin-{run}@example.invalid'
        ok(manager.post('/api/accounts/create', json=dict(
            name='Forged Admin', email=forged_email, role='OWNER', passwordMode='custom',
            password=password, confirm=password)), 400)
        assert account_row(forged_email) is None and not messages_for(forged_email)

        custom_email = f'account-custom-{run}@example.invalid'
        custom_password = '  Custom Secure Pass 123  '
        before_messages = len(SmtpSink.messages)
        for password_value, confirm in [('short', 'short'), (' ' * 12, ' ' * 12), ('x' * 129, 'x' * 129),
                                        (custom_password, custom_password + '!')]:
            ok(manager.post('/api/accounts/create', json=dict(
                name='Custom Person', email=custom_email, role='staff', passwordMode='custom',
                password=password_value, confirm=confirm)), 400)
        assert account_row(custom_email) is None
        ok(manager.post('/api/accounts/create', json=dict(
            name='Custom Person', email=custom_email, role='staff', passwordMode='custom',
            password=custom_password, confirm=custom_password)), 204)
        assert len(SmtpSink.messages) == before_messages, 'custom password must not send a temporary password'
        custom = account_row(custom_email)
        assert custom and custom[3] == 'staff' and not custom[6] and custom[7] == 1
        assert custom[5] != custom_password and custom_password not in custom[5] and custom[5].startswith('scrypt:')
        ok(manager.post('/api/accounts/create', json=dict(
            name='Custom Person', email=custom_email, role='staff', passwordMode='custom',
            password=custom_password, confirm=custom_password)), 409)
        custom_client, custom_login = login(custom_email, custom_password)
        assert custom_login.headers.get('X-Password-Change-Required') is None
        ok(custom_client.get('/api/directory'), 200)
        ok(app.test_client().post('/api/login', json=dict(email=custom_email, password=custom_password.strip())), 401)

        # Default creation emails a random temporary password; only its scrypt hash is stored.
        default_email = f'account-default-{run}@example.invalid'
        sink_before = len(SmtpSink.messages)
        created = ok(manager.post('/api/accounts/create', json=dict(
            name='Default Person', email=default_email, role='staff', passwordMode='default')), 204)
        assert created.data == b''
        assert len(SmtpSink.messages) == sink_before + 1
        temporary = temporary_from(messages_for(default_email)[0])
        sent=messages_for(default_email)[0]
        assert temporary in sent.get_body(preferencelist=('html',)).get_content()
        assert {p['Content-ID'] for p in sent.walk() if p['Content-ID']}=={'<xt-mark>','<xt-visit>'}
        cfg=manager.get('/api/settings').json
        assert 'emailSettings' not in custom_client.get('/api/settings').json
        ok(custom_client.post('/api/settings/email/test',json={}),403)
        prefs=dict(name='Company',reply='reply@example.invalid',recipient='inbox@example.invalid',revision=cfg['revision'])
        ok(manager.put('/api/settings/email',json={**prefs,'reply':'bad'}),400)
        import mailer
        from unittest.mock import patch
        transport=dict(host='smtp.gmail.com',port='587',username='test@example.invalid',
                       password='test-only-password',sender='test@example.invalid')
        with patch.object(mailer,'_deliver',side_effect=mailer.MailDeliveryError()):
            ok(manager.put('/api/settings/email',json={**prefs,**transport}),502)
            ok(manager.put('/api/settings/email',json={**prefs,**transport,'host':'localhost'}),400)
            ok(custom_client.put('/api/settings/email',json={**prefs,**transport}),403)
        with patch.object(mailer,'_deliver') as probe:
            token=mailer.verify_transport({},transport)
            assert probe.call_args.args[0]['security']=='starttls'
            site={'emailSettings':{'transport':token},'company':{'name':'Test'}}
            assert mailer.configuration(site)['password']==transport['password']
            assert 'password' not in mailer.preferences(site)
            assert token not in str(mailer.preferences(site))
            assert mailer.verify_transport(site,{**transport,'password':'','port':'465'})
            assert probe.call_args.args[0]['security']=='ssl'
        updated=manager.put('/api/settings/email',json=prefs)
        ok(updated,200)
        ok(manager.post('/api/settings/email/test',json={'revision':cfg['revision']}),409)
        ok(manager.post('/api/settings/email/test',json={'revision':updated.json['revision']}),200)
        test_message=messages_for(prefs['recipient'])[-1]
        assert str(test_message['Reply-To'])==prefs['reply']
        assert temporary not in test_message.as_string()
        assert '{{' not in test_message.get_body(preferencelist=('html',)).get_content()
        visitor=app.test_client()
        with db() as conn,conn.cursor() as cur:
            cur.execute("INSERT INTO settings VALUES('contactCaptcha',JSON_OBJECT('key','test','secret',%s))",
                        (mailer._cipher().encrypt(b'fake').decode(),))
        try:
            assert visitor.get('/api/contact').json=={'key':'test'}
            enquiry=dict(title='Ms J',phone='0400 000 000',email='visitor@example.invalid',
                         recipient='wrong@example.invalid',message='<script>test</script>')
            ok(visitor.post('/api/contact',json=enquiry),403)
            enquiry['token']='fake'
            ok(visitor.post('/api/contact',json={**enquiry,'email':'bad'}),400)
            for key in ('title','phone'):
                ok(visitor.post('/api/contact',json={**enquiry,key:' '}),400)
            with patch('requests.post') as google:
                google.return_value.json.return_value=dict(success=True,hostname='wrong.invalid')
                ok(visitor.post('/api/contact',json=enquiry),403)
                google.return_value.json.return_value=dict(success=False,hostname='localhost')
                ok(visitor.post('/api/contact',json=enquiry),403)
                google.return_value.json.return_value=dict(success=True,hostname='localhost')
                ok(visitor.post('/api/contact',json=enquiry),200)
            msg=messages_for(prefs['recipient'])[-1]
            assert str(msg['Reply-To'])==enquiry['email']
            assert '&lt;script&gt;' in msg.get_body(preferencelist=('html',)).get_content()
            assert not messages_for(enquiry['recipient'])
            with patch('requests.post') as google:
                google.return_value.json.return_value=dict(success=True,hostname='localhost')
                for optional in ({},{'email':''}):
                    ok(visitor.post('/api/contact',json=dict(title='Test',phone='0400 000 000',token='fake',**optional)),200)
                    msg=messages_for(prefs['recipient'])[-1]
                    assert not msg['Reply-To']
                    assert 'tel:0400000000' in msg.get_body(preferencelist=('html',)).get_content()
                with patch('mailer.contact_message',side_effect=mailer.MailDeliveryError()):
                    ok(visitor.post('/api/contact',json=enquiry),200)
            ok(visitor.get('/api/enquiries'),401)
            ok(custom_client.get('/api/enquiries'),403)
            items=manager.get('/api/enquiries').json['items']
            item=next(x for x in items if x['delivery']=='failed')
            eid=item['id']
            assert item['message']==enquiry['message']
            path='/api/enquiries/'+eid
            ok(custom_client.put(path,json={'handled':'yes'}),403)
            for choice in ('yes','no'):
                ok(manager.put(path,json={'handled':choice}),200)
                with db() as conn,conn.cursor() as cur:
                    cur.execute("SELECT resolved_at FROM notifications WHERE kind='contact.new' AND subject_id=%s",(eid,))
                    assert bool(cur.fetchone()[0])==(choice=='yes')
            # Use a customer phone distinct from the shared dev fixture; public enquiry
            # matching is independent of the phone the administrator saves for the customer.
            customer=dict(enquiryId=eid,name='Test',phone='0412 987 654',address='Test')
            ok(custom_client.post('/api/customers',json=customer),403)
            ok(manager.post('/api/customers',json=customer),201)
            ok(manager.post('/api/customers',json=customer),409)
        finally:
            with db() as conn,conn.cursor() as cur:
                cur.execute("DELETE FROM settings WHERE name='contactCaptcha' AND config->>'$.key'='test'")
        assert 12 <= len(temporary) <= 128 and temporary.strip() and not any(ch.isspace() for ch in temporary)
        default = account_row(default_email)
        assert default and default[3] == 'staff' and bool(default[6]) and default[7] == 1
        assert default[5] != temporary and temporary not in default[5] and default[5].startswith('scrypt:')
        assert default[4].startswith('XT')
        forced, forced_login = login(default_email, temporary)
        assert forced_login.headers.get('X-Password-Change-Required') == '1'
        for path in ('/api/directory', '/api/customers', '/api/services', '/api/ledger', '/api/notifications/summary'):
            blocked = ok(forced.get(path), 403)
            assert blocked.json == {'error': 'password_change_required'}, (path, blocked.data)
        blocked = ok(forced.post('/api/accounts/change', json=dict(current=temporary, password='Another Valid Pass 123')), 403)
        assert blocked.json == {'error': 'password_change_required'}
        ok(forced.post('/api/accounts/complete-reset', json=dict(password='short', confirm='short')), 400)
        ok(forced.post('/api/accounts/complete-reset', json=dict(password=' ' * 12, confirm=' ' * 12)), 400)
        ok(forced.post('/api/accounts/complete-reset', json=dict(
            password='Different Valid Pass 123', confirm='Another Valid Pass 123')), 400)
        ok(forced.get('/api/directory'), 403)
        reused = ok(forced.post('/api/accounts/complete-reset', json=dict(password=temporary, confirm=temporary)), 400)
        assert reused.json['error'] == 'temporary_password_reused'
        ok(forced.get('/api/directory'), 403)
        final_password = '  Final Forced Password 123  '
        sibling, _ = login(default_email, temporary)
        ok(forced.post('/api/accounts/complete-reset', json=dict(
            password=final_password, confirm=final_password)), 204)
        ok(sibling.get('/api/directory'), 401)
        ok(forced.get('/api/directory'), 200)
        ok(app.test_client().post('/api/login', json=dict(email=default_email, password=temporary)), 401)
        normal, normal_login = login(default_email, final_password)
        assert normal_login.headers.get('X-Password-Change-Required') is None
        ok(normal.get('/api/directory'), 200)
        ok(normal.post('/api/accounts/complete-reset', json=dict(
            password=final_password, confirm=final_password)), 409)
        final_row = account_row(default_email)
        assert not final_row[6] and final_row[5] != final_password and final_password not in final_row[5]

        # Default reset: failed mail leaves old credential/session intact, success revokes them.
        old_session, _ = login(custom_email, custom_password)
        target_id = custom[0]
        os.environ.pop('XT_SMTP_HOST')
        ok(manager.post('/api/accounts/reset', json=dict(id=target_id, passwordMode='default')), 503)
        os.environ['XT_SMTP_HOST'] = '127.0.0.1'
        ok(old_session.get('/api/directory'), 200)
        ok(app.test_client().post('/api/login', json=dict(email=custom_email, password=custom_password)), 204)
        reset_messages = len(messages_for(custom_email))
        ok(manager.post('/api/accounts/reset', json=dict(id=target_id, passwordMode='default')), 204)
        assert len(messages_for(custom_email)) == reset_messages + 1
        reset_message = messages_for(custom_email)[-1]
        assert 'password was reset' in str(reset_message['Subject']).lower()
        reset_temporary = temporary_from(reset_message)
        assert reset_temporary != temporary
        ok(old_session.get('/api/directory'), 401)
        ok(app.test_client().post('/api/login', json=dict(email=custom_email, password=custom_password)), 401)
        reset_forced, reset_login = login(custom_email, reset_temporary)
        assert reset_login.headers.get('X-Password-Change-Required') == '1'
        ok(reset_forced.get('/api/ledger'), 403)
        ok(reset_forced.post('/api/accounts/complete-reset', json=dict(
            password='Final Reset Password 456', confirm='Final Reset Password 456')), 204)
        ok(app.test_client().post('/api/login', json=dict(email=custom_email, password=reset_temporary)), 401)
        after_reset, _ = login(custom_email, 'Final Reset Password 456')
        ok(after_reset.get('/api/directory'), 200)

        # Custom reset validates confirmation on the server, skips email and revokes sessions.
        session_after_reset, _ = login(custom_email, 'Final Reset Password 456')
        before_messages = len(messages_for(custom_email))
        ok(manager.post('/api/accounts/reset', json=dict(
            id=target_id, passwordMode='custom', password='Server Side Valid 789', confirm='Mismatch Valid 789')), 400)
        ok(session_after_reset.get('/api/directory'), 200)
        ok(manager.post('/api/accounts/reset', json=dict(
            id=target_id, passwordMode='custom', password='short', confirm='short')), 400)
        ok(session_after_reset.get('/api/directory'), 200)
        ok(manager.post('/api/accounts/reset', json=dict(
            id=target_id, passwordMode='custom', password='Server Reset Password 789', confirm='Server Reset Password 789')), 204)
        assert len(messages_for(custom_email)) == before_messages
        ok(session_after_reset.get('/api/directory'), 401)
        ok(app.test_client().post('/api/login', json=dict(email=custom_email, password='Final Reset Password 456')), 401)
        changed, changed_login = login(custom_email, 'Server Reset Password 789')
        assert changed_login.headers.get('X-Password-Change-Required') is None
        assert not account_row(custom_email)[6]

        # Existing self-change flow still requires the current password and revokes the session.
        ok(changed.post('/api/accounts/change', json=dict(current='wrong current', password='Self Changed Pass 321')), 403)
        ok(changed.post('/api/accounts/change', json=dict(current='Server Reset Password 789', password='short')), 400)
        ok(changed.post('/api/accounts/change', json=dict(
            current='Server Reset Password 789', password='Self Changed Password 321')), 204)
        ok(changed.get('/api/directory'), 401)
        ok(app.test_client().post('/api/login', json=dict(email=custom_email, password='Server Reset Password 789')), 401)
        ok(login(custom_email, 'Self Changed Password 321')[0].get('/api/directory'), 200)

        # Staff cannot create or reset another account; the target keeps its credential and session.
        staff_email = f'account-staff-{run}@example.invalid'
        staff_password = 'Staff Helper Password 111'
        ok(manager.post('/api/accounts/create', json=dict(
            name='Staff Helper', email=staff_email, role='staff', passwordMode='custom',
            password=staff_password, confirm=staff_password)), 204)
        staff_client, _ = login(staff_email, staff_password)
        protected_session, _ = login(custom_email, 'Self Changed Password 321')
        ok(staff_client.post('/api/accounts/reset', json=dict(id=target_id, passwordMode='default')), 403)
        ok(staff_client.post('/api/accounts/create', json=dict(
            name='Sneaky', email=f'account-sneaky-{run}@example.invalid', role='staff',
            passwordMode='custom', password=staff_password, confirm=staff_password)), 403)
        ok(protected_session.get('/api/directory'), 200)
        ok(login(custom_email, 'Self Changed Password 321')[0].get('/api/directory'), 200)

        admin_email = f'account-manager-{run}@example.invalid'
        payload = dict(name='Second Admin', email=admin_email, role='admin',
                       passwordMode='custom', password=staff_password, confirm=staff_password)
        ok(staff_client.post('/api/accounts/create', json=payload), 403)
        ok(manager.post('/api/accounts/create', json=payload), 204)
        second = account_row(admin_email)
        assert second[3] == 'admin'
        edit_special = dict(id=second[0], name='Second Admin', email=admin_email, avatar='boar')
        ok(manager.post('/api/accounts/edit', json=edit_special), 400)
        with db() as conn, conn.cursor() as cur:
            cur.execute("UPDATE users SET avatar='boar' WHERE id=%s", (second[0],))
        ok(manager.post('/api/accounts/edit', json=edit_special), 204)
        with db() as conn, conn.cursor() as cur:
            cur.execute('SELECT avatar FROM users WHERE id=%s', (second[0],))
            assert cur.fetchone()[0] == 'boar'
        other, _ = login(admin_email, staff_password)
        ok(other.get('/api/document'), 200)
        for client in (staff_client, other):
            ok(client.post('/api/accounts/delete', json=dict(id=second[0])), 403)
        ok(manager.post('/api/accounts/delete', json=dict(id=second[0])), 204)
        ok(other.get('/api/directory'), 401)
        assert account_row(admin_email) is None

        # Replaying a successful create cannot create or email a second account.
        duplicate_email = f'account-duplicate-{run}@example.invalid'
        before_messages = len(SmtpSink.messages)
        ok(manager.post('/api/accounts/create', json=dict(
            name='Duplicate Person', email=duplicate_email, role='staff', passwordMode='default')), 204)
        first_temp = temporary_from(messages_for(duplicate_email)[0])
        ok(manager.post('/api/accounts/create', json=dict(
            name='Duplicate Person', email=duplicate_email, role='staff', passwordMode='default')), 409)
        assert len(messages_for(duplicate_email)) == 1 and len(SmtpSink.messages) == before_messages + 1
        with db() as conn, conn.cursor() as cur:
            cur.execute('SELECT COUNT(*) FROM users WHERE email=%s', (duplicate_email,))
            assert cur.fetchone()[0] == 1
        assert first_temp not in (reset_temporary, temporary)

        # No plaintext temporary or custom password is stored in any users column.
        with db() as conn, conn.cursor() as cur:
            cur.execute('SELECT * FROM users WHERE email IN (%s,%s)', (default_email, custom_email))
            rows = cur.fetchall()
        for row in rows:
            for value in row:
                if isinstance(value, str):
                    assert final_password not in value and 'Server Reset Password 789' not in value
                    assert temporary not in value and reset_temporary not in value
        print(f'PASS account management integration tests ({run}): default/custom create, role guard, '
              'SMTP delivery and rollback, forced change, default/custom reset, sessions, staff permissions and dedupe')
    finally:
        sink.shutdown()
        sink.server_close()
        os.environ.clear()
        os.environ.update(previous)


if __name__ == '__main__':
    main()
