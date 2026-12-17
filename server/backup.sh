#!/bin/bash
set -euo pipefail
cd /opt/xt/server
umask 077
exec 9>.backup-lock
flock -n 9 || exit 0
now=$(date +%s)
if [[ -f .last ]] && (( now - $(cat .last) < 1209600 )); then exit 0; fi
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
docker-compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump -uxt --single-transaction --no-tablespaces --set-gtid-purged=OFF xt' | gzip > "$tmp"
gzip -t "$tmp"
gcloud storage cp "$tmp" "gs://xtermitepest-private-550513272543/backups/xt-$now.sql.gz"
echo "$now" > .last
