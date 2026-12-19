"""Customer identity normalization, duplicate matching, confirmation challenges and audit.

The raw customer phone/email remain the display source of truth. Only these normalized
columns are compared, and they have ordinary (not unique) indexes because two people
may deliberately share a phone or email after confirming a duplicate record.
"""
import hashlib
import hmac
import json
import re
import secrets


TOKEN_TTL_MINUTES = 15
REASON_MAX = 500
_PHONE_FORMATTING = re.compile(r'[\s.()\-]+')
_AU_SIGNIFICANT = re.compile(r'(?:[2-478]\d{8}|13\d{4}|1[38]00\d{6})')


def normalize_email(value):
    """Case-insensitive matching key; blank email never participates in matching."""
    text = (value or '').strip().lower()
    return text or None


def _valid_au_significant(value):
    return bool(_AU_SIGNIFICANT.fullmatch(value))


def normalize_phone(value):
    """Return an E.164-style key for Australian numbers, or a conservative fallback.

    Formatting is ignored only for spaces, dots, parentheses and hyphens. Australian
    national numbers (including fixed lines) and +61/0061 equivalents share one key.
    Other +international numbers retain their + prefix. Unrecognizable/short values
    return None rather than collapsing unrelated free text. The raw value is untouched.
    """
    text = (value or '').strip()
    compact = _PHONE_FORMATTING.sub('', text)
    if not compact or not compact.isascii() or len(compact) > 17:
        return None
    if compact.startswith('+'):
        digits = compact[1:]
        if not digits.isdigit():
            return None
        if digits.startswith('61'):
            significant = digits[2:]
            if significant.startswith('0'):
                significant = significant[1:]
            return '+61' + significant if _valid_au_significant(significant) else None
        return '+' + digits if 8 <= len(digits) <= 15 else None
    if not compact.isdigit():
        return None
    if compact.startswith('0061'):
        significant = compact[4:]
        if significant.startswith('0'):
            significant = significant[1:]
        return '+61' + significant if _valid_au_significant(significant) else None
    if compact.startswith('0'):
        # Australian mobile 04..., and geographic fixed lines 02/03/07/08...
        return '+61' + compact[1:] if re.fullmatch(r'0[2-478]\d{8}', compact) else None
    if re.fullmatch(r'(?:13\d{4}|1[38]00\d{6})', compact):
        return '+61' + compact
    # Do not guess a missing Australian leading zero or rewrite another country's local
    # format. Identical non-formatted digit strings can still match conservatively.
    return compact if re.fullmatch(r'\d{8,15}', compact) else None


def find_matches(cur, phone_normalized, email_normalized, exclude_id=None, lock=False):
    """Find customers whose normalized phone OR email matches; never match name/address."""
    clauses, params = [], []
    if phone_normalized:
        clauses.append('phone_normalized=%s')
        params.append(phone_normalized)
    if email_normalized:
        clauses.append('email_normalized=%s')
        params.append(email_normalized)
    if not clauses:
        return []
    sql = ("SELECT id,name,phone,email,address,avatar,phone_normalized,email_normalized "
           "FROM customers WHERE (" + ' OR '.join(clauses) + ")")
    if exclude_id is not None:
        sql += ' AND id<>%s'
        params.append(str(exclude_id))
    sql += ' ORDER BY name,id'
    if lock:
        sql += ' FOR UPDATE'
    cur.execute(sql, tuple(params))
    matches = []
    for uid, name, phone, email, address, avatar, stored_phone, stored_email in cur.fetchall():
        reasons = []
        if phone_normalized and stored_phone == phone_normalized:
            reasons.append('phone')
        if email_normalized and stored_email == email_normalized:
            reasons.append('email')
        # MySQL may compare accents as equal. Only exact normalized keys count.
        if not reasons:
            continue
        matches.append(dict(id=uid, name=name, phone=phone, email=email or '',
                            address=address, avatar=avatar or 'default', matched=reasons))
    return matches


