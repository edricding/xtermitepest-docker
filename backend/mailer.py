"""SMTP delivery for temporary account passwords.

Credentials and message bodies are never logged. Missing configuration is an
explicit error; there is no built-in fallback password or mail transport.
"""
import json
import base64
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from pathlib import Path
from email.headerregistry import Address
import html
import os
import re
import secrets
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from urllib.parse import urlsplit


class MailNotConfigured(RuntimeError):
    pass


class MailDeliveryError(RuntimeError):
    pass


def temporary_password():
    return secrets.token_urlsafe(24)


def _origin():
    origin = os.environ.get('XT_PUBLIC_ORIGIN', '').strip().rstrip('/')
    if not origin:
        raise MailNotConfigured('XT_PUBLIC_ORIGIN is not configured')
    parts = urlsplit(origin)
    local = parts.scheme == 'http' and parts.hostname in ('localhost', '127.0.0.1')
    if (parts.scheme != 'https' and not local) or not parts.hostname or parts.username or parts.password or parts.path or parts.query or parts.fragment:
        raise MailNotConfigured('XT_PUBLIC_ORIGIN is invalid')
    return origin


def configuration(site=None):
    token = (site or {}).get('emailSettings', {}).get('transport')
    if token:
        try:
            return dict(json.loads(_cipher().decrypt(token.encode())), origin=_origin())
        except InvalidToken:
            raise MailNotConfigured('Re-enter SMTP credentials') from None
    host = os.environ.get('XT_SMTP_HOST', '').strip()
    sender = os.environ.get('XT_SMTP_FROM', '').strip()
    missing = [name for name, value in (('XT_SMTP_HOST', host), ('XT_SMTP_FROM', sender)) if not value]
    origin = _origin()
    if missing:
        raise MailNotConfigured(', '.join(missing) + ' is not configured')
    if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', sender) or len(sender) > 254:
        raise MailNotConfigured('XT_SMTP_FROM is invalid')
    try:
        port = int(os.environ.get('XT_SMTP_PORT', '587'))
        timeout = int(os.environ.get('XT_SMTP_TIMEOUT', '10'))
    except ValueError:
        raise MailNotConfigured('SMTP port or timeout is invalid') from None
    if not 1 <= port <= 65535 or not 1 <= timeout <= 60:
        raise MailNotConfigured('SMTP port or timeout is invalid')
    security = os.environ.get('XT_SMTP_SECURITY', 'starttls').strip().lower()
    if security not in ('starttls', 'ssl', 'none'):
        raise MailNotConfigured('XT_SMTP_SECURITY is invalid')
    if security == 'none' and host not in ('localhost','127.0.0.1','::1'):
        raise MailNotConfigured('Unencrypted SMTP requires a loopback address')
    username = os.environ.get('XT_SMTP_USERNAME', '')
    password = os.environ.get('XT_SMTP_PASSWORD', '')
    if bool(username) != bool(password):
        raise MailNotConfigured('XT_SMTP_USERNAME and XT_SMTP_PASSWORD must be set together')
    return dict(host=host, port=port, timeout=timeout, security=security, username=username,
                password=password, sender=sender, origin=origin)


def preferences(site):
    fields = dict(host=os.getenv('XT_SMTP_HOST',''), port=os.getenv('XT_SMTP_PORT','587'),
                  username=os.getenv('XT_SMTP_USERNAME',''), hasPassword=False)
    default = os.getenv('XT_SMTP_FROM', '').strip()
    saved = site.get('emailSettings', {})
    try:
        cfg = configuration(site)
        default = cfg['sender']
        fields.update(host=cfg['host'], port=str(cfg['port']), username=cfg['username'],
                      hasPassword=bool(cfg['password']))
        ready = True
    except MailNotConfigured:
        ready = False
    return dict(**fields, providers=list(PROVIDERS), sender=default, configured=ready,
                name=saved.get('name') or site['company']['name'],
                reply=saved.get('reply') or default,
                recipient=saved.get('recipient') or default)


