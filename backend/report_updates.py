"""Append-only, untrusted change proposals. No report data or execution."""
import hashlib
import json
import re

from flask import request, abort
import audit

BASE = '/api/integrations/claude/pest-report'
HEADERS = {'Cache-Control': 'private, no-store'}
FIELDS = {'change_id': 36, 'version': 80, 'title': 160, 'reason': 1200,
          'changes': 4000, 'fields': 1800, 'acceptance': 1800, 'tests': 1200}
UUID = r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'


def body(schema):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.keys() != schema.keys():
        abort(400)
    for key, value in data.items():
        if (not isinstance(value, str) or not value.strip() or len(value) > schema[key]
                or re.search(r'[\x00-\x08\x0b-\x1f\x7f-\x9f\ud800-\udfff]', value)):
            abort(400)
    return data


def register(app, db, identity):
    def admin(cur):
        uid, role = identity(cur)
        if role != 'admin':
            abort(403)
        return uid

    @app.post(BASE + '/writers')
    def manage_writer():
        with db() as conn, conn.cursor() as cur:
            conn.begin()
            uid = admin(cur)
            data = body({'fingerprint': 64, 'action': 7})
            fp, action = data['fingerprint'], data['action']
            if action not in ('approve', 'revoke') or not re.fullmatch('[a-f0-9]{64}', fp):
                abort(400)
            enabled = action == 'approve'
            cur.execute('SELECT enabled FROM report_writers WHERE fingerprint=%s FOR UPDATE', (fp,))
            row = cur.fetchone()
            if not row and not enabled:
                abort(404)
            if not row or row[0] != enabled:
                cur.execute("""INSERT INTO report_writers VALUES (%s,%s,%s,UTC_TIMESTAMP())
                    ON DUPLICATE KEY UPDATE enabled=%s,granted_by=%s,changed_at=UTC_TIMESTAMP()""",
                            (fp, enabled, uid, enabled, uid))
                audit.record(cur, uid, 'settings', 'report_writer_' + action, 'report_writer',
                             fp, fp[:12], 'Report log access: ' + action,
                             '报告日志投稿权限：' + ('授权' if enabled else '撤销'))
            conn.commit()
        return {'enabled': enabled}, 200, HEADERS

    @app.post(BASE + '/updates')
    def submit_update():
        match = re.fullmatch('Bearer (xtpr_[a-f0-9]{64})', request.headers.get('Authorization', ''))
        if not match:
            abort(401)
        fp = hashlib.sha256(match[1].encode()).hexdigest()
        with db() as conn, conn.cursor() as cur:
            conn.begin()
            cur.execute('SELECT enabled FROM report_writers WHERE fingerprint=%s FOR UPDATE', (fp,))
            if cur.fetchone() != (1,):
                abort(403)
            data = body(FIELDS)
            change = data['change_id']
            if not re.fullmatch(UUID, change):
                abort(400)
            cur.execute('SELECT id,content FROM report_updates WHERE fingerprint=%s AND change_id=%s',
                        (fp, change))
            prior = cur.fetchone()
            if prior:
                if json.loads(prior[1]) != data:
                    abort(409)
                return {'id': prior[0], 'change_id': change}, 200, HEADERS
            cur.execute("""SELECT COUNT(*) FROM report_updates WHERE fingerprint=%s
                           AND received_at >= UTC_TIMESTAMP() - INTERVAL 1 HOUR""", (fp,))
            if cur.fetchone()[0] >= 30:
                abort(429)
            cur.execute('INSERT INTO report_updates(fingerprint,change_id,received_at,content) '
                        'VALUES(%s,%s,UTC_TIMESTAMP(),%s)', (fp, change, json.dumps(data)))
            number = cur.lastrowid
            audit.record(cur, None, 'settings', 'report_update_received', 'report_update',
                         str(number), fp[:12], 'Report proposal received from ' + fp[:12],
                         '收到除虫报告改动建议，来源指纹 ' + fp[:12])
            conn.commit()
        return {'id': number, 'change_id': change}, 201, HEADERS

    @app.get(BASE + '/updates')
    def list_updates():
        with db() as conn, conn.cursor() as cur:
            admin(cur)
            cursor = request.args.get('after', '0')
            if not re.fullmatch('[0-9]{1,18}', cursor):
                abort(400)
            cur.execute("""SELECT id, fingerprint, received_at, content FROM report_updates
                           WHERE id>%s ORDER BY id LIMIT 25""", (int(cursor),))
            items = [dict(id=n, fingerprint=fp, received_at=date.isoformat()+'Z',
                          proposal=json.loads(raw)) for n, fp, date, raw in cur.fetchall()]
        return {'updates': items}, 200, HEADERS
