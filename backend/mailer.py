"""SMTP delivery for temporary account passwords.

Credentials and message bodies are never logged. Missing configuration is an
explicit error; there is no built-in fallback password or mail transport.
"""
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


def configuration():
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


def _message(to_name, to_email, temporary, reset, config):
    login_url = config['origin'] + '/login.html'
    action_en = 'Your password was reset.' if reset else 'Your X Termite dashboard account is ready.'
    action_zh = '您的密码已重置。' if reset else '您的 X Termite 后台账号已创建。'
    intro_en = ('An administrator reset the password for your account. Use this temporary password to sign in.'
                if reset else 'An administrator created a dashboard account for you.')
    intro_zh = ('管理员已重置您账号的密码。请使用下面的临时密码登录。'
                if reset else '管理员已为您创建后台账号。')
    subject = ('X Termite | Your password was reset / 密码已重置' if reset
               else 'X Termite | Your temporary password / 临时密码')
    name = html.escape(' '.join((to_name or '').splitlines()).strip())
    address = html.escape(to_email)
    token = html.escape(temporary)
    url = html.escape(login_url)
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
    body = f'''<!doctype html>
<html lang="en-AU"><body style="margin:0;padding:0;background:#f3f1eb;color:#18202e;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f1eb;padding:24px 8px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;text-align:left">
<tr><td style="background:#18202e;border-bottom:3px solid #f0a23c;padding:20px 28px;color:#ffffff;font-weight:800;font-style:italic;font-size:20px;letter-spacing:.3px">TERMITE<span style="font-size:10px;display:block;font-style:normal;letter-spacing:1.4px;color:#d8dee8;margin-top:4px">&amp; PEST CONTROL</span></td></tr>
<tr><td style="padding:28px 28px 8px;font-size:16px;line-height:1.55">
<h1 style="margin:0 0 15px;font-size:26px;line-height:1.2;letter-spacing:-.5px">{html.escape(action_en)}</h1>
<p style="margin:0 0 12px">Hi {name},</p><p style="margin:0 0 14px">{intro_en}</p>
<p style="margin:0 0 4px;color:#536073;font-size:13px">Email</p><p style="margin:0 0 14px;font-weight:700;overflow-wrap:anywhere">{address}</p>
<p style="margin:0 0 4px;color:#536073;font-size:13px">Temporary password</p>
<p style="margin:0 0 18px;padding:14px 16px;border-left:4px solid #f0a23c;border-radius:0 8px 8px 0;background:#f5f3ee;font:700 21px/1.4 Consolas,Menlo,monospace;letter-spacing:1px;overflow-wrap:anywhere">{token}</p>
<p style="margin:0 0 18px">Sign in at <a href="{url}" style="color:#9a5600;font-weight:700">{url}</a>. For your security, you must set a new password before using the dashboard.</p>
<hr style="border:0;border-top:1px solid #dde1e7;margin:22px 0 20px">
<div lang="zh-Hans" style="font-family:'Microsoft YaHei',Arial,sans-serif">
<h2 style="margin:0 0 14px;font-size:22px;line-height:1.35">{html.escape(action_zh)}</h2>
<p style="margin:0 0 12px">您好，{name}：</p><p style="margin:0 0 14px">{intro_zh}</p>
<p style="margin:0 0 18px">登录邮箱 <strong>{address}</strong>，打开 <a href="{url}" style="color:#9a5600;font-weight:700">{url}</a>，输入上面的临时密码。为保障账号安全，登录后必须先设置新密码，才能使用后台。</p>
</div></td></tr>
<tr><td style="padding:15px 28px;background:#18202e;color:#ccd5e2;font-size:12px;line-height:1.6">X Termite &amp; Pest Control · Adelaide, South Australia</td></tr>
</table></td></tr></table></body></html>'''
    message = EmailMessage()
    message['Subject'] = subject
    message['From'] = f'X Termite & Pest Control <{config["sender"]}>'
    message['To'] = to_email
    message['Date'] = formatdate(localtime=False)
    message['Message-ID'] = make_msgid(domain='xtermitepest.local')
    message.set_content(plain)
    message.add_alternative(body, subtype='html')
    return message


def send_temporary_password(to_name, to_email, temporary, reset=False):
    config = configuration()
    message = _message(to_name, to_email, temporary, reset, config)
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
            client.send_message(message)
        finally:
            try:
                client.quit()
            except Exception:
                client.close()
    except (smtplib.SMTPException, OSError):
        raise MailDeliveryError('temporary password email was not accepted by SMTP') from None