def matches_digest(matches):
    """Digest the exact match result currently shown to a user."""
    canonical = json.dumps(matches, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()


def input_digest(phone_value, email_value):
    """Bind confirmation to the exact (trimmed) form values the user saw, not only their normalized key."""
    canonical = json.dumps([phone_value, email_value], ensure_ascii=False)
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()


def _token_hash(token):
    return hashlib.sha256(token.encode('ascii')).digest()


def issue_challenge(cur, actor, action, target_id, phone_normalized, email_normalized,
                    matches, phone_value, email_value):
    """Persist a short-lived, actor/action/input/match-bound confirmation challenge."""
    cur.execute("""DELETE FROM customer_duplicate_challenges
                   WHERE expires_at<=UTC_TIMESTAMP() OR used_at IS NOT NULL""")
    token = secrets.token_urlsafe(32)
    token_hash = _token_hash(token)
    cur.execute("""INSERT INTO customer_duplicate_challenges
        (token_hash,actor_id,action,target_id,phone_normalized,email_normalized,
         match_digest,input_digest,created_at,expires_at)
        VALUES(%s,%s,%s,%s,%s,%s,%s,%s,UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL %s MINUTE)""",
        (token_hash, actor, action, target_id, phone_normalized, email_normalized,
         matches_digest(matches), input_digest(phone_value, email_value), TOKEN_TTL_MINUTES))
    cur.execute("""SELECT DATE_FORMAT(expires_at,'%%Y-%%m-%%dT%%H:%%i:%%sZ')
                   FROM customer_duplicate_challenges WHERE token_hash=%s""", (token_hash,))
    return token, cur.fetchone()[0]


def duplicate_payload(cur, actor, action, target_id, phone_normalized, email_normalized,
                      matches, phone_value, email_value):
    """Conflict body for a missing/stale confirmation; always includes a fresh challenge."""
    token, expires_at = issue_challenge(
        cur, actor, action, target_id, phone_normalized, email_normalized, matches,
        phone_value, email_value)
    return dict(error='duplicate_customers', action=action, matches=matches,
                confirmationToken=token, expiresAt=expires_at)


def _same_optional(left, right):
    return (left is None and right is None) or (left is not None and right is not None and str(left) == str(right))


def valid_confirmation(cur, token, actor, action, target_id,
                       phone_normalized, email_normalized, matches, phone_value, email_value):
    """Check that a token is unused, live and still bound to this exact actor/input/result."""
    if not isinstance(token, str) or not 20 <= len(token) <= 200:
        return False
    try:
        token_hash = _token_hash(token)
    except UnicodeEncodeError:
        return False
    cur.execute("""SELECT actor_id,action,target_id,phone_normalized,email_normalized,match_digest,input_digest
                   FROM customer_duplicate_challenges
                   WHERE token_hash=%s AND used_at IS NULL AND expires_at>UTC_TIMESTAMP()
                   FOR UPDATE""", (token_hash,))
    row = cur.fetchone()
    if not row:
        return False
    stored_actor, stored_action, stored_target, stored_phone, stored_email, stored_digest, stored_input = row
    return (stored_actor == actor and stored_action == action
            and _same_optional(stored_target, target_id)
            and _same_optional(stored_phone, phone_normalized)
            and _same_optional(stored_email, email_normalized)
            and hmac.compare_digest(stored_digest, matches_digest(matches))
            and hmac.compare_digest(stored_input, input_digest(phone_value, email_value)))


def record_confirmation(cur, token, customer_id, actor, action, reason, matches):
    """Consume the challenge once and append the actor/reason/matched-ID audit row."""
    token_hash = _token_hash(token)
    cur.execute("""UPDATE customer_duplicate_challenges
                   SET used_at=UTC_TIMESTAMP() WHERE token_hash=%s AND used_at IS NULL""",
                (token_hash,))
    if cur.rowcount != 1:
        return False
    cur.execute("""INSERT INTO customer_duplicate_confirmations
                   (customer_id,action,actor_id,reason,matched_customer_ids,confirmed_at)
                   VALUES(%s,%s,%s,%s,%s,UTC_TIMESTAMP())""",
                (customer_id, action, actor, reason, json.dumps([m['id'] for m in matches])))
    return True
