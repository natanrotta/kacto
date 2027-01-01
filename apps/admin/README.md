# Kacto Admin

The internal panel of the Kacto team, served at `https://adm.kacto.digital`. It lists the people who filled in the form of the public site. Only users with `user.is_support` get in.

## Run

```bash
yarn admin:up
```

It opens on `http://localhost:4002` and forwards `/api` to the local API on `:4444` (start it with `yarn dev` or `yarn backend:up`). Copy `.env.example` to `.env` and set `VITE_GOOGLE_CLIENT_ID`; the Google client must list `http://localhost:4002` as an authorized JavaScript origin. To sign in locally, mark your user in the local database:

```sql
UPDATE "user" SET is_support = true WHERE email = 'you@example.com' AND google_id IS NOT NULL;
```

There is no development login here, by design. The PIN is e-mailed, so the local API needs a working mail sender (or read the PIN from its mail log in `NODE_ENV=local`).

## Sign-in and session

1. **Google** — the button returns an ID token; `POST /admin/auth/google` verifies it and e-mails a 6-digit PIN.
2. **PIN** — `POST /admin/auth/pin/verify` opens a one-hour session in an HttpOnly cookie. There is no refresh.
3. **In the page** — only the user and the session nonce are held, in memory (`core/http/httpClient.ts`). The nonce goes back in `X-CSRF-Token` and is recovered from `GET /admin/auth/me` after a reload. The session ends at its expiry, on a `401`, a lost role or a refused nonce, or when another tab signs in or out (`modules/auth/context`). The query cache is cleared on every session change.

The rules of the API side are in [`.claude/patterns/security.md`](../../.claude/patterns/security.md) § 2.

## Structure

```
src/app            providers, router, the shell
src/core           HTTP client, errors, query client and keys
src/design-system  a copy of the dashboard's components, at the same paths
src/modules/auth        sign-in, the session context, the route gate
src/modules/site-leads  the list of site leads
src/shared         i18n (pt-BR), constants, formatters
```

`src/design-system` is copied from `apps/web/src/design-system`, file for file. Change a component there first, then repeat the change here. A module follows the dashboard's flow: page → controller in `hooks` → `application/queries` → repository → HTTP client; pages and components never import `infrastructure`.

## Add a module

1. API: a route under `/api/admin/...` behind `supportAuthMiddleware()`, listed in `scripts/account-access.json` (`support`), then `node --env-file=apps/api/.env.e2e.example scripts/operation-inventory.mjs --update`.
2. Contract: the DTOs in `packages/shared-types/src/admin.ts`.
3. Panel: the module in `src/modules`, its route in `app/router` and its entry in `app/layout/navigation.ts`.

## Checks

```bash
yarn workspace @kacto/admin type-check
yarn workspace @kacto/admin lint
yarn workspace @kacto/admin test
yarn build:admin
```

## Deploy

Static files (`apps/admin/dist`, with `_headers` and `_redirects`). The release pipeline does not publish it yet: see [`DEPLOY.md`](../../DEPLOY.md) § Painel interno.
