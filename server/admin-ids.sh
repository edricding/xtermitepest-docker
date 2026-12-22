#!/bin/bash
set -euo pipefail
[[ $# == 2 && "$1" =~ ^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+$ && "$2" =~ ^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+$ ]]
target=$(gcloud compute instances list --project=xtermitepest --filter='networkInterfaces.accessConfigs.natIP=34.151.115.207' --format='value(name,zone.basename())')
[[ -n "$target" && "$target" != *$'\n'* ]]
read -r vm zone <<< "$target"
gcloud compute ssh "$vm" --zone="$zone" --project=xtermitepest --tunnel-through-iap --command="sudo bash -se -- '$1' '$2'" <<'HOST'
set -euo pipefail
run(){
cd /opt/xt/server
[[ ! -e .ids170 && ! -e .paused ]]
bash deploy.sh verify-backup </dev/null | grep '^Verified gs://'
exec 8>.deploy-lock
flock -w 30 8
[[ ! -e .ids170 && ! -e .paused ]]
export XT_VERSION=$(cat .current)
docker-compose -p server -f images.yml exec -T api python - "$1" "$2" <<'PY'
from xtapi import db
import audit,sys
with db() as conn,conn.cursor() as c:
    conn.begin()
    c.execute("SELECT id,name,email,employee_no,avatar,active,role,password_hash IS NOT NULL FROM users FOR UPDATE")
    rows=c.fetchall()
    if len(rows)!=2: sys.exit('STOP: expected exactly two accounts')
    people=[]
    for name,email in zip(('Edric Ding','Alex Li'),sys.argv[1:3]):
        matches=[r for r in rows if r[1]==name and r[2].lower()==email.lower() and r[5:]==(1,'admin',1)]
        if len(matches)!=1: sys.exit('STOP: administrator mismatch')
        people.append(matches[0])
    if len(people)!=2: sys.exit('STOP: missing arguments')
    c.execute("SELECT last_number FROM sequences WHERE name='employee' FOR UPDATE")
    c.execute('UPDATE users SET employee_no=NULL')
    for i,(uid,name,email,old,avatar,*_) in enumerate(people):
        code='XT00'+str(i)
        new=avatar if i==0 else 'boar'
        c.execute('UPDATE users SET employee_no=%s,avatar=%s WHERE id=%s',(code,new,uid))
        audit.record(c,None,'accounts','updated','user',uid,name,'Administrator profile updated','更新管理员资料',before=dict(employee_no=old,avatar=avatar),after=dict(employee_no=code,avatar=new))
    c.execute("INSERT INTO sequences VALUES('employee',1) ON DUPLICATE KEY UPDATE last_number=1")
    c.execute('SELECT id,employee_no,avatar FROM users ORDER BY employee_no')
    if c.fetchall()!=((people[0][0],'XT000',people[0][4]),(people[1][0],'XT001','boar')): sys.exit('STOP: verification failed')
    conn.commit()
    print('XT_IDS_READY XT000 XT001 next=XT002')
PY
touch .ids170
}
run "$@" </dev/null
HOST
