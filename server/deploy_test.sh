#!/bin/bash
# Run the actual deployment control flow against isolated command doubles.
set -euo pipefail
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
sed 's|^cd /opt/xt/server$|cd "$sandbox"|' server/deploy.sh > "$root/run"
export old=$(printf 'a%.0s' {1..40}) new=$(printf 'b%.0s' {1..40})
export digest=$(printf image | sha256sum | cut -d' ' -f1)
curl() {
 case "$*" in
  */latest*) echo "{\"tag_name\":\"deploy-$new\",\"assets\":[{\"name\":\"images.tar.gz\",\"digest\":\"sha256:$digest\"}]}";;
  */commits/main*) echo "{\"sha\":\"$new\"}";;
  *images.tar.gz*) printf image > "${!#}";;
  */api/directory*) echo 401;;
  */login.html*) [[ $mode != unhealthy || $(tail -1 events) == "$old" ]];;
 esac
}
docker-compose() {
 case "$*" in
  *mysqldump*) [[ $mode != dump ]] || return 1
   printf 'CREATE TABLE `users`\nCREATE TABLE `services`\n-- Dump completed\n';;
  *migrate.py*) echo migrate >> events; [[ $mode != migration ]];;
  *force-recreate*) echo "$XT_VERSION" >> events;;
 esac
}
gcloud() {
 if [[ $3 == gs:* ]]; then
   cp saved "$4"
   if [[ $mode == corrupt ]]; then echo bad >> "$4"; fi
 else
   [[ $mode != upload ]] || return 1
   cp "$3" saved
 fi
}
docker() { :; }
sleep() { :; }
export -f docker-compose curl docker gcloud sleep
for mode in dump upload corrupt migration unhealthy success; do
 export mode sandbox="$root/$mode"
 mkdir "$sandbox"
 echo "$old" > "$sandbox/.current"
 rc=0
 bash "$root/run" > "$sandbox/log" 2>&1 || rc=$?
 (
 cd "$sandbox"
 if [[ $mode == success ]]; then
  [[ $rc == 0 && $(cat .current) == "$new" && $(cat .previous) == "$old" ]]
 else
  [[ $rc != 0 && -f .paused && $(cat .current) == "$old" ]]
 fi
 case "$mode" in
  dump|upload|corrupt) [[ ! -e events && -f .pre-release-failed ]];;
  migration) [[ $(cat events) == migrate ]];;
  unhealthy) [[ $(tail -1 events) == "$old" ]] && grep -q Restored log || exit 1;;
  success) grep -q Verified log;;
 esac
 )
 echo "PASS $mode"
done
