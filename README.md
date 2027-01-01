# Kacto CRM

> Kacto CRM brings together WhatsApp and Instagram conversations, contacts and sales pipelines. Each account has its own team, devices and permissions. Integrations can use the REST API, MCP and signed webhooks. The dashboard uses a single Kacto CRM identity with light and dark modes.

Local services use the `kacto` Compose project. For a local installation from before the rename, run `yarn services:migrate` once with only the original PostgreSQL and Redis containers running. It briefly stops them, copies and verifies both volumes, then starts the renamed services on the same ports. The original volumes remain available for rollback. Use `KACTO_LOCAL_PROJECT` to select a different stack explicitly. See [deployment notes](DEPLOY.md#kacto-crm) before upgrading an existing host.

If the containers already use the `kacto` project and you rename the checkout from
`pingo` to `kacto` in the same parent directory, run `yarn services:up`. It briefly
recreates the matching database and Redis containers with their existing named
volumes to update the paths stored by Compose. An existing `pingo` directory, a
different configuration or extra containers prevent automatic recovery.

---

## What's inside

| App | Path | Stack | Dev port |
|---|---|---|---|
| **API** | `apps/api` | Node.js · Express 4 · Prisma 7 (Postgres 15) · Redis · MCP · tsyringe DI · Zod · Vitest | `4444` |
| **Connector** | `apps/connector` | Go · whatsmeow · pgx — owns the WhatsApp sessions and the sending | `4455` |
| **Web** | `apps/web` | React 19 · Vite 5 · Chakra UI 3 · TanStack Query 5 · react-i18next · Vitest + Playwright | `4000` |
| **[Site](./apps/site/README.md)** | `apps/site` | React 19 · Vite 5 · Chakra UI 3 · GSAP · Vitest | `4001` |
| **Theme** | `packages/theme` | `@kacto/theme` — the design system (Chakra v3 tokens, semantic tokens, text styles, recipes), consumed as source | — |
| **Shared types** | `packages/shared-types` | `@kacto/shared-types` — the wire contract (DTOs, status unions, `ErrorCodes`, envelope) shared by API, web and site | — |

All but the connector are yarn/Turborepo workspaces.

## Requirements

- Node `>= 26.13` (pinned in `.nvmrc` — run `nvm use`; the image uses Node 26)
- Yarn `1.x` (Classic)
- Docker (local Postgres + Redis)
- Go `>= 1.27`, only to connect real numbers (`brew install go`; without it, `yarn dev` runs everything else)

## Quick start

```bash
nvm use                           # Node 26 (.nvmrc); Yarn refuses to run scripts on an older one
yarn install                      # API + web + site + shared-types + theme
# (optional) cp apps/web/.env.example apps/web/.env

yarn dev                          # creates apps/api/.env if missing, then Postgres + Redis, migrations, test user, API (:4444) + connector (:4455, with Go) + web (:4000)
```

To run the app and the public site together, use `yarn start:all` in place of `yarn dev`. It starts both frontends after the API is ready. Open the [app](http://localhost:4000) and the [site](http://localhost:4001). Ctrl+C stops the foreground processes. Postgres and Redis stay up until `yarn services:down`.

Open **http://localhost:4000** and click **DEV Quick login** in the bottom-left corner, or sign in with `demo@example.com` / `Demo1234!`.

- **`apps/api/.env`:** the first start creates it from `.env.example`, with random secrets. In an existing file, a start only adds the generated secrets that are missing (and says which); nothing else changes, and nothing is created if the shell already sets `NODE_ENV` or `DATABASE_URL`.
- **Test user:** every start (`yarn dev`, `yarn backend:up`, `yarn backend:up-d`) runs `yarn db:prepare`. It regenerates the Prisma client, applies the pending migrations and restores the test user (password, status, verified e-mail, not deleted) without touching its devices or messages. It refuses to run unless `NODE_ENV=local` is set explicitly in `apps/api/.env` (as in `.env.example`) and `DATABASE_URL` points to one of this repo's local databases (`localhost:5442` or the Compose service). E2E verifies its own ephemeral database by Docker identity.
- **Quick login:** lists the active users of your local database and signs in with one click, no password. It needs `NODE_ENV=local` **and** `DEV_QUICK_LOGIN_ENABLED=true` in `apps/api/.env` (the `.env.example` default; add the line if your `.env` is older). The API answers it only to requests from this machine (so not with the API running in Docker, or through `VITE_HTTPS`). It refuses to boot with the flag on outside local, and the web production build does not include it.

**Pair a number:** Devices → Add → Connect, then scan the QR or use a code. Use a spare number while you test. With `WHATSAPP_ENABLED=false`, every endpoint still answers, and connecting returns `WA_GATEWAY_DISABLED`. With it on and the connector stopped, connecting answers 503.

**Connect an agent:** create a token on the **API & MCP** page (`/api`), which also has the steps for each client. The MCP endpoint is `/api/mcp`.

## Commands

### Run

| Command | What it does |
|---|---|
| `yarn start:all` | Local stack with the API, optional connector, app on `:4000` and site on `:4001` in one terminal |
| `yarn dev` | Postgres + Redis + migrations + test user + API and connector (detached) + web. The API and the web have hot reload |
| `yarn backend:up` | Postgres + Redis + API in the **foreground** (you see the API logs) |
| `yarn backend:up-d` | Same, **detached** (logs → `~/.kacto/dev/<checkout>/api.log`) |
| `yarn connector:up` / `yarn connector:up-d` | Build and run the connector with the settings of `apps/api/.env` (detached: logs → `~/.kacto/dev/<checkout>/connector.log`). Run it again after a Go change |
| `yarn connector:down` | Stop the connector, letting it close its sessions |
| `yarn backend:down` | Stop this checkout's detached API and connector and its local Docker services |
| `yarn web:up` | Web dev server on `:4000` |
| `yarn site:up` | Marketing site on `:4001`. Proxies `/api` to the local API on `:4444` |
| `yarn services:up` / `yarn services:down` | Postgres + Redis only (`docker-compose.local.yml`) |
| `yarn docker:reset` | Stop the services **and drop their volumes** (fresh database) |
| `yarn drop:all` | Recover this checkout’s local Compose stack, keeping data volumes |

> The API runs against the **built** `packages/shared-types/dist`; the web reads the package source directly. The root scripts above rebuild it for you — if you start the API any other way (e.g. `yarn workspace @kacto/api dev`), run `yarn shared:build` after editing the package.

### Database (Prisma)

| Command | What it does |
|---|---|
| `yarn db:migrate` | `prisma migrate dev` — apply/create migrations |
| `yarn db:deploy` | `prisma migrate deploy` — apply pending migrations only |
| `yarn db:reset` | Drop and re-apply every migration |
| `yarn db:prepare` | Regenerate the Prisma client + apply pending migrations + restore the test user (runs on every start; local databases only) |
| `yarn db:seed` · `yarn db:reset-seed` | Restore the test user · reset the database, then seed it |
| `yarn db:studio` | Open Prisma Studio |
| `yarn db:generate` | Regenerate the Prisma client |

(`yarn prisma:*` are the same commands under their original names.)

#### Local signup fails after switching from Alpine to pgvector

An older PostgreSQL volume can have text indexes ordered under a different
locale. If signup returns 409 and PostgreSQL reports `account_feature_key_fkey`,
compare `SELECT key FROM feature` with `SELECT key FROM feature WHERE key = 'CONTACTS'`.
If only the full scan finds that key, stop the local API and connector, make
and verify a database backup, then rebuild the application indexes while the
database is idle.

```bash
node scripts/local-compose.mjs exec -T db psql -U postgres -d postgres -c 'REINDEX SCHEMA public'
```

Check the lookup again before restarting. If PostgreSQL reports duplicate
keys, preserve the data and investigate those rows separately.

### Build / quality

| Command | What it does |
|---|---|
| `yarn build` | Build API + web + site + shared-types (Turborepo) |
| `yarn build:web` | Web production build + `dist/version.json` |
| `yarn build:site` | Static marketing site in `apps/site/dist` with `version.json` |
| `yarn validate:plan` · `yarn validate:dev` · `yarn validate:pr` | [Risk-based checks and regression](docs/validation.md) |
| `yarn type-check` · `yarn lint` · `yarn test` | Local checks |
| `cd apps/connector && go test ./...` | The connector's unit tests ([the database ones](./apps/connector/README.md#tests) need one more variable) |
| `yarn workspace @kacto/web test:e2e` | Playwright against an ephemeral stack |
| `yarn format` | Prettier write |

### Deploy / ops

`yarn release:check` · `yarn make-tag` · `yarn deploy` · `yarn hotfix` · `yarn rollback` · `yarn monitor-status` — the release flow. On an updated develop branch, `yarn make-tag && yarn deploy` promotes the next minor to production without prompts. Targets live in `infra/deploy.env` (copy `infra/deploy.env.example`). See [`DEPLOY.md`](./DEPLOY.md) and [`infra/`](./infra).

## Architecture

- **API — module-first Clean Architecture** ([`apps/api/readme.md`](./apps/api/readme.md), [`.claude/patterns/backend-modules.md`](./.claude/patterns/backend-modules.md)). The domains are under `apps/api/src/modules` (`devices`, `conversations`, `messaging` for the unofficial WhatsApp, `whatsapp-official` for Meta's Cloud API, `instagram` for Instagram professional accounts, `webhooks`, …); the chassis (config, DI, HTTP, providers, background jobs) lives in `core/`. Every read is scoped by `account_id`.
- **Connector — the WhatsApp sessions** ([`apps/connector`](./apps/connector/README.md), [`.claude/patterns/connector.md`](./.claude/patterns/connector.md)). A small Go service that is the **only** owner of the sockets (Postgres advisory lock). It shares Postgres with the API, so restarting or deploying the API never drops a connection.
- **Web — feature modules + sidebar shell** ([`apps/web/README.md`](./apps/web/README.md)). `apps/web/src/modules/{auth,devices,conversations,messaging,account,settings}` over a shared `AppShell`, data via DI repositories + TanStack Query, i18n in en/pt-BR/es.
- **Production** — static web on Cloudflare Workers; the API and its data on one server, where only Caddy is public, behind Cloudflare; encrypted offsite backups. Source of truth: [`.claude/skills/devops/reference.md`](./.claude/skills/devops/reference.md).

## Docker / infra files

| File | Purpose |
|---|---|
| `docker-compose.local.yml` | The local stack: `db` + `redis` (+ optional containers for `api` and `connector`) |
| `docker-compose.e2e.yml` | Ephemeral Postgres/Redis for Playwright e2e |
| `docker-compose.smoke.yml` | Boot smoke-test of the production images |
| `apps/api/Dockerfile` | The API image (`runtime` = production, `dev` = local compose) |
| `apps/connector/Dockerfile` | The connector image |
| `infra/` | Server setup, production composes, Caddy, backup, status scripts |

## Claude Code

The repo ships a complete Claude Code setup under `.claude/` (skills, agents, patterns, path-scoped rules, hooks) plus a root `CLAUDE.md` with the task flow.

## License

MIT.
