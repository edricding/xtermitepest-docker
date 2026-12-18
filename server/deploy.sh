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
 if ! images "$version" run --rm --no-deps -T api python migrate.py; then
   touch .paused
   echo "Migration failed for $version. Automatic deployment paused before activation." >&2
   exit 1
 fi
fi
if ! activate "$version"; then
 touch .paused
 activate "$previous"
 exit 1
fi
echo "$previous" >.previous
echo "$version" >.current
echo "Active $version"
