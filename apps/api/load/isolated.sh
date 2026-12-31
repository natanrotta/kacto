#!/usr/bin/env bash
# Run from the repository root. Only tracked files at HEAD enter this lab.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
rev=$(git rev-parse HEAD)
dir=$(mktemp -d "${TMPDIR:-/tmp}/kacto-crm.XXXXXXXX")
tag="kacto-crm-lab-$$-$RANDOM"
runner=/usr/src/app/apps/api
db='' node='' cache='' signal=''
cleanup() {
  for id in "$node" "$signal" "$cache" "$db"; do
    if [[ -n "$id" ]]; then docker stop -t 3 "$id" >/dev/null 2>&1 || true; fi
  done
  docker image rm "$tag:deps" >/dev/null 2>&1 || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
echo "$rev" | tee "$dir/commit"
echo "Logs: $dir"
# Network is needed to install dependencies and pull public base images only.
git archive "$rev" apps/api/Dockerfile package.json yarn.lock tsconfig.base.json \
  apps/api/package.json packages/shared-types/package.json |
  docker build -f apps/api/Dockerfile --target deps -t "$tag:deps" -
db=$(docker run -d --rm --network none --cpuset-cpus=6-9 --memory=1900m --shm-size=256m \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=kacto_test20 pgvector/pgvector:pg15 \
  -c listen_addresses=127.0.0.1 -c shared_buffers=384MB -c shared_preload_libraries=pg_stat_statements \
  -c pg_stat_statements.track=all -c track_io_timing=on)
redis() {
  docker run -d --rm --network "container:$db" --cpuset-cpus=10 --memory=200m \
    redis:7-alpine redis-server --bind 127.0.0.1 --port "$1" --maxmemory-policy noeviction --save ''
}
cache=$(redis 6379)
node=$(docker run -d --rm --network "container:$db" --cpuset-cpus=0-5 --memory=2400m \
  -e DATABASE_URL='postgresql://postgres@127.0.0.1:5432/kacto_test20?schema=public' \
  -e REDIS_HOST=127.0.0.1 -e REDIS_PORT=6379 -e P3_TEST_REDIS=redis://127.0.0.1:6381 \
  -e P3_COMPILED=1 -e P3_SEPARATE=1 -e P3_ACCOUNTS=100 -e P3_SIZE=1000 \
  -e P3_RATE="${P3_RATE:-30}" -e P3_SLOTS="${P3_SLOTS:-2}" -e P3_SECONDS="${P3_SECONDS:-65}" \
  -e BULK_PREPARATION_INTERVAL_MS="${BULK_PREPARATION_INTERVAL_MS:-${BULK_TURN_INTERVAL_MS:-120}}" \
  -e BULK_TURN_INTERVAL_MS="${BULK_TURN_INTERVAL_MS:-120}" \
  -w "$runner" "$tag:deps" sleep infinity)
git archive "$rev" apps/api/src apps/api/prisma apps/api/load apps/api/vitest.config.ts \
  apps/api/vitest.load.config.ts apps/api/prisma.config.ts apps/api/.env.example apps/api/tsconfig.json \
  packages/shared-types/src packages/shared-types/tsconfig.json |
  docker exec -i -w /usr/src/app "$node" tar xf -
for _ in {1..60}; do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres -d kacto_test20 >/dev/null; then break; fi
  sleep 1
done
docker exec "$db" psql -v ON_ERROR_STOP=1 -U postgres kacto_test20 -c 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements'
docker exec -w /usr/src/app "$node" yarn workspace @kacto/shared-types build
docker exec "$node" yarn prisma generate
docker exec "$node" yarn prisma migrate deploy >"$dir/migrations.log"
docker exec "$node" node -e 'require("esbuild").buildSync({entryPoints:["load/consumer.ts"],bundle:true,platform:"node",format:"cjs",outfile:"load/consumer.cjs",packages:"external",target:"node26",tsconfig:"tsconfig.json"})'
if [[ $# -eq 0 ]]; then set -- control bullmq control pg-boss control recovery crash skew; fi
i=20
for mode in "$@"; do
  driver="$mode" crash=0 skew=0
  case "$mode" in
    crash) driver=bullmq; crash=1 ;;
    skew) driver=bullmq; skew=1 ;;
    skew-control) driver=control; skew=1 ;;
    cache)
      docker exec -e API_TEST_REDIS_PORT=6379 "$node" node_modules/.bin/vitest run \
        redis-load.spec.ts with-cache.spec.ts 2>&1 | tee "$dir/cache.log"
      continue ;;
    control|bullmq|pg-boss|recovery) ;;
    *) echo "Unknown profile $mode" >&2; exit 2 ;;
  esac
  i=$((i + 1))
  name=kacto_test$i
  log="$dir/$i-$mode.log"
  docker exec "$db" createdb -U postgres -T kacto_test20 "$name"
  docker exec "$db" psql -U postgres "$name" -c 'SELECT pg_stat_statements_reset()' >/dev/null
  signal=$(redis 6381)
  date -u
  uptime
  docker exec -e API_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:5432/$name?schema=public" \
    -e P3_DRIVER="$driver" -e P3_KILL="$crash" -e P3_SKEW="$skew" \
    "$node" node_modules/.bin/vitest run --config vitest.load.config.ts 2>&1 | tee "$log"
  docker exec "$db" psql -U postgres "$name" -Atc "SELECT calls,round(total_exec_time::numeric,1),rows,left(regexp_replace(query,'[[:space:]]+',' ','g'),160)
    FROM pg_stat_statements WHERE dbid=(select oid from pg_database where datname=current_database()) ORDER BY total_exec_time desc LIMIT 120" >"$log.stat"
  docker stop -t 3 "$signal" >/dev/null
  signal=''
  docker exec "$db" dropdb -U postgres "$name"
done
