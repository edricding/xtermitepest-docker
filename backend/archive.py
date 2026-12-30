"""Private service objects. Never accept object names from HTTP clients."""
from datetime import datetime, timezone
import hashlib
import io
import os
import uuid
import secrets
import json
from urllib.parse import urlsplit
import qrcode
from functools import lru_cache
from pathlib import Path

from flask import abort
from PIL import Image, UnidentifiedImageError

@lru_cache
def bucket():
    from google.cloud import storage
    return storage.Client().bucket(os.environ['XT_ARCHIVE_BUCKET'])

def storage_retry():
    from google.cloud.storage.retry import DEFAULT_RETRY
    return DEFAULT_RETRY.with_timeout(8)

def put(key, data, mime):
    root = os.getenv('XT_ARCHIVE_DIR')
    if root:
        path = Path(root) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('xb') as file:
            file.write(data)
    else:
        bucket().blob(key).upload_from_string(data, content_type=mime,
            if_generation_match=0, timeout=(4,25), retry=None, checksum='auto')
    return key

def get_private(key, prefix):
    if not key.startswith(prefix) or '..' in key or '\\' in key:
        abort(404)
    root = os.getenv('XT_ARCHIVE_DIR')
    if root:
        return (Path(root) / key).read_bytes()
    return bucket().blob(key).download_as_bytes(timeout=(4,15), retry=storage_retry())

class ArchiveUnavailable(Exception):
    pass

def get(key):
    from google.api_core.exceptions import GoogleAPIError
    from google.auth.exceptions import GoogleAuthError
    from requests.exceptions import RequestException
    try:
        return get_private(key,'services/')
    except (OSError, GoogleAPIError, GoogleAuthError, RequestException) as error:
        raise ArchiveUnavailable(type(error).__name__) from None

def fixture_directory():
    """Use the isolated stack's file mount only for an explicit browser test run."""
    if os.getenv('XT_ENV') == 'ci' and os.getenv('XT_CI_KEEP_FILES') == '1':
        from contextlib import nullcontext
        return nullcontext(os.environ['XT_ARCHIVE_DIR'])
    from tempfile import TemporaryDirectory
    return TemporaryDirectory()

def batch_id():
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    return stamp + '-' + uuid.uuid4().hex

def prefix(service):
    day = service['day'].replace('-', '/')
    return f"services/{day}/{service['code']}"

def make_qr():
    origin=os.environ['XT_PUBLIC_ORIGIN'].rstrip('/')
    parts=urlsplit(origin)
    if not parts.hostname or parts.username or parts.path or parts.query or parts.fragment:
        raise ValueError('Invalid public origin')
    if parts.scheme!='https' and not (parts.scheme=='http' and parts.hostname in ('localhost','127.0.0.1')):
        raise ValueError('Public PDF links require HTTPS')
    token=secrets.token_urlsafe(24)
    url=origin+'/api/pdf/'+token
    code=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,box_size=1,border=4)
    code.add_data(url)
    code.make(fit=True)
    tile=code.make_image(fill_color='black',back_color='white').get_image().convert('RGB')
    return tile,hashlib.sha256(token.encode()).digest()

def stamp(img,tile,box):
    try:
        x,y,size=json.loads(box)
        if not all(type(n) is int for n in (x,y,size)): abort(400)
    except (ValueError,TypeError):
        abort(400)
    if min(x,y)<0 or x+size>img.width or y+size>img.height or size<tile.width*2:
        abort(400)
    width=size//tile.width*tile.width
    inset=(size-width)//2
    img.paste(tile.resize((width,width),Image.Resampling.NEAREST),(x+inset,y+inset))

def save_qr(key,tile):
    data=io.BytesIO()
    tile.resize((tile.width*8,tile.height*8),Image.Resampling.NEAREST).save(data,'PNG')
    put(key+'.qr.png',data.getvalue(),'image/png')

def image(file, kind, tile=None, box=None):
    if not file:
        abort(400)
    data = file.read(20*1024*1024+1)
    if len(data)>20*1024*1024:
        abort(413)
    try:
        img = Image.open(io.BytesIO(data), formats=['JPEG','PNG','WEBP','AVIF'])
        if img.width*img.height > {'page':12500000,'signature':4000000,'photo':50000000}[kind]:
            abort(413)
        if kind=='page':
            if img.format!='JPEG' or img.mode!='RGB': abort(400)
            stamp(img,tile,box)
            out=io.BytesIO()
            img.save(out, 'PDF', resolution=max(img.width/8.27,img.height/195), quality=95)
            return out.getvalue(), 'pdf', 'application/pdf'
        if kind=='signature' and img.format!='PNG': abort(400)
        img.verify()
        return data, img.format.lower(), Image.MIME[img.format]
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError):
        abort(400)

def photos(service, phase, files):
    if len(files)>20: abort(400)
    batch=batch_id()
    rows=[]
    for index,file in enumerate(files,1):
        data, ext, mime=image(file,'photo')
        uid=uuid.uuid4().hex
        name=f"{prefix(service)}/photos/{phase}/{batch}/{index:02}.{ext}"
        rows.append((uid,service['id'],phase,put(name,data,mime)))
    return rows

def signed(service, form, box):
    tile,token_hash=make_qr()
    png,_,_=image(form.get('signature'),'signature')
    pdf,_,_=image(form.get('page'),'page',tile,box)
    uid=uuid.uuid4().hex
    base=f"{prefix(service)}/initial-inspection/{batch_id()}"
    signature=put(base+'/signature.png',png,'image/png')
    report=put(base+'/'+service['code']+'-signed.pdf',pdf,'application/pdf')
    save_qr(report,tile)
    return uid,signature,report,hashlib.sha256(pdf).digest(),token_hash
