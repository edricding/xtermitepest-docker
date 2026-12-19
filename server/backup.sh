#!/bin/bash
set -euo pipefail
cd /opt/xt/server
umask 077
exec 9>.backup-lock
flock -n 9 || exit 0
now=$(date +%s)
last=$(cat .last 2>/dev/null || true)
if [[ "$last" =~ ^[1-9][0-9]{8,10}$ ]] && (( last <= now && now - last < 1209600 )); then exit 0; fi
tmp=''
cleanup() {
  rc=$?
  if (( rc != 0 )); then touch .backup-failed; fi
  rm -f -- "$tmp" .last.tmp
  exit "$rc"
}
trap cleanup EXIT
tmp=$(mktemp)
docker-compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump -uxt --single-transaction --no-tablespaces --set-gtid-purged=OFF xt' | gzip > "$tmp"
gzip -t "$tmp"
gcloud storage cp "$tmp" "gs://xtermitepest-private-550513272543/backups/xt-$now.sql.gz"
echo "$now" > .last.tmp
mv .last.tmp .last
rm -f .backup-failed
