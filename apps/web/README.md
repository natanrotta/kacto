# @kacto/web

Kacto CRM is the React and Vite client for messaging, customer records, sales pipelines, automation and account administration.

**Design system:** `@kacto/theme` (`packages/theme`) — tokens, semantic tokens, text styles and recipes. The app only composes it.

**Type:** Inter for everything and Geist Mono for IDs, tokens and code, self-hosted by `@kacto/theme/fonts`.

**Stack:** React 19 · Vite 5 · TypeScript (strict) · Chakra UI v3 (+ `next-themes`) · TanStack Query 5 · axios · react-hook-form + Zod · react-i18next (pt-BR / en / es) · lucide-react · Bugsnag · Vitest (unit) · Playwright (e2e).

## Structure

- `src/app` owns providers, layout, routing and theme contract tests.
- [Modules](src/modules/README.md) own routes, controllers, UI, domain rules and repositories. Create features here first.
- `src/design-system` contains foundations, actions, data, feedback, forms, layout, media, navigation, overlays, motion and internal Chakra primitives. Import a specific public control to keep optional editors lazy. Start with the Styleguide, add a working example in `modules/development/catalog` and a colocated test with each new visual contract.
- `src/entities` contains shared product vocabulary and views such as chat bubbles. `src/shared` holds hooks, utilities, constants and locales. `src/core` owns dependency wiring, transport, session boundaries, query policies and security.
- The `@/` alias covers the full source tree in TypeScript, Vitest and Vite. Tests live beside their sources, with browser journeys under `e2e`.

## Routing

The app combines lazy module entries with guards and shared layouts. The route registry is [AppRouter](src/app/router/AppRouter.tsx). Authentication, email confirmation, password recovery and OAuth consent render outside the protected shell. The account gates Home, Contacts, Inbox, Pipeline, campaigns, agents, Marketplace, settings and device pages. Older device, template and API links still open their settings panels. The local Styleguide at `/dev/styleguide` requires a session. Its code and sample sources are excluded from production.

## Data flow & auth

- `httpClient` (axios, `withCredentials`) calls `/api/*`; the Vite dev server proxies it to the API on `:4444`. Pages never call it: **page → module hook (TanStack Query) → `core/di` repository → `httpClient`**.
- The session JWT rides the httpOnly `kacto_at` cookie and is never read by JS. The client echoes the `kacto_csrf` cookie as `X-CSRF-Token`, unwraps `{ ok, data }`, and refreshes silently on `AUTH_TOKEN_EXPIRED | INVALID | REVOKED | AUTH_NO_TOKEN` only.
- During sign-up the API issues a scoped `email:verify` token; it lives in `sessionStorage` and is sent only to `/auth/email-verification/*`.
- Every session end (sign-out or expiry) clears the query cache and every `@kacto-web:*` storage key except the device preferences (language, device list layout).
- One authenticated event stream per session delivers updates. The menu shares summary queries with Home. QR pairing and nonterminal sends can poll while active. Stop observers on close. Connection recovery reconciles affected data.
- Each infinite list asks for 20 items. The numbered Knowledge view has a separate contract. Follow the [feature examples](src/modules/README.md) and [performance checks](scripts/foundation/README.md).

## Environment

All variables are optional locally (copy `.env.example` to `.env`). They are public — they ship in the bundle.

| Var | Purpose |
|---|---|
| `VITE_API_URL` | API base, **including** `/api` (e.g. `https://api.example.com/api`). Empty → the Vite `/api` proxy. |
| `VITE_GOOGLE_CLIENT_ID` | Enables "Sign in with Google" (must match the API's `GOOGLE_CLIENT_ID`). |
| `VITE_BUGSNAG_API_KEY` | Error + performance reporting. Empty → disabled. |
| `VITE_QUERY_DEVTOOLS` | Set to `true` to show the local query inspector. |

The release script passes `VITE_APP_VERSION` directly to the build process. The version is resolved before Vite loads `.env`.

## Commands

Run `yarn architecture` from this package to check import boundaries and cycles. See the [module guide](src/modules/README.md) for the contribution checklist.

From the repo root:

```bash
yarn web:up        # dev server on http://localhost:4000 (HMR)
yarn build:web     # production build + dist/version.json
```

Inside `apps/web`:

```bash
yarn dev           # vite dev (:4000)
yarn build         # tsc + vite build
yarn test          # Vitest unit tests
yarn test:e2e      # Playwright — boots its own stack (ephemeral Postgres, Redis, API and web ports)
yarn test:e2e --update-snapshots   # accept an intended visual change (gallery + screen baselines)
```

> Authenticated flows need the API (`yarn backend:up-d`). Seeded login: `demo@example.com` / `Demo1234!`, or the **DEV Quick login** button on the sign-in page (`vite dev` only).

## Deploy

A static build on a CDN / static host (Cloudflare Workers), deployed on push to `main`. Build command: `yarn build:web`; output: `apps/web/dist`. The generated `dist/version.json` (commit, branch, build time) is what `yarn monitor-status` reads to show the live commit. See [`DEPLOY.md`](../../DEPLOY.md).

## Testing

- **Unit:** Vitest, co-located `*.spec.{ts,tsx}`.
- **E2E:** Playwright in `apps/web/e2e` (fixtures + api client + page objects + specs), orchestrated by `scripts/e2e-run.ts`. Visual baselines (the `/dev/styleguide` gallery and the app screens, light and dark) live in `e2e/tests/__screenshots__/` and are compared on macOS only. Conventions: [`.claude/patterns/e2e.md`](../../.claude/patterns/e2e.md). The HTML report lands in `.playwright/` (git-ignored) — `yarn test:e2e:report`.
