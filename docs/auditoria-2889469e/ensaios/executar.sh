#!/usr/bin/env bash
# Rodar na raiz do worktree com os serviços descartáveis descritos em ensaios.md.
set -euo pipefail
lab=docs/auditoria-2889469e/ensaios
test -d "$lab" && test -d apps/api/src/test || exit 1
: "${DATABASE_URL:?Defina DATABASE_URL do banco descartável audit_2889}"
case "$DATABASE_URL" in
  postgresql://postgres:*@127.0.0.1:55496/audit_2889) ;;
  *) echo "Use o banco de ensaio isolado" >&2; exit 1 ;;
esac
export API_TEST_DATABASE_URL="$DATABASE_URL" API_TEST_REDIS_PORT=6398
export REDIS_HOST=127.0.0.1 REDIS_PORT=6398 REDIS_PASSWORD='' REDIS_DB=6
export WHATSAPP_ENABLED=false RESEND_API_KEY='' OPENAI_API_KEY='' JEV_API_KEY=''
dst=$(mktemp -d apps/api/src/test/audit2889.XXXXXXXX)
trap 'for f in "$dst"/*.spec.ts; do if test -f "$f"; then unlink "$f"; fi; done; rmdir "$dst"' EXIT
for f in "$lab"/*.ts; do cp "$f" "$dst/$(basename "$f" .ts).spec.ts"; done
(cd apps/api && yarn test "${dst#apps/api/}" --maxWorkers=1 --minWorkers=1)
