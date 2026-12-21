#!/bin/bash
# Configure HTTPS on the existing IP host. Run in Google Cloud Shell.
set -euo pipefail
project=xtermitepest
target=$(gcloud compute instances list --project="$project" --filter='networkInterfaces.accessConfigs.natIP=34.151.115.207' --format='value(name,zone.basename())')
[[ -n "$target" && "$target" != *$'\n'* ]]
read -r vm zone <<< "$target"
domain=xtermitepest.com.au
for name in "$domain" "www.$domain" "db.$domain"; do
  [[ $(getent ahostsv4 "$name" | awk '{print $1}' | sort -u) == 34.151.115.207 ]] || { echo "Check DNS: $name"; exit 1; }
done
# Keep the current public site's key and all its existing allowed domains.
key=$(curl -fsS https://34.151.115.207/api/contact | python3 -c 'import json,sys;print(json.load(sys.stdin)["key"])')
[[ "$key" =~ ^[a-zA-Z0-9_-]+$ ]]
domains=$(gcloud recaptcha keys describe "$key" --project="$project" --format=json | python3 -c 'import json,sys
w=json.load(sys.stdin)["webSettings"]
print("unrestricted" if w.get("allowAllDomains") else ",".join(w["allowedDomains"]))')
if [[ "$domains" != unrestricted && ",$domains," != *",$domain,"* ]]; then
  [[ -n "$domains" ]]
  gcloud recaptcha keys update "$key" --project="$project" --web --domains="$domains,$domain" >/dev/null
fi
gcloud compute ssh "$vm" --project="$project" --zone="$zone" --tunnel-through-iap --command='sudo bash -se' <<'HOST'
set -euo pipefail
{
cd /opt/xt/server
umask 077
domain=xtermitepest.com.au
ip=34.151.115.207
XT_VERSION=$(cat .current)
export XT_VERSION
[[ "$XT_VERSION" =~ ^[a-f0-9]{40}$ && ! -e .paused ]]
dc(){ docker-compose -p server -f images.yml "$@"; }
grep -q 'XT_PUBLIC_ORIGIN:' images.yml
grep -q 'certbot/certbot renew' /etc/cron.d/xt
grep -q '/api/pdf/' xt.conf
grep -q "live/$ip/" xt.conf
if ! grep -q '^# XT domains$' xt.conf; then
  bash deploy.sh verify-backup | grep '^Verified '
  exec 8>.deploy-lock
  flock -w 60 8
  [[ "$(cat .current)" == "$XT_VERSION" && ! -e .paused ]]
  docker run --rm -v /etc/letsencrypt:/etc/letsencrypt -v /srv/acme:/srv/acme certbot/certbot certonly --non-interactive --keep-until-expiring --webroot -w /srv/acme --cert-name "$domain" -d "$domain" -d "www.$domain" -d "db.$domain"
  backup=$(mktemp -d /opt/xt/server/.before-domains.XXXXXXXX)
  echo "Config backup: $backup"
  cp -p .env xt.conf "$backup/"
  cp xt.conf "$backup/next.conf"
  cat >>"$backup/next.conf" <<'CONF'

# XT domains
server {
 listen 80;
 server_name xtermitepest.com.au www.xtermitepest.com.au db.xtermitepest.com.au;
 location ^~ /api/pdf/ { access_log off; return 404; }
 location /.well-known/acme-challenge/ { root /srv/acme; }
 location / { return 308 https://$host$request_uri; }
}
server {
 listen 443 ssl;
 server_name www.xtermitepest.com.au;
 ssl_certificate /etc/letsencrypt/live/xtermitepest.com.au/fullchain.pem;
 ssl_certificate_key /etc/letsencrypt/live/xtermitepest.com.au/privkey.pem;
 access_log off;
 return 308 https://xtermitepest.com.au$request_uri;
}
server {
 listen 443 ssl;
 server_name xtermitepest.com.au;
 ssl_certificate /etc/letsencrypt/live/xtermitepest.com.au/fullchain.pem;
 ssl_certificate_key /etc/letsencrypt/live/xtermitepest.com.au/privkey.pem;
 root /srv/site;
 error_page 404 /404.html;
 location ~ ^/(dashboard(/|$)|login(-zh)?\.html$) { return 302 https://db.xtermitepest.com.au$request_uri; }
 location ^~ /api/pdf/ { access_log off; proxy_pass http://api:8000; }
 location ~ ^/api/(contact|site|availability)$ { proxy_pass http://api:8000; }
 location /api/ { return 404; }
}
CONF
  # Inherit the actual IP host's session gate, API limits and error pages.
  python3 - "$backup/next.conf" <<'PY'
from pathlib import Path
import sys
base=Path('xt.conf').read_text()
start=base.index('server {\n listen 443 ssl;')
db=base[start:].strip()
assert db.count('listen 443')==1 and 'auth_request /check;' in db and 'server_name' not in db
db=db.replace('live/34.151.115.207/','live/xtermitepest.com.au/').replace('https://34.151.115.207/login.html','https://db.xtermitepest.com.au/login.html')
db=db.replace('listen 443 ssl;', """listen 443 ssl;
 server_name db.xtermitepest.com.au;
 location = / { return 302 /dashboard/$is_args$args; }
 location = /index.html { return 302 https://xtermitepest.com.au/$is_args$args; }
 location = /zh.html { return 302 https://xtermitepest.com.au/zh.html$is_args$args; }""")
with open(sys.argv[1],'a') as out: print(db,file=out)
PY
  docker run --rm --add-host "api:127.0.0.1" -v "$backup/next.conf:/etc/nginx/conf.d/default.conf:ro" -v /etc/letsencrypt:/etc/letsencrypt:ro --entrypoint nginx "xt-web:$XT_VERSION" -t
  rollback(){
    trap - EXIT
    cp -p "$backup/.env" .env
    cp -p "$backup/xt.conf" xt.conf
    dc up -d --no-deps --force-recreate api web
    echo XT_DOMAIN_ROLLBACK
  }
  trap rollback EXIT
  sed -i '/^XT_PUBLIC_ORIGIN=/d' .env
  printf '\nXT_PUBLIC_ORIGIN=https://%s\n' "$domain" >>.env
  cat "$backup/next.conf" >xt.conf
  dc up -d --no-deps --force-recreate api web
fi
probe(){
  curl -sS --max-time 6 --resolve "$1:443:127.0.0.1" -o /dev/null -w '%{http_code}' "https://$1$2"
}
for n in {1..25}; do
  if [[ $(probe "$domain" /api/site) == 200 && $(probe "$domain" /) == 200 && $(probe "db.$domain" /login.html) == 200 && $(probe "db.$domain" /dashboard/) == 302 && $(probe "db.$domain" /api/directory) == 401 && $(probe "www.$domain" /) == 308 && $(probe "$ip" /api/directory) == 401 && $(probe "$ip" /login.html) == 200 ]]; then
    trap - EXIT
    echo XT_DOMAINS_READY
    exit 0
  fi
  sleep 2
done
exit 1
} </dev/null
HOST
