"""Integration check. Requires an empty xt_test_updates database, never uses xt."""
import hashlib
import secrets
import uuid
from pathlib import Path
from unittest.mock import patch
import pymysql
import xtapi
from report_updates import BASE, FIELDS

real_connect = pymysql.connect


def isolated(**kwargs):
    kwargs['database'] = 'xt_test_updates'
    return real_connect(**kwargs)


def check():
    with xtapi.db() as conn, conn.cursor() as cur:
        schema = Path('schema.sql').read_text().splitlines()
        for statement in schema[:2]:
            cur.execute(statement)
        cur.execute('ALTER TABLE users ADD must_change_password BOOLEAN DEFAULT FALSE')
        for prefix in ('0025', '0029', '0030'):
            cur.execute(next(Path('migrations').glob(prefix+'*.sql')).read_text())
        for role in ('staff', 'admin'):
            cur.execute('INSERT INTO users(id,email,name,role) VALUES(%s,%s,%s,%s)',
                        (role,role+'@example.invalid',role,role))
            cur.execute('INSERT INTO sessions VALUES(%s,%s,UTC_TIMESTAMP()+INTERVAL 1 HOUR)',
                        (xtapi.digest(role), role))
    client = xtapi.app.test_client()
    writer = xtapi.app.test_client()
    token = 'xtpr_' + secrets.token_hex(32)
    auth = {'Authorization': 'Bearer ' + token}
    permit = {'fingerprint': hashlib.sha256(token.encode()).hexdigest(), 'action': 'approve'}
    proposal = dict.fromkeys(FIELDS, '测试')
    proposal['change_id'] = str(uuid.uuid4())
    path = BASE + '/updates'
    writers = BASE + '/writers'
    assert writer.get(path, headers=auth).status_code == 401
    assert writer.post(path, json=proposal).status_code == 401
    assert writer.post(path, headers=auth, json=proposal).status_code == 403
    client.set_cookie('__Host-xt', 'staff')
    assert client.get(path).status_code == 403
    assert client.post(writers,json=permit).status_code == 403
    client.set_cookie('__Host-xt', 'admin')
    assert client.post(writers,json=permit).status_code == 200
    assert writer.post(path,headers=auth,json=dict(proposal,file='x')).status_code == 400
    assert writer.post(path,headers=auth,json=dict(proposal,title='a'*17000)).status_code == 413
    for status in (201, 200):
        response = writer.post(path,headers=auth,json=proposal)
        assert response.status_code == status and response.json['id'] == 1
    assert writer.post(path,headers=auth,json=dict(proposal,title='changed')).status_code == 409
    assert client.get(path).json['updates'][0]['proposal'] == proposal
    assert not client.get(path+'?after=1').json['updates']
    assert client.post(writers,json=dict(permit,action='revoke')).status_code == 200
    assert writer.post(path,headers=auth,json=proposal).status_code == 403
    with xtapi.db() as conn, conn.cursor() as cur:
        cur.execute('SELECT COUNT(*) FROM audit_logs')
        assert cur.fetchone()[0] == 3
    print('PASS permissions, payload, idempotency, cursor, revocation and audit')


if __name__ == '__main__':
    with patch.object(pymysql, 'connect', isolated):
        check()
