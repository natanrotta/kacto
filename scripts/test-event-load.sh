#!/usr/bin/env bash
# Always provision the target here. Never reuse dev, E2E or deployment databases.
set -euo pipefail
case "${1:-}" in
  ""|--ramp|--http|--fanout|--catalog|--rollout|--soak) ;;
  *) echo 'Usage: scripts/test-event-load.sh [--ramp|--http|--fanout|--catalog|--rollout|--soak]' >&2; exit 2 ;;
esac
test "$#" -le 1 || exit 2
cd "$(dirname "$0")/../apps/api"
database=""
cache=""
previous=""
stop_test_services() {
  if [[ -n "$previous" ]]; then rm -rf -- "$previous"; fi
  if [[ -n "$cache" ]]; then docker stop -t 3 "$cache" >/dev/null || true; fi
  if [[ -n "$database" ]]; then docker stop -t 3 "$database" >/dev/null || true; fi
}
trap stop_test_services EXIT
trap 'exit 130' INT TERM
case "${EVENTS_PG_MAJOR:-17}" in
  15|17) pg_major="${EVENTS_PG_MAJOR:-17}" ;;
  *) echo 'EVENTS_PG_MAJOR must be 15 or 17' >&2; exit 2 ;;
esac
export POSTGRES_PASSWORD
POSTGRES_PASSWORD="$(openssl rand -hex 24)"
database="$(docker run --rm -d -p 127.0.0.1::5432 -e POSTGRES_DB=kacto_load -e POSTGRES_PASSWORD pgvector/pgvector:pg"$pg_major")"
cache="$(docker run --rm -d -p 127.0.0.1::6379 redis:7-alpine)"
db_addr="$(docker port "$database" 5432/tcp)"
cache_addr="$(docker port "$cache" 6379/tcp)"
export DATABASE_URL="postgresql://postgres:$POSTGRES_PASSWORD@$db_addr/kacto_load?schema=public"
unset POSTGRES_PASSWORD
export API_TEST_DATABASE_URL="$DATABASE_URL"
export REDIS_HOST=127.0.0.1 REDIS_PORT="${cache_addr##*:}" REDIS_DB=0 REDIS_PASSWORD=""
export NODE_ENV=local LOG_LEVEL=error WHATSAPP_ENABLED=false DEV_QUICK_LOGIN_ENABLED=false RESEND_API_KEY="" MILLIONSEND_MAIL_API_KEY=""
for _ in {1..30}; do
  if docker exec "$database" pg_isready -h 127.0.0.1 -U postgres -d kacto_load >/dev/null; then break; fi
  sleep 1
done
node_modules/.bin/prisma migrate deploy >/dev/null
if [[ "${1:-}" == --rollout ]]; then
  # Reproduce the pre-standardization HTTP process against the migrated database.
  previous="$(mktemp -d "${PWD%/*}/.previous.XXXXXXXX")"
  git archive c15ef417df756fbfe19d4f7a136d707d4712f804 src prisma/schema.prisma prisma.config.ts tsconfig.json package.json | tar -x -C "$previous"
  ln -s "$PWD/node_modules" "$previous/node_modules"
  (cd "$previous" && node_modules/.bin/prisma generate >/dev/null)
  cp e2e/previous-server.cjs "$previous/"
  PREVIOUS_API_DIR="$previous" DATABASE_POOL_MAX=8 RATE_LIMIT_USER_MAX=900 node --env-file=.env.e2e.example --import tsx e2e/catalog-load.ts --rollout
elif [[ "${1:-}" == --catalog ]]; then
  DATABASE_POOL_MAX=8 RATE_LIMIT_USER_MAX=900 node --env-file=.env.e2e.example --import tsx e2e/catalog-load.ts
elif [[ "${1:-}" == --fanout ]]; then
  EVENTS_LOAD_TEST=1 node_modules/.bin/vitest run account-event-delivery.db.spec.ts
else
  node --env-file=.env.e2e.example --import tsx e2e/event-load.ts "$@"
fi
