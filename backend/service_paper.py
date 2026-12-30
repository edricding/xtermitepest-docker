"""A4 archival copies for split quotes and site inspections."""
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont, ImageOps
import archive

@lru_cache(maxsize=1)
def brand_mark():
    with Image.open(Path(__file__).parent / 'template/email/images/xt-mark-dark.png') as mark:
        return mark.convert('RGBA').resize((78,78),Image.Resampling.LANCZOS)

INK='#16283b'
MUTE='#51647a'
ACCENT='#f5a52c'
PALE='#f1f5f8'

@lru_cache(48)
def font(size,bold,unicode):
    return ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc' if unicode else
        ('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'),size)

def paper(r,keys=(),approval=None):
    pages=[]
    quote='quoteNo' in r
    company=r['company']
    def text(x,y,s,size=26,bold=False,color=INK,right=False,width=1096):
        s=str(s)
        face=font(size,bold,not s.isascii())
        while face.getlength(s)>width and size>16:
            size-=1
            face=font(size,bold,not s.isascii())
        draw.text((x,y),s,font=face,fill=color,anchor='rt' if right else 'lt')
    def page(title):
        nonlocal draw,y
        img=Image.new('RGB',(1240,1754),'white')
        pages.append(img)
        draw=ImageDraw.Draw(img)
        img.paste(brand_mark(),(72,64),brand_mark())
        text(173,72,company['name'],27,True,width=475)
        text(173,112,company['phone']+'  /  '+company['email'],19,color=MUTE,width=475)
        text(1168,72,title,36,True,right=True,width=506)
        text(1168,120,'Quote no.  '+r['quoteNo'] if quote else r['number'],23,True,MUTE,True)
        draw.rectangle((72,166,1168,170),ACCENT)
        draw.line((72,1640,1168,1640),ACCENT,3)
        text(72,1661,company['name']+'   /   ABN '+company.get('abn','')+("   /   SA Pest Controller's License No. "+company['controllerLicense'] if quote and company.get('controllerLicense') else ''),19,True,width=940)
        text(72,1692,company['phone']+'   /   '+company['email'],19,color=MUTE,width=900)
        text(1168,1663,'PAGE  '+str(len(pages)).zfill(2),19,True,MUTE,True)
        y=207
    def room(n):
        if y+n>1604: page(title)
    def wrap(s,width=1096,size=25):
        for part in str(s).splitlines():
            while part:
                n=min(120,len(part))
                while n>1 and font(size,False,not part[:n].isascii()).getlength(part[:n])>width: n-=1
                if n<len(part) and ' ' in part[:n]: n=part.rfind(' ',0,n)+1
                yield part[:n]
                part=part[n:]
    def paragraph(s,color=INK,size=25):
        nonlocal y
        for line in wrap(s,size=size):
            room(size+12)
            text(72,y,line,size,color=color)
            y+=size+12
    def section(label):
        nonlocal y
        room(116)
        y+=18
        draw.rectangle((72,y,79,y+27),ACCENT)
        text(96,y,label,27,True)
        y+=49
    def pair(a,b,c,d):
        nonlocal y
        left=list(wrap(b,600));licensed=quote and c=='Technician' and company.get('controllerLicense')
        right=list(wrap(d,176 if licensed else 435))
        room(50+36*max(len(left),len(right)))
        if licensed:
            text(920,y,"SA TECHNICIAN LICENSE NO.",19,True,MUTE,width=248)
            text(920,y+33,company.get('technicianLicense') or 'Not provided',25,width=248)
        for x,label,lines in [(72,a,left),(730,c,right)]:
            text(x,y,label.upper(),19,True,MUTE)
            for i,line in enumerate(lines): text(x,y+33+i*36,line,25)
        y+=54+36*max(len(left),len(right))
    title='Service Quote' if quote else 'Pest Inspection Report'
    draw=None
    y=0
    page(title)
    pair('Prepared for',r['customer'],'Service ID',r['code'])
    pair('Job location',r['place'],'Technician',r['technician'])
    if quote:
        pair('Customer email',r['customerEmail'] or '—','Quote date   /   Valid until',r['quoteDate']+'   /   '+r['validUntil'])
        def header():
            nonlocal y
            draw.rectangle((72,y,1168,y+58),INK)
            for x,label in [(92,'Description'),(764,'Qty'),(950,'Unit price'),(1148,'Amount')]:
                text(x,y+18,label,21,True,'white',x!=92)
            y+=78
        header()
        gross=Decimal(0)
        for item in r['items']:
            q=int(item['qty'])
            unit=Decimal(str(item['unit']))
            gross+=q*unit
            for i,line in enumerate(wrap(item['description'],590,24)):
                if y>1540:
                    page(title)
                    header()
                text(92,y,line,24)
                if not i:
                    for x,val in [(764,q),(950,f'${unit:,.2f}'),(1148,f'${q*unit:,.2f}')]:
                        text(x,y,val,23,right=True,width=170)
                y+=35
            draw.line((72,y+5,1168,y+5),'#dbe3ea',2)
            y+=26
        discount=Decimal(r['discount'])
        # Keep the total and its tax disclosure together across page breaks.
        gst_lines=list(wrap(r.get('gstNote') or company.get('gstNote',''),470,23))
        lines=list(wrap('Discount: '+r['discountReason'],580,22)) if discount else []
        room(40+34*len(lines)+86+34*len(gst_lines))
        text(72,y,'Payment: Card (pay on the day)' if r['payment']=='card' else 'Payment: cash' if r['payment']=='cash' else 'Payment: bank transfer',23,True)
        text(724,y,'Subtotal',23,color=MUTE)
        text(1148,y,f'${gross:,.2f}',24,right=True)
        y+=40
        if discount:
            text(724,y,'Discount',23,color=MUTE)
            text(1148,y,f'-${discount:,.2f}',24,right=True)
            for line in lines:
                text(72,y,line,22,color=MUTE)
                y+=34
        draw.rectangle((698,y,1168,y+66),'#fff2db')
        text(722,y+20,'Total AUD',25,True)
        text(1148,y+17,f"${Decimal(r['quote']):,.2f}",31,True,right=True,width=242)
        y+=86
        for line in gst_lines:
            text(1168,y,line.rstrip(),23,color=MUTE,right=True,width=470)
            y+=34
        section('About this quote')
        paragraph(r['notice'],MUTE,23)
        if approval:
            name,at,mark,tile,consent=approval
            room(330)
            section('Customer authorisation')
            paragraph(consent,size=22)
            room(216)
            mark.thumbnail((500,120))
            pages[-1].paste(mark,(72,y+10))
            pages[-1].paste(tile.resize((182,182),Image.Resampling.NEAREST),(964,y))
            text(72,y+146,name,23,True,width=850)
            text(72,y+181,at,20,color=MUTE)
        else:
            section('VOID  /  Unsigned')
    else:
        pair('Target pests',r['pest'],'Inspected',r['inspectedAt'])
        pair('Affected areas',r['areas'],'Activity level',r['activity'])
        for key,label in [('diagnosis','Pest issues'),('findings','Inspection findings'),('conditions','Site conditions'),
                          ('work','Proposed treatment'),('safety','Safety considerations'),('notes','Technician notes')]:
            if r[key]:
                section(label)
                paragraph(r[key])
        for i,key in enumerate(keys):
            if i%2==0: page('Appendix / Site photos')
            y=216+690*(i%2)
            text(72,y,'BEFORE TREATMENT   /   '+str(i+1).zfill(2),21,True,MUTE)
            with Image.open(BytesIO(archive.get(key))) as src:
                photo=ImageOps.exif_transpose(src)
                photo.thumbnail((1096,598))
                pages[-1].paste(photo,((1240-photo.width)//2,y+44))
    buf=BytesIO()
    pages[0].save(buf,'PDF',resolution=150,quality=94,save_all=True,append_images=pages[1:])
    return buf.getvalue()
