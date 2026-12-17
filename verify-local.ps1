$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$root='E:/_temp_for_codex/xtermitepest'
$envFile="$root/dev.env"
$env:Path="C:\Program Files\Docker\Docker\resources\bin;"+$env:Path
$env:DOCKER_CONTEXT='desktop-linux'
function Invoke-LocalStack {
 docker compose --project-name xtdev --env-file $envFile -f compose.dev.yml @args
 if($LASTEXITCODE){throw 'Local stack command failed'}
}
docker info --format '{{.ServerVersion}}'
if($LASTEXITCODE){throw 'Start Docker Desktop with the Linux engine first.'}
& "$PSScriptRoot/dev.ps1" up
$env:DEV_PASSWORD=((Get-Content $envFile | Where-Object {$_ -like 'DEV_PASSWORD=*'}) -split '=',2)[1]
try {
 $check=@"
import os, pathlib, secrets, urllib.request, json
from xtapi import db
for folder in ('uploads','exports'):
    path=pathlib.Path('/data',folder,'.probe-'+secrets.token_hex(8))
    with path.open('x') as handle: handle.write('ok')
    assert path.read_text()=='ok'
    path.unlink()
with db() as conn,conn.cursor() as cur:
    cur.execute('SELECT COUNT(*) FROM schema_migrations')
    assert cur.fetchone()[0]>=1
    cur.execute('SELECT @@server_uuid')
    print(cur.fetchone()[0])
req=urllib.request.Request('http://web/api/login',data=json.dumps(dict(email='admin@example.invalid',password=os.environ['DEV_PASSWORD'])).encode(),headers={'Content-Type':'application/json'})
with urllib.request.urlopen(req,timeout=10) as res:
    assert res.status==204
    cookie=res.headers['Set-Cookie'].split(';')[0]
for route,status in [('/dashboard/',200),('/api/logout',204)]:
    req=urllib.request.Request('http://web'+route,data=b'{}' if status==204 else None,headers={'Cookie':cookie,'Content-Type':'application/json'})
    assert urllib.request.urlopen(req,timeout=10).status==status
"@
 $before=$check | docker compose --project-name xtdev --env-file $envFile -f compose.dev.yml exec -T -e DEV_PASSWORD api python -
 if($LASTEXITCODE -or !$before){throw 'Initial check failed'}
 Invoke-LocalStack up -d --force-recreate --wait
 $after=$check | docker compose --project-name xtdev --env-file $envFile -f compose.dev.yml exec -T -e DEV_PASSWORD api python -
 if($LASTEXITCODE -or $after -ne $before){throw 'Persistence check failed'}
 if((Invoke-WebRequest -UseBasicParsing http://localhost:8080/login.html).StatusCode -ne 200){throw 'Web check failed'}
 "PASS $(Get-Date -Format o) MySQL persistence, migrations, login, dashboard, logout, uploads, exports" | Tee-Object -FilePath "$root/verification.txt"
} finally {Remove-Item Env:DEV_PASSWORD -ErrorAction SilentlyContinue}
