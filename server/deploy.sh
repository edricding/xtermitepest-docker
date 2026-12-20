#!/bin/bash
set -euo pipefail
cd /opt/xt/server
umask 077
exec 8>.deploy-lock
flock -n 8 || exit 0
repo=edricding/xtermitepest-docker
api=https://api.github.com/repos/$repo
previous=$(cat .current 2>/dev/null || echo legacy)
dc() { docker-compose -p server -f docker-compose.yml "$@"; }
images() { XT_VERSION="$1" docker-compose -p server -f images.yml "${@:2}"; }
backup_before_release() (
 set -euo pipefail
 exec 9>.backup-lock
 flock -w 120 9
 work=$(mktemp -d)
 trap 'rm -f -- "$work/db.gz" "$work/check.gz"; rmdir "$work"' EXIT
 object="gs://xtermitepest-private-550513272543/backups/pre-release/$(date -u +%Y/%m/%d)/$(date -u +%H%M%S)-$version.sql.gz"
 dc exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump -uxt --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --hex-blob xt' | gzip -1 > "$work/db.gz"
 gzip -t "$work/db.gz"
 gzip -dc "$work/db.gz" | awk '/^CREATE TABLE `users`/{u=1} /^CREATE TABLE `services`/{s=1} /^-- Dump completed/{d=1} END{exit !(u && s && d)}'
 gcloud storage cp "$work/db.gz" "$object"
 gcloud storage cp "$object" "$work/check.gz"
 cmp "$work/db.gz" "$work/check.gz"
 gzip -t "$work/check.gz"
 echo "Verified $object $(sha256sum "$work/check.gz" | cut -d' ' -f1)"
)
activate() {
 if [[ "$1" == legacy ]]; then
   dc up -d --no-deps --force-recreate api web || return 1
 else
   images "$1" up -d --no-deps --force-recreate api web || return 1
 fi
 for i in {1..20}; do
   if curl -fsS --max-time 5 https://34.151.115.207/login.html >/dev/null &&
     [[ $(curl -s --max-time 5 -o /dev/null -w '%{http_code}' https://34.151.115.207/api/directory) == 401 ]]; then return 0; fi
   sleep 2
 done
 return 1
}
if [[ ${1:-} == verify-backup ]]; then
 version="preflight-$previous"
 backup_before_release
 exit 0
fi
if [[ ${1:-} == rollback ]]; then
 version=$(cat .previous)
 touch .paused
else
 [[ ! -e .paused ]] || exit 0
 metadata=$(curl -fsSL --max-time 30 "$api/releases/latest")
 version=$(python3 -c 'import json,sys;print(json.load(sys.stdin)["tag_name"].removeprefix("deploy-"))' <<<"$metadata")
 [[ "$version" =~ ^[a-f0-9]{40}$ ]] || exit 1
 [[ "$version" != "$previous" ]] || exit 0
 head=$(curl -fsS "$api/commits/main" | python3 -c 'import json,sys;print(json.load(sys.stdin)["sha"])')
 [[ "$version" == "$head" ]] || exit 0
 digest=$(python3 -c 'import json,sys;print(next(a["digest"] for a in json.load(sys.stdin)["assets"] if a["name"]=="images.tar.gz"))' <<<"$metadata")
 [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]] || exit 1
 tmp=$(mktemp)
 trap 'rm -f "$tmp"' EXIT
 curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 300 "https://github.com/$repo/releases/download/deploy-$version/images.tar.gz" -o "$tmp"
 echo "${digest#sha256:}  $tmp" | sha256sum -c -
 docker load -i "$tmp"
 if [[ "$previous" != legacy ]]; then
   docker image inspect "xt-api:$previous" "xt-web:$previous" >/dev/null
 fi
 # Run as a standalone command so errexit remains active inside the subshell.
 trap 'rm -f "$tmp"; touch .paused .pre-release-failed; echo "Pre-release backup failed. Deployment paused." >&2' EXIT
 backup_before_release
 trap 'rm -f "$tmp"' EXIT
 rm -f .pre-release-failed
 if ! images "$version" run --rm --no-deps -T api python migrate.py; then
   touch .paused
   echo "Migration failed for $version. Automatic deployment paused before activation." >&2
   exit 1
 fi
fi
if ! activate "$version"; then
 touch .paused
 if activate "$previous"; then
   echo "Activation failed. Restored $previous and paused deployment." >&2
 else
   echo "CRITICAL: activation and rollback failed. Check containers immediately." >&2
 fi
 exit 1
fi
echo "$previous" >.previous.tmp
mv .previous.tmp .previous
echo "$version" >.current.tmp
mv .current.tmp .current
echo "Active $version"
