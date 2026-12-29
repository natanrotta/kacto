#!/bin/bash
set -eu
d=${FOUNDATION_OUT:-roadmaps/fundacao-web/execucao}/logs
mkdir -p "$d"
pg=
redis=
cleanup() {
  if [[ -n "$pg" ]]; then docker rm -fv "$pg" >/dev/null; fi
  if [[ -n "$redis" ]]; then docker rm -fv "$redis" >/dev/null; fi
}
trap cleanup EXIT
pg=$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_DB=pingo_ci -e POSTGRES_PASSWORD=ci pgvector/pgvector:pg15)
redis=$(docker run --rm -d -p 127.0.0.1::6379 redis:7-alpine)
for i in {1..45}; do
 if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres -d pingo_ci >/dev/null; then break; fi
 sleep 1
done
postgres_port=$(docker port "$pg" 5432/tcp | cut -d: -f2)
redis_port=$(docker port "$redis" 6379/tcp | cut -d: -f2)
[[ "$postgres_port" =~ ^[0-9]+$ && "$redis_port" =~ ^[0-9]+$ ]]
export DATABASE_URL="postgresql://postgres:ci@127.0.0.1:$postgres_port/pingo_ci?schema=public"
yarn workspace @pingo/api prisma migrate deploy > "$d/migrations.log" 2>&1
rc=0
API_TEST_DATABASE_URL="$DATABASE_URL" yarn workspace @pingo/api vitest run .db.spec.ts --maxWorkers=3 --minWorkers=1 > "$d/db.log" 2>&1 || rc=$?
echo "$(date +%T) db $rc" >> "$d/result.log"
rc2=0
API_TEST_REDIS_PORT="$redis_port" yarn workspace @pingo/api vitest run redis-load.spec.ts counter-replicas.spec.ts > "$d/redis-full.log" 2>&1 || rc2=$?
echo "$(date +%T) redis-full $rc2" >> "$d/result.log"
exit "$((rc+rc2))"
