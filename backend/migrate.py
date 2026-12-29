"""Apply forward-only, retry-safe MySQL migrations under a database lock."""
from pathlib import Path
from hashlib import sha256
from xtapi import db

with db() as conn, conn.cursor() as cur:
    cur.execute("SELECT GET_LOCK('xt-schema', 30)")
    if cur.fetchone()[0] != 1:
        raise RuntimeError('Migration lock unavailable')
    cur.execute('''CREATE TABLE IF NOT EXISTS schema_migrations(
        version VARCHAR(160) PRIMARY KEY, checksum CHAR(64) NOT NULL,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)''')
    for file in sorted(Path(__file__).with_name('migrations').glob('*.sql')):
        sql = file.read_text(encoding='utf8')
        checksum = sha256(sql.encode()).hexdigest()
        cur.execute('SELECT checksum FROM schema_migrations WHERE version=%s',(file.name,))
        row = cur.fetchone()
        if row:
            if row[0] != checksum:
                raise RuntimeError('Changed migration: '+file.name)
            continue
        # MySQL DDL commits independently of the migration ledger.
        if file.name == '0035_active_child.sql':
            cur.execute("SHOW INDEX FROM services WHERE Key_name='one_active_child'")
            if not cur.fetchall():
                cur.execute(sql)
        else:
            cur.execute(sql)
        cur.execute('INSERT INTO schema_migrations(version,checksum) VALUES(%s,%s)',(file.name,checksum))
        print('Applied',file.name)
