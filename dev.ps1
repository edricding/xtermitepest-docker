param([ValidateSet('up','down','logs')][string]$Action='up')
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$root='E:/_temp_for_codex/xtermitepest'
foreach ($dir in 'mysql','uploads','exports') {New-Item -ItemType Directory -Force "$root/$dir" | Out-Null}
$envFile="$root/dev.env"
if (!(Test-Path $envFile)){
  @("XT_DATA=$root","MYSQL_PASSWORD=$([guid]::NewGuid().ToString('N'))","MYSQL_ROOT_PASSWORD=$([guid]::NewGuid().ToString('N'))","DEV_PASSWORD=$([guid]::NewGuid().ToString('N'))") | Set-Content $envFile -Encoding ascii
}
function Invoke-XtCompose {
 docker compose --project-name xtdev --env-file $envFile -f compose.dev.yml @args
 if($LASTEXITCODE){throw "Docker Compose failed"}
}
if($Action -ne 'up'){Invoke-XtCompose $Action;exit}
Invoke-XtCompose up -d --build --wait
Invoke-XtCompose exec -T api python migrate.py
$env:DEV_PASSWORD=((Get-Content $envFile | Where-Object {$_ -like 'DEV_PASSWORD=*'}) -split '=',2)[1]
try {Invoke-XtCompose exec -T -e XT_ENV=dev -e DEV_PASSWORD api python dev.py}
finally {Remove-Item Env:DEV_PASSWORD}
Write-Host "http://localhost:8080/login.html  admin@example.invalid  Password in $envFile"
