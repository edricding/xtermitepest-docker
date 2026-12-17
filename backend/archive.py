"""Private service objects. Never accept object names from HTTP clients."""
from datetime import datetime, timezone
import hashlib
import io
import os
import uuid
from functools import lru_cache
from pathlib import Path

from flask import abort
from PIL import Image, UnidentifiedImageError

@lru_cache
def bucket():
    from google.cloud import storage
    return storage.Client().bucket(os.environ['XT_ARCHIVE_BUCKET'])

def put(key, data, mime):
    root = os.getenv('XT_ARCHIVE_DIR')
    if root:
        path = Path(root) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('xb') as file:
            file.write(data)
    else:
        bucket().blob(key).upload_from_string(data, content_type=mime,
            if_generation_match=0, timeout=30, checksum='auto')
    return key

def get(key):
    if not key.startswith('services/') or '..' in key:
        abort(404)
    root = os.getenv('XT_ARCHIVE_DIR')
    if root:
        return (Path(root) / key).read_bytes()
    return bucket().blob(key).download_as_bytes(timeout=30)

def batch_id():
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    return stamp + '-' + uuid.uuid4().hex

def prefix(service):
    day = service['day'].replace('-', '/')
    return f"services/{day}/{service['code']}"

def image(file, kind):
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
            out=io.BytesIO()
            img.save(out, 'PDF', resolution=max(img.width/8.27,img.height/195), quality=95)
            return out.getvalue(), 'pdf', 'application/pdf'
        if kind=='signature' and img.format!='PNG': abort(400)
        img.verify()
        return data, img.format.lower(), Image.MIME[img.format]
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError):
        abort(400)

def photos(service, phase, files):
    if not 1<=len(files)<=20: abort(400)
    batch=batch_id()
    rows=[]
    for index,file in enumerate(files,1):
        data, ext, mime=image(file,'photo')
        uid=uuid.uuid4().hex
        name=f"{prefix(service)}/photos/{phase}/{batch}/{index:02}.{ext}"
        rows.append((uid,service['id'],phase,put(name,data,mime)))
    return rows

def signed(service, form):
    png,_,_=image(form.get('signature'),'signature')
    pdf,_,_=image(form.get('page'),'page')
    uid=uuid.uuid4().hex
    base=f"{prefix(service)}/initial-inspection/{batch_id()}"
    signature=put(base+'/signature.png',png,'image/png')
    report=put(base+'/'+service['code']+'-signed.pdf',pdf,'application/pdf')
    return uid,signature,report,hashlib.sha256(pdf).digest()
