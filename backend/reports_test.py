"""Run only in a disposable CI database after dev.py. Never seed a live ledger."""
import json
import os
from datetime import date, datetime
from pathlib import Path
from uuid import uuid4
from unittest.mock import patch
from contextlib import nullcontext
from xtapi import app, db
import reports

if os.environ.get('XT_ENV') != 'ci':
    raise SystemExit('Disposable CI database required')

def seed(c):
    c.execute("INSERT INTO customers(id,name,phone,address) VALUES('report-demo','Example','000','Test')")
    c.execute("INSERT INTO products(id,category) VALUES('report-demo','consumable')")
    for key, issued, amount, paid, void in [
        ('A','2024-11-01',10000,10000,None),
        ('B','2024-11-02',20000,10000,'2024-12-18'),
        ('C','2024-12-02',5000,0,'2024-12-20'),
        ('D','2024-11-04',8000,2000,None)]:
        uid = 'report-'+key
        c.execute("INSERT INTO services(id,code,customer_id,appointment,location,pest,stage) VALUES(%s,%s,'report-demo','2024-11-01','Test','Test','closed')",(uid,uid))
        c.execute("""INSERT INTO invoices(id,number,service_id,status,issued_at,due_at,
            total_cents,paid_cents,voided_at) VALUES(%s,%s,%s,%s,%s,'2024-12-15',%s,%s,%s)""",
            (uid,uid,uid,'cancelled' if void else 'paid' if amount==paid else 'open',
             issued,amount,paid,void))
    for key, kind, n, d, stamp in [
        ('A','receipt',10000,None,'2024-10-31 13:30:00'),
        ('B','receipt',10000,'2024-11-08','2024-11-08'),
        ('A','refund',3000,'2024-12-04','2024-12-05'),
        ('B','refund',10000,'2024-12-15','2024-12-16'),
        ('D','receipt',2000,'2024-12-31','2025-01-01')]:
        c.execute("""INSERT INTO payments(id,invoice_id,kind,amount_cents,business_date,received_at)
                   VALUES(%s,%s,%s,%s,%s,%s)""",(key+kind,'report-'+key,kind,n,d,stamp))
    for key,kind,n,stamp in [
        ('','receive',30000,'2024-10-31 13:30:00'),
        ('A','issue',2000,'2024-11-01'),('B','issue',4000,'2024-11-02'),
        ('B','reverse',4000,'2024-12-18'),('C','issue',500,'2024-12-02'),
        ('C','consumed',0,'2024-12-20')]:
        c.execute("""INSERT INTO stock_movements(id,kind,product_id,invoice_id,cost_cents,created_at)
                     VALUES(%s,%s,'report-demo',%s,%s,%s)""",
                  ('report-'+key+kind,kind,'report-'+key if key else None,n,stamp))
    for i in range(12):
        c.execute("""INSERT INTO expenses(category,amount_cents,incurred,paid)
                    VALUES('fuel',100,'2024-11-12','2024-12-04')""")
    c.execute("INSERT INTO expenses(category,amount_cents,incurred) VALUES('office',300,'2024-12-01')")
    c.execute("""INSERT INTO expenses(category,amount_cents,incurred,voided_at)
                 VALUES('office',9999,'2024-12-01',UTC_TIMESTAMP())""")
    for key,status,period,n in [('1','paid','2024-11-30',5000),('2','reversed','2024-12-20',1000)]:
        c.execute("""INSERT INTO payroll_records(number,kind,employee_id,employee_no,employee_name,
            period_start,period_end,payable_cents,paid_cents,status,payment_date,paid_at,created_by,
            updated_by,created_at,updated_at,request_key,request_hash) VALUES(%s,'salary','admin','XT001','Example',%s,%s,
            %s,%s,%s,'2024-12-26','2024-12-26','admin','admin',UTC_TIMESTAMP(),UTC_TIMESTAMP(),%s,%s)""",
            ('report-'+key,period,period,n,n,status,str(uuid4()),bytes(32)))
        if status=='reversed':
            c.execute("""INSERT INTO payroll_adjustments VALUES(%s,%s,'test','admin',UTC_TIMESTAMP())""",
                      (c.lastrowid,-n))


