"""Python 3.9+. Only sends an explicitly named, validated change note."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
import urllib.error
import urllib.request
import uuid

URL = 'https://db.xtermitepest.com.au/api/integrations/claude/pest-report/updates'
KEY = Path.home() / '.xt-pest-sync' / 'writer'
LIMITS = {'change_id': 36, 'version': 80, 'title': 160, 'reason': 1200,
          'changes': 4000, 'fields': 1800, 'acceptance': 1800, 'tests': 1200}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['init', 'new', 'check', 'send'])
    parser.add_argument('file', nargs='?', type=Path)
    args = parser.parse_args()
    if args.action == 'init':
        KEY.parent.mkdir(mode=0o700, exist_ok=True)
        if not KEY.exists():
            with os.fdopen(os.open(KEY, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as out:
                out.write('xtpr_' + secrets.token_hex(32))
        print('Public fingerprint:', hashlib.sha256(KEY.read_bytes()).hexdigest())
        return
    if not args.file:
        parser.error('Specify a JSON file')
    if args.action == 'new':
        data = dict.fromkeys(LIMITS, '')
        data['change_id'] = str(uuid.uuid4())
        with args.file.open('x', encoding='utf8') as out:
            json.dump(data, out, indent=2)
        return
    data = json.loads(args.file.read_text(encoding='utf-8-sig'))
    if not isinstance(data, dict) or data.keys() != LIMITS.keys():
        sys.exit('Unexpected fields')
    for key, limit in LIMITS.items():
        text = data[key]
        if not isinstance(text, str) or not text.strip() or len(text) > limit or any(
                (ord(c) < 32 and c != '\n') or 127 <= ord(c) <= 159 for c in text):
            sys.exit('Invalid field: ' + key)
    change = uuid.UUID(data['change_id'])
    if change.version != 4 or str(change) != data['change_id']:
        sys.exit('Invalid change_id')
    raw = json.dumps(data, ensure_ascii=False).encode()
    if len(raw) > 16384:
        sys.exit('Shorten note to 16 KiB')
    if args.action == 'check':
        print('Format OK. Review for private data before sending.')
        return
    token = KEY.read_text()
    if token in raw.decode():
        sys.exit('Remove credential')
    req = urllib.request.Request(URL, raw, {'Authorization': 'Bearer ' + token,
                                            'Content-Type': 'application/json'})
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=15) as response:
            receipt = json.load(response)
            if response.status not in (200, 201) or receipt.get('change_id') != str(change):
                sys.exit('Receipt not confirmed')
            print('Received', int(receipt['id']), change)
    except urllib.error.HTTPError as exc:
        sys.exit('HTTP ' + str(exc.code) + '. Keep the note for review.')
    except (OSError, ValueError):
        sys.exit('Receipt unknown. Keep the original note and ID.')


if __name__ == '__main__':
    main()
