"""Run from root cron on the VM. Never forward command output to the inbox."""
import fcntl
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import uuid

ROOT = Path('/opt/xt/server')
STATE = Path('.monitor.json')
ORIGIN = 'https://34.151.115.207'


def command(args, data=None):
    try:
        return subprocess.run(args, input=data, capture_output=True, text=True,
                              timeout=40, check=True).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return None


def probe(path, expected):
    args = ['curl', '--noproxy', '*', '--max-time', '6', '--silent', '-o', '/dev/null',
            '-w', '%{http_code}', '--connect-to', '34.151.115.207:443:127.0.0.1:443', ORIGIN + path]
    return command(args) == expected or command(args) == expected


def backup_problem(now):
    try:
        last = int(Path('.last').read_text().strip())
    except (ValueError, OSError):
        return True
    return Path('.backup-failed').exists() or not 0 <= now - last <= 15 * 86400


def checks(active, now):
    disk = shutil.disk_usage('/')
    used = int(100 * disk.used / disk.total)
    web = probe('/login.html', '200')
    api = probe('/api/directory', '401')
    return {'disk': used if used >= (80 if 'disk' in active else 85) else None,
            'backup': 1 if backup_problem(now) else None,
            'server': None if web and api else 1}


def advance(state, samples, now):
    active, queue = state['active'], state['queue']
    previous = state.get('checked', now)
    if now - previous > 900 and 'server' not in active:
        # An observation gap is not evidence of a website outage.
        queue.append(dict(issue='server', incident=uuid.uuid4().hex, started=previous,
                          ended=now, value=0, gap=True))
    state['checked'] = now
    for key, value in samples.items():
        if value is not None:
            if key not in active:
                active[key] = dict(issue=key, incident=uuid.uuid4().hex, started=now)
            active[key]['value'] = value
        elif key in active:
            queue.append(dict(active.pop(key), ended=now))


def save(state):
    tmp = STATE.with_suffix('.tmp')
    with tmp.open('w') as output:
        json.dump(state, output)
        output.flush()
        os.fsync(output.fileno())
    os.replace(tmp, STATE)


def main():
    os.chdir(ROOT)
    os.umask(0o077)
    with open('.monitor-lock', 'a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        state = json.loads(STATE.read_text()) if STATE.exists() else dict(active={}, queue=[])
        now = int(time.time())
        advance(state, checks(state['active'], now), now)
        save(state)
        events = state['queue'] + list(state['active'].values())
        if not events:
            return
        os.environ['XT_VERSION'] = Path('.current').read_text().strip()
        result = command(['docker-compose', '-p', 'server', '-f', 'images.yml', 'exec',
                          '-T', 'api', 'python', 'notifications.py', 'monitor'], json.dumps(events))
        if result != 'OK':
            raise SystemExit('Monitor delivery deferred until next check')
        state['queue'].clear()
        save(state)


if __name__ == '__main__':
    main()