def run():
    assert reports.utc_start(date(2024,7,1)) == datetime(2024,6,30,14,30)
    assert reports.utc_start(date(2024,11,1)) == datetime(2024,10,31,13,30)
    base='/api/finance/'
    password=os.environ['DEV_PASSWORD']
    for email,secret in [(None,None),('staff',password+'2'),('other',password),('admin',password)]:
        client=app.test_client()
        if email:
            assert client.post('/api/login',json=dict(email=email+'@example.invalid',password=secret)).status_code==204
        if email!='admin':
            for path in ('summary','details'):
                assert client.get(base+path).status_code==(403 if email else 401)
    params={'from':'2024-11-01','to':'2024-12-31'}
    def get(path,expected=200,**args):
        res=client.get(base+path,query_string={**params,**args})
        assert res.status_code==expected,(path,res.status_code)
        if expected==200:
            assert 'no-store' in res.headers['Cache-Control']
            return res.json
    assert client.get(base+'summary').status_code==200
    get('summary',400,to='2024-02-30')
    get('summary',400,**{'from':'2010-01-01'})
    get('details',400,metric='netRevenue',month='2024-09')
    get('summary',400,to='2024-01-01')
    get('details',400,metric='invalid')
    get('details',400,metric='netRevenue',page='0')
    get('details',400,metric='payroll',category='fuel')
    # Route calls share this transaction so no synthetic finance records survive the test.
    with db() as conn, conn.cursor() as cur:
        cur.execute("SET time_zone='+00:00'")
        conn.begin()
        try:
            seed(cur)
            with patch('xtapi.db',return_value=nullcontext(conn)), patch.object(conn,'begin'),patch.object(conn,'commit'):
                # Inherit the fixture connection's snapshot.
                summary=get('summary')
                t=summary['totals']
                assert (t['netRevenue'],t['materials'],t['expenses'],t['payroll'])==(15000,2500,1500,5000),t
                assert (t['grossProfit'],t['operatingProfit'],t['marginBps'])==(12500,6000,4000)
                assert (t['receipts'],t['refunds'],t['recordedCashChange'],t['purchases'])==(22000,13000,1800,30000)
                a,b=[m['totals'] for m in summary['months']]
                assert a['operatingProfit']==25800 and a['outstanding']==18000 and not a['overdue']
                assert b['netRevenue']==-23000 and b['operatingProfit']==-19800 and b['marginBps'] is None
                assert b['overdue']==t['outstanding']==6000 and b['payrollPayments']==6000
                assert get('summary',**{'from':'2024-12-01'})['totals']==b
                assert get('summary',to='2024-11-30')['totals']==a
                assert get('summary',**{'from':'2024-11-01','to':'2024-11-01'})['totals']['receipts']==10000
                assert get('summary',**{'from':'2024-01-01','to':'2024-02-28'})['eventCount']==0
                version=summary['version']
                for metric in (*reports.BASE,*reports.FORMULAS):
                    for month,expected in [('',t),('2024-11',a),('2024-12',b)]:
                        opts=dict(metric=metric,version=version)
                        if month: opts['month']=month
                        first=get('details',**opts)
                        rows=first['items'][:]
                        for page in range(2,first['pages']+1):
                            rows+=get('details',page=page,**opts)['items']
                        assert len(rows)==first['total']
                        assert sum(r['contributionCents'] for r in rows)==first['totalCents']==expected[metric],metric
                fuel=get('details',metric='expenses',category='fuel',page=2)
                assert len(fuel['items'])==2 and fuel['totalCents']==1200
                if os.getenv('XT_REPORT_SAMPLE')=='1':
                    sample=dict(summary=summary,details=get('details',metric='operatingProfit'))
                    Path('/tmp/financial-example.json').write_text(json.dumps(sample,indent=2))
                # Legacy cash refund after a void affects cash only.
                cur.execute("UPDATE payments SET business_date='2025-01-03' WHERE id='Brefund'")
                late=get('summary',**{'from':'2025-01-01','to':'2025-01-31'})['totals']
                assert late['refunds']==10000 and late['netRevenue']==0
                assert get('summary')['totals']['voidAdjustments']==25000
                cur.execute("UPDATE payments SET business_date='2024-12-15' WHERE id='Brefund'")
                cur.execute("INSERT INTO expenses(category,amount_cents,incurred) VALUES('fuel',1,'2024-12-31')")
                get('details',409,metric='expenses',version=version)
        finally:
            conn.rollback()
    print('PASS financial reports: permissions, month boundaries, adjustments, cash, cost, drill-down, paging, stale versions')


if __name__=='__main__':
    run()
