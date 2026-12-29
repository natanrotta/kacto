#!/bin/bash
set -u
D=${FOUNDATION_OUT:-roadmaps/fundacao-web/execucao}/logs
mkdir -p "$D" || exit 1
failed=0
unset E2E_PRODUCTION E2E_RETRIES
export COMPOSE_PROJECT_NAME=kacto-foundation-e2e
unset API_TEST_DATABASE_URL API_TEST_REDIS_PORT
run_check() {
  local name="$1"
  shift
  echo "$(date +%T) $name $*" >> "$D/commands.log"
  "$@" 2>&1 | awk '/Seeded demo user:/ {next} length<850 && !/^    at / && !/i18next is made possible|Could not parse CSS stylesheet|^[[:space:]]*$/ {print;fflush()}' > "$D/$name.log"
  local rc=${PIPESTATUS[0]}
  if (( rc != 0 )); then failed=1; fi
  echo "$name · saída $rc · $D/$name.log"
  echo "$(date +%T) $name $rc" >> "$D/result.log"
}
web() { local name="$1"; shift; run_check "$name" yarn workspace @kacto/web "$@"; }
case "${1:-}" in
  unit|e2e|full|review|volume|retest) ;;
  *) echo "Use unit, e2e, full, review, volume ou retest"; exit 2 ;;
esac
if [[ "$1" != unit ]]; then
  command -v lsof >/dev/null || exit 1
  existing=$(docker ps -a --format '{{.Names}}') || exit 1
  if grep -Eq '^kacto-(postgres|redis)-e2e$' <<< "$existing"; then
    echo "Pilha E2E já existente. Use um ambiente isolado."
    exit 1
  fi
  for port in 3001 3334 5433 6380; do if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null; then echo "Porta ocupada $port";exit 1;fi; done
  export E2E_RETRIES=0
  if [[ "$1" = review ]]; then
    web review test:e2e --reporter=list -g 'finds an example|every section matches|uses the catalog drawer|drops by touch|moving one of 600|info toast'
  elif [[ "$1" = full ]]; then
    unset E2E_RETRIES
    web e2e test:e2e --reporter=list
  elif [[ "$1" = e2e ]]; then
    web visual test:e2e --reporter=list design-system
    web flows test:e2e --reporter=list pipeline conversations
    unset E2E_RETRIES
    web e2e test:e2e --reporter=list
  elif [[ "$1" = volume ]]; then
    export E2E_PRODUCTION=1
    web volume test:e2e --reporter=list pipeline conversations -g 'moving one of|keeps the DOM bounded' --repeat-each=3
    web agents test:e2e --reporter=list ai-actions/operation.spec.ts --repeat-each=3
  else
    web retest test:e2e --reporter=list -g 'uses the full guide panel|combines custom and standard|keeps the banner and filters' --repeat-each=3
    export E2E_PRODUCTION=1
    for i in 1 2; do
      web "agents-fresh-$i" test:e2e --reporter=list ai-actions/operation.spec.ts
    done
  fi
else
  run_check theme yarn workspace @kacto/theme type-check
  run_check contracts yarn workspace @kacto/shared-types type-check
  run_check shared yarn shared:build
  run_check build yarn build:web
  web types type-check
  web lint lint
  web catalog test useCatalog StyleguidePage tokenContract typographyContract motionContract interactionContract
  web http test httpClient sessionBoundary queryKeys
  web cache test inboxCache messageCache useInbox usePipelineLive InboxPage DataTable LoadMoreFooter
  web unit test --maxWorkers=4 --minWorkers=1
  run_check api-types yarn workspace @kacto/api type-check
  run_check api-lint yarn workspace @kacto/api lint
  run_check api-unit yarn workspace @kacto/api test --maxWorkers=3 --minWorkers=1
fi
exit "$failed"
