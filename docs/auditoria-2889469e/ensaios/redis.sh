#!/usr/bin/env bash
# Run in the worktree root. Start a private, disposable Redis for the failure.
set -euo pipefail
[[ "${DATABASE_URL:-}" == postgresql://postgres:*@127.0.0.1:55496/audit_2889 ]] || exit 1
export API_TEST_DATABASE_URL="$DATABASE_URL" API_TEST_REDIS_PORT=6398
export REDIS_HOST=127.0.0.1 REDIS_PORT=6398 REDIS_PASSWORD='' REDIS_DB=6
export CONTEXT_REDIS_HOST=127.0.0.1 CONTEXT_REDIS_PORT=6397
export WHATSAPP_ENABLED=false JEV_API_KEY='' RESEND_API_KEY='' OPENAI_API_KEY=''
dir=$(mktemp -d)
export KACTO_PROBE_DIR="$dir"
dst=$(mktemp -d apps/api/src/test/redis-test.XXXXXXXX)
worker="kacto-ctx-lab-$$"
start(){ docker run --rm -d --name "$worker" -p 127.0.0.1:6397:6379 redis:8-alpine redis-server --save "" --appendonly no >/dev/null; }
cleanup(){
  docker stop -t 1 "$worker" >/dev/null 2>&1 || true
  rm -f "$dst/probe.spec.ts" "$dir"/{offline,restart}{,1,2}
  rmdir "$dir" "$dst"
}
trap cleanup EXIT
start
cp docs/auditoria-2889469e/ensaios/redis-probe.ts.in "$dst/probe.spec.ts"
for i in 1 2; do
  (cd apps/api; KACTO_PROBE_ID=$i yarn test "${dst#apps/api/}" --maxWorkers=1 --minWorkers=1) &
  pids[$i]=$!
done
syncpoint(){
  for i in {1..300}; do
    if [[ -f "$dir/${1}1" && -f "$dir/${1}2" ]];then return;fi
    sleep 0.1
  done
  return 1
}
syncpoint offline
docker stop -t 1 "$worker" >/dev/null
touch "$dir/offline"
syncpoint restart
start
touch "$dir/restart"
wait "${pids[1]}"
wait "${pids[2]}"
