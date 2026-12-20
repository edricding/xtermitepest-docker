#!/bin/bash
# One-time installer for the v1.5.1 host. Run in Google Cloud Shell.
set -euo pipefail
project=xtermitepest
target=$(gcloud compute instances list --project="$project" --filter='networkInterfaces.accessConfigs.natIP=34.151.115.207' --format='value(name,zone.basename())')
[[ -n "$target" && "$target" != *$'\n'* ]]
read -r vm zone <<< "$target"
gcloud compute ssh "$vm" --project="$project" --zone="$zone" --tunnel-through-iap --command='sudo bash -se' <<'HOST'
set -euo pipefail
{
cd /opt/xt/server
umask 077
[[ $(cat .current) == 0d549003e5bb13a6165bd5d7a336497b19f2939d && ! -e .paused ]]
expected=e53190d474334db88b86b57919cb46cb3df6c6e42eaccf00614a337e85cc1533
if echo "$expected  deploy.sh" | sha256sum --status -c -; then
 echo XT_DEPLOY_READY
 exit 0
fi
tmp=$(mktemp .deploy-next.XXXXXXXX)
trap 'rm -f "$tmp"' EXIT
curl -fsSL --retry 2 https://raw.githubusercontent.com/edricding/xtermitepest-docker/f6a2c28fa4db5db10ba043d4bb44478ec524c423/server/deploy.sh -o "$tmp"
echo "e53190d474334db88b86b57919cb46cb3df6c6e42eaccf00614a337e85cc1533  $tmp" | sha256sum -c -
bash -n "$tmp"
bash "$tmp" verify-backup </dev/null | grep '^Verified '
exec 7>.deploy-lock
flock -w 60 7
[[ $(cat .current) == 0d549003e5bb13a6165bd5d7a336497b19f2939d && ! -e .paused ]]
cp -pn deploy.sh deploy.sh.before-v160
chmod 750 "$tmp"
mv -f "$tmp" deploy.sh
echo "$expected  deploy.sh" | sha256sum -c -
echo XT_DEPLOY_READY
} </dev/null
HOST
