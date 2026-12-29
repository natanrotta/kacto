# DevOps / Infra — reference (single source)

> Read by `/devops`: the production architecture, the runbook and the backlog. Command cheat-sheet: `DEPLOY.md`.
> Artifacts: `infra/` (`infra/README.md`). One-time activation: `infra/RUNBOOK.md`. Ops: `Makefile`.
> **Status:** the repository is **public**: the server's IP and the domain live only in the operator's
> `infra/deploy.env`, never here. When this file and the code disagree, the code wins and this file is fixed in the
> same change.

## Live environment
- **One server** (Hostinger VPS, Ubuntu 26.04, x86_64, 2 vCPU, 8 GB RAM, 2 GB swap): the API, the connector, Postgres, Redis and Caddy. Prepared by `make host-setup`.
- **Web:** Cloudflare Workers. **Edge:** Cloudflare, in front of the API.
- Check the state with `yarn monitor-status`, `make app-status` and `make backup-status`. Do not assume it.

## Architecture
- **Web:** static build (`yarn build:web` → `apps/web/dist` + `version.json` and `_headers`; the routes are in the root `wrangler.jsonc`) on Cloudflare Workers, published manually by `yarn deploy` or `yarn hotfix`.
- **Edge:** Cloudflare (proxied, "Full (strict)") → Caddy (80/443, host network, Cloudflare Origin Certificate) → the API on `127.0.0.1:3333`. ufw opens 80/443 only to Cloudflare's ranges, and SSH takes keys only.
- **Private Docker network `kacto`** (external, shared by `infra/app` and `infra/data`): `api`, `connector:4455`, `db:5432`, `redis:6379` (cache and rate limits, `volatile-lru`) and `node-exporter:9100`. Only the API publishes a port, on loopback. **A published port bypasses ufw**: never add `ports` to the others.
- **`/opt/kacto/app/infra`** on the server is a copy made by `make host-setup`, not a checkout. `yarn deploy` is what sends `docker-compose.prod.yml`, always the one of the tag.
- **Two services, deployed separately:**
  - the **API** (HTTP + MCP + every background job) runs as ONE replica because it runs `prisma migrate deploy` on boot (`apps/api/docker-entrypoint.sh`). An extra one needs `RUN_MIGRATIONS=false`; the replicas share the pg-boss jobs (one per key at a time) and each job claims its rows in Postgres (SKIP LOCKED or a lease), so nothing is done twice, but a "sync now" of the history lives in the memory of the replica that runs it. It holds no socket: replace it at any time;
  - the **connector** (`apps/connector`, Go) owns the WhatsApp sockets and runs as ONE replica, always. A Postgres **advisory lock** makes a second one refuse to start, and losing the lock ends the process (Docker starts it again). Replacing it drops the connections for a few seconds; they come back by themselves.
- **They meet in Postgres** (`.claude/patterns/connector.md`). With the connector down, the API keeps answering and saving the sends; what needs the live connection answers 503.
- **Order:** the API first (migrations), then the connector, when it changes.
- **Graceful shutdown:** connector: SIGTERM → finish the send in progress and close the sockets **without** logout, up to 25 s < `stop_grace_period: 45s`. API: SIGTERM → drain HTTP and the live streams, then the background jobs (waiting for the ones running, the webhook deliveries included), then the event listener, then the cache and the rate-limit store. App ceiling `SHUTDOWN_TIMEOUT_MS` (≤ 60 000, schema-enforced) < compose `stop_grace_period: 60s`.

