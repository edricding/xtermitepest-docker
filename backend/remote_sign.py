"""Capability links for one Service Quote. Never accept client report data."""
import hashlib
import io
import json
import secrets
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from flask import request, abort, Response
from PIL import Image, ImageDraw, ImageFont, ImageOps
import archive, audit, mailer, notifications, site_config

def pricing_notice(r, zh):
    if r.get('termsVersion') == 2:
        if zh:
            return '此报价涵盖上列服务。任何额外工作均会单独报价，并在获得您同意后再开始。'
        return 'This price covers the services listed above. Any extra work will be quoted separately and needs your approval before we start.'
    mode = r.get('quoteMode')
    if r.get('quoteNo'):
        if zh:
            origin='远程报价未经现场勘测，方案与费用可能按现场情况调整。' if mode=='remote' else '现场报价。'
            return origin+'报价依据已提供的信息及报价时已知的现场情况，仅供参考。最终价格以实际施工与验收为准。额外工作或费用将在施工前与您确认。'
        origin='Remote quote. No site inspection at quotation. Treatment and cost may change after inspection. ' if mode=='remote' else 'On-site quote. '
        return origin+'This estimate reflects the information provided and conditions known at quotation. Final pricing depends on the work and final review. We will confirm extra work and charges with you before proceeding.'
    if zh:
        title = {'onsite':'现场勘探报价','remote':'远程报价'}.get(mode,'报价说明')
        extra = '远程报价以现场实际情况为准，费用可能调整。' if mode == 'remote' else ''
        return title+'：'+extra+'当前报价仅供参考，最终价格以实际作业及验收结果为准。'
    title = {'onsite':'On-site quote','remote':'Remote quote'}.get(mode,'Pricing')
    extra = 'Site conditions may change the cost of this remote quote. ' if mode == 'remote' else ''
    return title+'. '+extra+'This estimate is for reference only. The final price depends on the work performed and the final inspection results.'

def consent(r, zh):
    total = r['quote']
    if r.get('termsVersion') == 2:
        if zh:
            return f'我已接受此报价，并授权按上列内容施工，总计 {total} 澳元。'
        return f'I accept this quote and authorize the work listed above for a total of AUD ${total}.'
    if zh:
        return f"我已知晓并理解以上报价说明。我同意按所述方案开始作业，预估费用为 {total} 澳元。"
    return f"I understand the pricing notice and authorise the proposed work at an estimated cost of AUD ${total}."

def signed_terms(r, zh):
    return pricing_notice(r, zh)+' '+consent(r, zh)

def send(site, report, address, link, signed):
    config = mailer.configuration(site)
    company = site['company']
    title = 'Signed Service Quote' if signed else 'Your signature is requested'
    fields = dict(title=title, category='SERVICE QUOTE', preheader=title,
        greeting='Hello '+report['customer']+',',
        message='Your signed Service Quote is ready.' if signed else 'Please review the proposed treatment and quote before signing.',
        detail_title=report['code'], detail_text='AUD $'+report['quote'],detail_note='',
        detail_footer='Keep this personal link private.',
        instructions='You can download the signed PDF.' if signed else 'Sign within seven days. Anyone with this link can sign.',
        action_url=link,action_label='View signed PDF' if signed else 'Review and sign',
        closing='Kind regards,',sender=company['name'],phone=company['phone'],contact=company['email'],
        origin=config['origin'],host=mailer.urlsplit(config['origin']).netloc)
    plain='\n'.join(fields[k] for k in ('greeting','message','instructions','detail_footer','action_url'))
    message=mailer._render(config,mailer.preferences(site),fields,'X Termite | '+title,plain,address)
    mailer._deliver(config,message)

