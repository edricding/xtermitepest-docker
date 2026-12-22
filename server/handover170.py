"""One-time v1.6.10 handover. Run only in the project owner's Cloud Shell."""
import json,subprocess as sp,sys,shlex,urllib.request as req,urllib.parse as url
DB=r"""
from xtapi import db
import os,sys
tables='''sessions notifications audit_logs customer_duplicate_confirmations customer_duplicate_challenges
enquiries payroll_adjustments payroll_items payroll_records expenses stock_movements payments invoice_voids
invoice_items service_media documents photos approvals final_reviews inspection_items invoices inspections
services customers products sequences'''.split()
def require(ok,msg):
    if not ok: raise RuntimeError(msg)
with db() as conn,conn.cursor() as c:
    conn.begin()
    c.execute("SELECT table_name,engine FROM information_schema.tables WHERE table_schema=database() AND table_type='BASE TABLE'")
    engines=dict(c.fetchall())
    expected=set(tables)|{'schema_migrations','users','settings'}
    require(set(engines)==expected and set(engines.values())=={'InnoDB'},str(set(engines)^expected))
    c.execute("SELECT * FROM settings ORDER BY name FOR UPDATE")
    cfg=c.fetchall()
    require(cfg,'Missing settings')
    c.execute("SELECT id,name,email,role,active,password_hash,employee_no,must_change_password FROM users FOR UPDATE")
    users=c.fetchall()
    matches=[u for u in users if u[1]==os.environ['KEEP_NAME'] and u[2].lower()==os.environ['KEEP_EMAIL'].lower()]
    require(len(matches)==1 and matches[0][3:5]==('admin',1) and matches[0][5] and not matches[0][7],'Administrator mismatch or password reset required')
    require(len(users)==5,'Account count changed. Stop and inspect before retrying.')
    keep=matches[0]
    print('Verified active administrator. Accounts before:',len(users))
    for t in tables:
        if t=='services': c.execute('UPDATE services SET parent_id=NULL WHERE parent_id IS NOT NULL')
        c.execute('DELETE FROM '+t)
        c.execute('SELECT COUNT(*) FROM '+t)
        require(c.fetchone()[0]==0,t)
    c.execute('DELETE FROM users WHERE id<>%s',(keep[0],))
    c.execute("SELECT id,name,email,role,active,password_hash,employee_no,must_change_password FROM users")
    require(c.fetchall()==(keep,),'Account check failed')
    c.execute("SELECT * FROM settings ORDER BY name")
    require(c.fetchall()==cfg,'Settings changed')
    if sys.argv[1]=='commit':
        conn.commit()
        print('XT_DB_CLEAN users=1 business=0 settings=unchanged')
    else:
        conn.rollback()
        print('XT_ROLLBACK_TEST_OK')
"""
project='xtermitepest'
bucket='xtermitepest-private-550513272543'
def gc(*args):
    return sp.check_output(['gcloud','--project',project,*args],text=True).strip()

def main():
    if len(sys.argv)!=4 or sys.argv[1]!='--confirmed-test-reset': sys.exit('Missing confirmation')
    name,email=sys.argv[2:]
    vm,zone=gc('compute','instances','list','--filter=networkInterfaces.accessConfigs.natIP=34.151.115.207','--format=value(name,zone.basename())').split()
    token=gc('auth','print-access-token')
    base='https://storage.googleapis.com/storage/v1/b/'+bucket
    def api(path,method='GET',body=None):
        request=req.Request(base+path,method=method,data=body,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        with req.urlopen(request,timeout=45) as r: return json.loads(r.read() or '{}')
    if 'storage.objects.delete' not in api('/iam/testPermissions?permissions=storage.objects.delete').get('permissions',[]): sys.exit('No archive delete permission')
    def inventory():
        objects=[]
        for prefix in ('services/','expenses/','payroll/'):
            query={'prefix':prefix,'fields':'nextPageToken,items(name,generation)'}
            while True:
                page=api('/o?'+url.urlencode(query))
                for o in page.get('items',[]):
                    if not o['name'].startswith(prefix): sys.exit('Unexpected prefix')
                    objects.append((o['name'],o['generation']))
                if not page.get('nextPageToken'): break
                query['pageToken']=page['nextPageToken']
        return objects
    files=inventory()
    print('Test archive objects:',len(files),flush=True)
    if len(files)!=28: sys.exit("Archive count changed. Inspect before retrying.")
    host=r"""
set -Eeuo pipefail
trap 'echo "XT_FAILURE line=$LINENO status=$?" >&2' ERR
handover(){
cd /opt/xt/server
export XT_VERSION=$(cat .current)
[[ "$XT_VERSION" == 6120beb4a13f25944b6a26f6943951890a06018e && ! -e .paused && ! -e .handover170 ]]
dc(){ docker-compose -p server -f images.yml "$@"; }
run_db(){
 dc exec -T -e KEEP_EMAIL="$KEEP_EMAIL" -e KEEP_NAME="$KEEP_NAME" api python - "$1" <<'PYDB'
"""+DB+"""
PYDB
}
run_db dry
trap 'dc start web' EXIT
dc stop web
bash deploy.sh verify-backup </dev/null | grep '^Verified gs://'
exec 8>.deploy-lock
flock -w 30 8
[[ "$(cat .current)" == "$XT_VERSION" && ! -e .paused && ! -e .handover170 ]]
run_db commit
touch .handover170
dc start web
trap - EXIT
echo XT_COMMITTED
}
# Parse the full function before any command can consume SSH stdin.
handover </dev/null
"""
    host='KEEP_EMAIL='+shlex.quote(email)+'\nKEEP_NAME='+shlex.quote(name)+'\n'+host
    result=sp.run(['gcloud','compute','ssh',vm,'--zone='+zone,'--project='+project,'--tunnel-through-iap','--command=sudo bash -se'],input=host,text=True,stdout=sp.PIPE)
    print(result.stdout,flush=True)
    if result.returncode or 'XT_COMMITTED' not in result.stdout or 'XT_DB_CLEAN' not in result.stdout: sys.exit(f'STOP: check VM output (SSH exit {result.returncode})')
    for key,generation in files:
        api('/o/'+url.quote(key,safe='')+'?ifGenerationMatch='+generation,'DELETE')
    if inventory(): sys.exit('Objects remain. Review manually.')
    print('XT_HANDOVER_READY users=1 business=0 test_files=0')
if __name__=='__main__': main()