## Verified in code (re-check when touching)
- Health: `GET /healthz` → `ok` (no DB, the container HEALTHCHECK) · `GET /api/health` → `{ ok, version, uptimeSeconds, gateway?: { devices: { total, connected } } }`. A disconnected device never flips health (no restart storm).
- Version: `APP_VERSION` (+ `GIT_COMMIT`) stamped by `build-api.yml`; must stay **commented** in `.env.prod`.
- Env contract: `apps/api/src/core/config/schema/` (Zod, exits 1 on boot). `env-example.spec.ts` gates BOTH `apps/api/.env.example` and `infra/.env.prod.example` in both directions (`RUN_MIGRATIONS` is the only container-only key) and, in the prod template, pins `NODE_ENV=production`, `WHATSAPP_ENABLED=true` and `DEV_QUICK_LOGIN_ENABLED=false`, and keeps `APP_VERSION` / `GIT_COMMIT` commented.
- Dev quick login (`GET /api/dev/users`, `POST /api/dev/impersonate`): mounted only with `NODE_ENV=local` **and** `DEV_QUICK_LOGIN_ENABLED=true`, re-checked on every request by `localOnlyMiddleware` (404 unless the socket is loopback and the raw `Host` is local). The API refuses to boot with the flag on outside local; a production env keeps it `false`.
- Runtime: Node 26 everywhere — `.nvmrc` (26.13.0), `engines >=26.13.0`, image `node:26-alpine` (which ships neither yarn nor corepack: the Dockerfile installs the classic yarn pinned in the root `packageManager`).
- Ports: container `API_PORT` default `3333`; local dev `4444` (web `4000`); e2e API `3334` / web `3001` / Postgres `5433` / Redis `6380`; local Postgres `5442` / Redis `6389`.
- Proxy: `app.set("trust proxy", 1)`; Caddy sets `X-Forwarded-For` = `CF-Connecting-IP`.
- Bodies: `express.json({ limit: "10kb" })` (64 KB on `/api/v1`, `/api/mcp`, `/api/official` and the dashboard's single send); the inbound webhooks of Meta verify their raw body, so nothing on the way may re-encode it.
- SSE: `GET /api/events/live` (dashboard, cookie session, cross-origin with credentials). Named `ping` every 25 s (`LIVE_HEARTBEAT_MS`), stream closed after ~5 min, 20 streams per account and 5000 per replica (`429` above). Caddy `flush_interval -1`; no `encode` on it; HTTP/2 to the browser; watch `pg_notification_queue_usage()`. Detail: `infra/README.md` › "Live stream (SSE)".
- Background work: jobs on a pg-boss queue in Postgres (schema `pgboss`), run by every API process (`core/service/background/background-jobs.ts`) and asked for by events, not by a clock; every queue is `stately` with a key per job, and each job claims its rows in Postgres, so several replicas are safe. On a clock only the waiting chats and the sweep of the account's events (each a pg-boss cron every minute), and the daily tasks (retention purges, the files of deleted messages, marking the devices whose Meta token ended) at 03:00 São Paulo under a Postgres advisory lock (`daily.ts`). No worker, no broker, no cron container. Table: `infra/README.md` › "Background work".
- Outbound webhooks are customer URLs (HMAC-signed) → an SSRF surface owned by `/security`.

## Local releases
- No hosted CI or registry. Run `yarn release:check` on a clean checkout. Checks include CLI, unit, database, Go, browser tests, packaging and boot.
- `yarn make-tag` integrates origin/develop and origin/main in a temporary worktree. Store archives and Web in `~/.kacto/releases/vX.Y` and push the annotated tag and release/vX.Y atomically.
- `yarn deploy` validates hashes and the Worker, locks the VPS, sends the selected images via SCP, runs migrations, verifies API and connector, publishes the Web with Wrangler and verifies the SHA before advancing main. Follow the maintenance procedure for v1.12 in infra/RUNBOOK.md.
- `yarn hotfix` ships a hotfix/* branch based on origin/main and merges main back into develop. `yarn rollback` restores a compatible release with a new commit. See DEPLOY.md.
- ONE `apps/api/Dockerfile`: `base → deps → build / prod-deps → runtime` (+ `dev` for `docker-compose.local.yml`). Runtime stage: non-root `node` user, prod deps only, `dist/` without tests, `exec node` as PID 1. The root `.dockerignore` keeps `.env*`, `apps/web`, `infra`, `.git`, `node_modules` out of the context.

## Operator configuration
- **Your machine:** `infra/deploy.env` (gitignored; template `infra/deploy.env.example`) — `API_URL`, `WEB_URL`, `SITE_URL`, `APP_HOST`, `DATA_HOST`, `SSH_USER`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_GOOGLE_CLIENT_ID`, `VITE_BUGSNAG_API_KEY`. A blank `DATA_HOST` means `APP_HOST`. Read by `scripts/lib/deploy-cli.mjs` (`process.loadEnvFile`) and by the `Makefile`; shell env / `make VAR=` win.
- **Server:** `infra/.env.prod`, `infra/.env.connector`, `infra/data/secrets/db_password.txt` and `infra/data/.env` (all 600, created once by `setup-host.sh`) · `infra/app/.env` (644, no secret: `API_DOMAIN` + the live images) · `/etc/caddy/certs/origin.{key,csr,crt}` · `/etc/kacto/backup.env` · rclone config (root, `no_check_bucket = true`).
- **Local dev:** one compose — `docker-compose.local.yml` (`yarn services:up|down`, `yarn docker:reset`), project name fixed to `kacto` so every worktree shares one stack. `yarn dev`, `yarn backend:up` and `yarn backend:up-d` run `yarn db:prepare` first (apply migrations + idempotent seed of the test user); it refuses any `NODE_ENV` other than `local` and any database that is not one of this repo's local `host:port` pairs (`core/database/local-database-guard.ts`). Production never runs it.

## Provision from scratch
`make host-setup` → Cloudflare (DNS, origin certificate, web) → `yarn make-tag` + `yarn deploy` → backup **before any
real data** → `yarn monitor-status`, `make restore-drill`. Step by step: `infra/RUNBOOK.md` › A and B.

## Runbook — when to run what
- **New env var:** add it to the schema + `apps/api/.env.example` + `infra/.env.prod.example` (the spec fails otherwise) → set it in the server's `.env.prod` → `make apply-env`. A new secret is yours to create: `setup-host.sh` never changes an existing file.
- **New migration:** ship it in a release — `yarn deploy` applies it before it replaces the API.
- **Changed `infra/` (other than the API's compose):** commit it and run `make host-setup`. It recreates Caddy. Keep it additive: `yarn rollback` does not revert schema, and the running connector must keep working on the new one.
- **Release**. From updated develop run `yarn make-tag`, `yarn deploy`, then `yarn monitor-status`. Check changes to apps/connector before replacing it.
- **A number is offline:** see "WhatsApp connector" in `infra/RUNBOOK.md`.
- **Deploy failed, "Produção INTOCADA":** read the reason it shows. If the server is not ready, run `make host-setup`. Only the check from outside failed → the version is live: DNS, Cloudflare, the certificate or Caddy.
- **Deploy failed after the cutover:** read the pulled logs → `yarn rollback` to the suggested version.
- **Quarterly:** `make restore-drill AGE_KEY=…`.

## Gaps / backlog
- External uptime monitor on `/healthz` — **gate before real traffic.**
- PITR / pgBackRest (tier 2) when the data justifies it; the R2 lifecycle rule for `uploads/` (7 days) is configured per bucket.
- One server for everything: losing it takes the API and the database together, so the offsite backup is what brings Kacto back. Moving the database out needs a private tunnel (there was a WireGuard setup in the git history).
- `restore-drill.sh` leaves the downloaded dump / test container behind when it fails midway (no `trap`).
- `yarn drop:all` removes every Docker container on the machine, not only Kacto's.
- `caddy:2-alpine` and the Postgres/Redis images float on their major tags (node-exporter is pinned).
- Terms from another project's domain remain inside `apps/api/src` (error-reporter redaction keys and comments, logger comments, some spec fixtures) — runtime code, out of the infra sweep.