def _message(to_name, to_email, temporary, reset, config, site):
    prefs = preferences(site)
    company = site['company']
    login_url = config['origin'] + '/login.html'
    action_en = 'Your password was reset.' if reset else 'Your X Termite dashboard account is ready.'
    action_zh = '您的密码已重置。' if reset else '您的 X Termite 后台账号已创建。'
    intro_en = ('An administrator reset the password for your account. Use this temporary password to sign in.'
                if reset else 'An administrator created a dashboard account for you.')
    intro_zh = ('管理员已重置您账号的密码。请使用下面的临时密码登录。'
                if reset else '管理员已为您创建后台账号。')
    subject = ('X Termite | Your password was reset / 密码已重置' if reset
               else 'X Termite | Your temporary password / 临时密码')
    plain = '\n'.join([
        'X Termite & Pest Control', '',
        f'Hi {to_name},', action_en, intro_en, '',
        f'Email: {to_email}', f'Temporary password: {temporary}', '',
        f'Sign in: {login_url}',
        'For your security, you must set a new password before using the dashboard.', '',
        '----------------------------------------', '',
        f'您好，{to_name}：', action_zh, intro_zh, '',
        f'邮箱：{to_email}', f'临时密码：{temporary}', '',
        f'登录地址：{login_url}',
        '为保障账号安全，登录后必须先设置新密码，才能使用后台。', '',
        'X Termite & Pest Control · Adelaide, South Australia'
    ])
    fields = dict(title=action_en, category='DASHBOARD', greeting=f'Hi {to_name},',
                  preheader=intro_en, message=intro_en+' '+action_zh+intro_zh,
                  detail_title='Temporary password / 临时密码', detail_text=temporary,
                  detail_note='', detail_footer=to_email,
                  instructions='Set a new password when you first sign in. 首次登录需设置新密码。',
                  action_url=login_url, action_label='Sign in / 登录', closing='Kind regards,',
                  sender=company['name'], phone=company['phone'], contact=company['email'],
                  origin=config['origin'], host=urlsplit(config['origin']).netloc)
    if temporary is None:
        subject='X Termite | Email delivery test / 邮件测试'
        fields.update(title='Email delivery test', preheader='Your email settings are working.',
                      message='This is a test from your dashboard. 这是一封来自后台的测试邮件。',
                      detail_title='Sender / 发件人', detail_text=config['sender'],
                      instructions='No action is needed. 无需操作。')
        plain=subject+'\n'+fields['message']+'\n'+login_url
    return _render(config, prefs, fields, subject, plain, to_email)


def contact_message(site, data):
    config = configuration(site)
    prefs = preferences(site)
    company = site['company']
    email=data.get('email')
    phone=''.join(c for c in data['phone'] if c in '+0123456789')
    subject = 'X Termite | Website enquiry'
    fields = dict(title='New enquiry',category='CONTACT US',preheader='Message from the website',
                  greeting='From '+data['title'],message=data.get('message') or 'No message included.',
                  detail_title=data['phone'],detail_text=email or 'Phone only',detail_note='',
                  detail_footer='Address: '+(data.get('address') or 'Not supplied'),
                  instructions='Reply to this email to contact the visitor.' if email else 'Please call the visitor.',
                  action_url='mailto:'+email if email else 'tel:'+phone,
                  action_label='Reply by email' if email else 'Call visitor',
                  closing='Website enquiries',sender=company['name'],phone=company['phone'],
                  contact=company['email'],origin=config['origin'],host=urlsplit(config['origin']).netloc)
    plain='\n'.join(fields[k] for k in ('greeting','detail_title','detail_text','detail_footer','message'))
    message=_render(config,dict(prefs,reply=email),fields,subject,plain,prefs['recipient'])
    _deliver(config,message)