def build(report, keys, signer, terms, signed_at):
    unsigned=signer is None
    if not unsigned:
        data=archive.image(request.files.get('signature'),'signature')[0]
        with Image.open(io.BytesIO(data)) as src:
            if src.width>2000 or src.height>1000: abort(400)
            rgba=src.convert('RGBA')
            mark=Image.new('RGB',src.size,'white')
            mark.paste(rgba,mask=rgba.getchannel('A'))
        bounds=mark.convert('L').point(lambda x:255 if x<140 else 0).getbbox()
        if not bounds or bounds[2]-bounds[0]<15 or bounds[3]-bounds[1]<5: abort(400)
        png=io.BytesIO()
        mark.save(png,'PNG')
        tile,qr_hash=archive.make_qr()
    if report.get('quoteNo'):
        from service_paper import paper
        zh = not unsigned and terms == signed_terms(report,True)
        approval=None if unsigned else (signer,signed_at.replace(tzinfo=timezone.utc).astimezone(ZoneInfo('Australia/Adelaide')).strftime('%d %b %Y %H:%M %Z'),mark.crop(bounds),tile,consent(report, zh))
        pdf=paper(dict(report,notice=pricing_notice(report,zh)),approval=approval)
    else:
        pages=[]
        ink='#19283b'
        font='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
        body=ImageFont.truetype(font,26)
        bold=ImageFont.truetype('DejaVuSans-Bold.ttf',26)
        def page():
            img=Image.new('RGB',(1240,1754),'white')
            pages.append(img)
            d=ImageDraw.Draw(img)
            d.rectangle((70,62,82,100),fill='#efa137')
            d.text((100,64),'SERVICE QUOTE   /   VOID - UNSIGNED' if unsigned else 'SERVICE QUOTE',font=bold,fill=ink)
            d.text((1160,64),report['code'],anchor='rt',font=body,fill=ink)
            d.text((70,1670),'X TERMITE   /   '+str(len(pages)),font=bold,fill=ink)
            return d,140
        draw,y=page()
        def room(h):
            nonlocal draw,y
            if y+h>1620: draw,y=page()
        def line(value,heading=False):
            nonlocal y
            face=bold if heading else body
            if heading: y+=14
            for part in str(value).splitlines():
                while part:
                    n=min(len(part),90)
                    while n>1 and face.getlength(part[:n])>1090: n-=1
                    if n<len(part) and part[n-1].isascii() and part[n].isascii() and part[n-1].isalnum() and part[n].isalnum():
                        n=part.rfind(" ",0,n)+1 or n
                    room(86 if heading else 42)
                    draw.text((70,y),part[:n],font=face,fill=ink if heading else '#344258')
                    y+=41
                    part=part[n:]
        c=report['company']
        line(c['name']+'   |   '+c['phone']+'   |   '+c['email'])
        for title,key in [('Customer','customer'),('Service address','place'),('Technician','technician'),
                          ('Pest type','pest'),('Pest issues','diagnosis'),('Proposed treatment','work')]:
            line(title,True)
            line(report[key])
            if key=='place': line(report['day']+'   '+report['time']+'   Adelaide')
        line('Quote / AUD',True)
        for item in report['items']:
            line(f"{item['description']}    {item['qty']} x ${item['unit']}")
        if float(report.get('discount',0)):
            from decimal import Decimal
            line(f"Subtotal AUD ${Decimal(report['quote'])+Decimal(report['discount']):.2f}")
            line('Discount -AUD $'+report['discount']+'   '+report['discountReason'])
        line('Total AUD $'+report['quote']+'   /   '+('Card (pay on the day)' if report['payment']=='card' else 'Cash' if report['payment']=='cash' else 'Bank transfer'),True)
        for key in keys:
            with Image.open(io.BytesIO(archive.get(key))) as pic:
                pic.thumbnail((1030,480))
                photo=ImageOps.exif_transpose(pic)
                photo.thumbnail((1030,480))
                room(photo.height+80)
                line('Before treatment',True)
                pages[-1].paste(photo,(70,y))
                y+=photo.height+16
        if not unsigned:
            room(620)
            line('Electronic approval',True)
            line(terms)
            line(signer)
            line(signed_at.replace(tzinfo=timezone.utc).astimezone(ZoneInfo('Australia/Adelaide')).strftime('%d %b %Y %H:%M %Z'))
            room(210)
            mark=mark.crop(bounds)
            mark.thumbnail((610,180))
            pages[-1].paste(mark,(70,y))
            pages[-1].paste(tile.resize((200,200),Image.Resampling.NEAREST),(960,y))
        buf=io.BytesIO()
        pages[0].save(buf,'PDF',resolution=150,quality=92,save_all=True,append_images=pages[1:])
        pdf=buf.getvalue()
    base=archive.prefix(report)+'/initial-inspection/'+archive.batch_id()
    if unsigned:
        return archive.put(base+"/void-unsigned.pdf",pdf,"application/pdf"),hashlib.sha256(pdf).digest()
    sig=archive.put(base+'/signature.png',png.getvalue(),'image/png')
    key=archive.put(base+'/'+report['code']+'-signed.pdf',pdf,'application/pdf')
    archive.save_qr(key,tile)
    return sig,key,hashlib.sha256(pdf).digest(),qr_hash