def _render(config, prefs, fields, subject, plain, to_email):
    folder=Path(__file__).parent/'template'/'email'
    source=(folder/'template.html').read_text(encoding='utf8')
    body=re.sub(r'{{(\w+)}}',lambda match:html.escape(fields[match[1]]).replace('\n','<br>'),source)
    message = EmailMessage()
    message['Subject'] = subject
    message['From'] = Address(prefs['name'],addr_spec=config['sender'])
    if prefs['reply']:
        message['Reply-To'] = Address(addr_spec=prefs['reply'])
    message['To'] = to_email
    message['Date'] = formatdate(localtime=False)
    message['Message-ID'] = make_msgid(domain='xtermitepest.local')
    message.set_content(plain)
    message.add_alternative(body, subtype='html')
    for cid in ('xt-mark','xt-visit'):
        message.get_payload()[1].add_related((folder/'images'/(cid+'.png')).read_bytes(),
            maintype='image',subtype='png',cid='<'+cid+'>',disposition='inline')
    return message


def send_temporary_password(to_name, to_email, temporary, reset=False, *, site):
    config = configuration(site)
    message = _message(to_name, to_email, temporary, reset, config, site)
    _deliver(config, message)


def _deliver(config, message=None):
    try:
        if config['security'] == 'ssl':
            client = smtplib.SMTP_SSL(config['host'], config['port'], timeout=config['timeout'],
                                      context=ssl.create_default_context())
        else:
            client = smtplib.SMTP(config['host'], config['port'], timeout=config['timeout'])
        try:
            client.ehlo()
            if config['security'] == 'starttls':
                client.starttls(context=ssl.create_default_context())
                client.ehlo()
            if config['username']:
                client.login(config['username'], config['password'])
            if message is not None:
                client.send_message(message)
        finally:
            try:
                client.quit()
            except Exception:
                client.close()
    except (smtplib.SMTPException, OSError, ValueError, UnicodeError):
        raise MailDeliveryError('temporary password email was not accepted by SMTP') from None


# Restrict outgoing connections to known submission endpoints.
PROVIDERS = {
    'smtp.gmail.com': (587, 465),
    'smtp.office365.com': (587,),
    'smtp.zoho.com.au': (587, 465),
    'smtp.zoho.com': (587, 465),
    'smtp.fastmail.com': (587, 465),
    'smtp.mail.yahoo.com': (587, 465),
}


def _cipher():
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None,
               info=b'xt/smtp/transport/v1').derive(os.environ['MYSQL_PASSWORD'].encode())
    return Fernet(base64.urlsafe_b64encode(key))


def verify_transport(site, data):
    from flask import abort
    keys = ('host', 'port', 'username', 'sender', 'password')
    if not any(k in data for k in keys):
        return site.get('emailSettings', {}).get('transport')
    if not all(isinstance(data.get(k,''), str) for k in keys):
        abort(400)
    host, port, username, sender, password = (data.get(k,'') for k in keys)
    if port not in ('465','587') or int(port) not in PROVIDERS.get(host, ()):
        abort(400)
    if not username.isascii() or not username.isprintable() or not 1 <= len(username) <= 254:
        abort(400)
    if len(sender)>200 or not re.fullmatch(r"[-A-Za-z0-9_+]+(?:[.][-A-Za-z0-9_+]+)*@(?:[A-Za-z0-9-]+[.])+[A-Za-z]{2,}",sender):
        abort(400)
    if not password:
        old = configuration(site)
        if (old['host'],old['username']) != (host,username):
            abort(400)
        password = old['password']
    if host == 'smtp.gmail.com':
        password = password.replace(' ', '')
    if not password or not password.isascii() or not password.isprintable() or len(password)>512:
        abort(400)
    cfg = dict(host=host, port=int(port), username=username, sender=sender,
               security='ssl' if port=='465' else 'starttls', password=password, timeout=8)
    _origin()
    _deliver(cfg)
    return _cipher().encrypt(json.dumps(cfg).encode()).decode()
