# Activation runbook (one-time) — Deploy + Backup

Operational checklist to make **one-click deploy** and **database backup** fully functional in production.
The artifacts are already in the repo; what's left is the **secret/registration setup** (outside the repo,
done by the operator). Full detail: `.claude/skills/devops/reference.md` · backup: `infra/backup/README.md`.

> Recommended order: **0) targets** → **A) server, Cloudflare and first deploy** → **B) database backup**. All steps
> are safe to repeat.

---

## CRM retention schema transition

The release containing `20270222000001_crm_deletion_scope` changes how data is hidden. Older readers expose retired deals and older workers can destroy retained records. The deployment check refuses a version on the wrong side of this boundary. Schedule a maintenance window. Disable automatic promotion across this boundary.

1. Rehearse with an encrypted copy in isolation. Confirm object lifecycles, available space and the recovery log kept outside the copy. Record account counts, pending receipts and outbox positions. Keep this release off production until the coordinated restore and purge exercises pass.
2. Stop admissions, leave provider retries enabled, drain in-flight calls and stop **all** API, MCP, job and connector replicas. Check all hosts and DB sessions. Prevent older images from restarting. Never acknowledge an inbound delivery that has not been persisted.
3. Apply the complete migration set from the approved API image with `prisma migrate deploy` in isolation. Check migration history, active/retired counts by account, the live name indexes and the delivery backlog. If any check fails, keep services stopped and repair forward.
4. Deploy compatible API and connector images together. Verify a scoped read, a private inbound replay, a paused webhook and a deleted contact before reopening traffic. Reconcile uncertain external calls before retries. Roll back only within the compatible schema family. Any recovery from a snapshot must reapply subsequent restrictions and reconcile receipts before enabling traffic.

## 0) Targets — `infra/deploy.env` (your machine)

```sh
cp infra/deploy.env.example infra/deploy.env   # gitignored
# fill API_URL, WEB_URL, APP_HOST, CLOUDFLARE_ACCOUNT_ID and public Web variables
```

The same file feeds `yarn deploy|rollback|monitor-status` and every `make` target; a variable exported in the
shell (or `make VAR=…`) wins over it. A target whose host is unset fails before any SSH.

---

## A) Server, Cloudflare and first deploy

### Server

1. Install your SSH key (it asks for the root password once): `ssh-copy-id -i ~/.ssh/id_ed25519.pub root@<server>`.
2. ```sh
   make host-setup
   ```
   It updates the system and installs Docker and swap, creates the secrets, starts the database, the Redis and Caddy,
   opens 80/443 only to Cloudflare, and **turns the SSH password off**. It checks first that this session used a key.
   If you ever lose the key, use the terminal in the provider's panel.
3. Store a copy of `/opt/kacto/app/infra/.env.prod` in your vault, away from the database backups. **Losing
   `MESSAGE_ENCRYPTION_KEY` makes the receivers' webhook secrets unreadable.** The messages are not encrypted.
4. Fill in the optional integrations that you use (MillionSend, Cloudflare R2, Bugsnag, Google).
   For platform mail, verify `kacto.digital` in MillionSend and store a sending-only key scoped to that domain
   in `MILLIONSEND_MAIL_API_KEY`. Confirmation and invitation messages use `contato@kacto.digital`.
   Login, password reset and account alerts use `suporte@kacto.digital`. These addresses are for sending only.
   Keep campaign credentials separate. With no platform key, the legacy `RESEND_API_KEY` and `MAIL_FROM`
   still work. With neither key, production mail fails. No provider switch occurs on a send failure.
   Let pending mail finish before changing providers because retry keys are provider-specific.
   After deployment, run `make apply-env` when replacing a key, verify delivery, then revoke the old key.

### Cloudflare

1. **Domain:** add it to Cloudflare, and change its nameservers at the registrar to the two that Cloudflare shows.
   Wait until it is **Active**.
2. **DNS:** an `A` record, `api` → the server's IP, **Proxied** (orange).
3. **Origin certificate:** SSL/TLS → Origin Server → Create Certificate → *Use my private key and CSR*. Paste what this
   prints: `ssh root@<server> cat /etc/caddy/certs/origin.csr`. Save the certificate that Cloudflare shows as
   `/etc/caddy/certs/origin.crt` on the server, and then
   `cd /opt/kacto/app/infra/app && docker compose -f docker-compose.caddy.yml restart`.
4. **SSL/TLS → Overview:** mode **Full (strict)**.
5. **Web**. Keep the static Worker `kacto` in manual mode. In Settings → Builds enable **Disable builds** for production and turn off **Builds for Preview branches**. Keep the existing custom domain, `workers_dev: false` and `preview_urls: false`. Use the [local release CLI](../DEPLOY.md) to publish the compiled files. Configure public build variables in `infra/deploy.env` and validate credentials with `yarn deploy:token`.

   Then add the custom domain in the Worker's settings: `WEB_URL`, which can be the domain itself or a subdomain such
   as `app.<domain>`. The login only works there: its cookies belong to `.<domain>`, so `*.workers.dev` cannot sign in.

### Bugsnag on the free plan

Open the Stability Center in [Bugsnag](https://app.bugsnag.com/). Production projects are starred. Each Inbox has a private **Falhas abertas · 24 h** filter for open errors with severity `error` in the last day. Clear the filter to include warnings. The Overview also lists unhandled errors and items for review.

| Project | Stage | Notifier key |
| --- | --- | --- |
| Kacto API PROD | `production` | `BUGSNAG_API_KEY` in the server's `/opt/kacto/app/infra/.env.prod` |
| Kacto Web PROD | `production` | `VITE_BUGSNAG_API_KEY` in the operator's `infra/deploy.env` |
| Kacto API LOCAL | `local` | `BUGSNAG_API_KEY` in `apps/api/.env` |
| Kacto Web LOCAL | `development` | `VITE_BUGSNAG_API_KEY` in `apps/web/.env.development.local` |

Use a distinct notifier key per row. Only the Web notifier key belongs in the public bundle. Keep all values out of Git. Restart local processes after edits. For a new worktree, copy the development-only Vite file as well as the API environment. Leaving a key empty disables reporting.

After an API change, use `make apply-env`, check for `Bugsnag initialized` and verify `/api/health` still reports the same version. Set the Web key **before** building release artifacts. Changing Worker bindings or republishing an existing bundle cannot update it. Verify the release and stage in Bugsnag after deployment.

Check **Settings → Event usage** for the shared daily allowance. At setup the organization had 250 events per day. For HTTP 401, 403 and 429 warnings, only the first per status per process in each rolling hour goes to Bugsnag. Every occurrence stays in the API logs. Restarts reset that window. Crashes and 5xx responses bypass this limit. Use an informational synthetic event without personal data for verification, then mark only that test as fixed.

For Web stack traces, check **Project settings → Uploaded mapping files → Source maps**. Match the exact version and asset URL. The [deployment guide](../DEPLOY.md#mapas-privados-do-web-no-bugsnag) explains how to retry the private upload without deploying again. Keep the maps out of the Worker and the public repository.

The API entrypoint enables Node source maps. The runtime image keeps the compiler maps next to the JavaScript in `dist/`. Node resolves stack frames before the SDK receives the error. Keep `sendCode: false` so the SDK omits code snippets. No upload or extra API key is needed for the server.

To investigate a reported HTTP error, start with the release and error code. In the event's **request** metadata, check `resource` to disambiguate nested routes such as `/:id`. Look up `requestId` in the API's structured logs. The matching `http operation` entry includes status, duration and SQL call count. The API generates this ID and returns it as `X-Request-Id`. Keep personal data out of troubleshooting notes.

### Change the domain

1. Change `API_URL` and `WEB_URL` in `infra/deploy.env`, on your machine.
2. On the server, change `ALLOWED_ORIGIN`, `FRONTEND_URL`, `COOKIE_DOMAIN`, `API_PUBLIC_URL` and `MAIL_FROM` in
   `.env.prod` (an existing file is never changed by the script).
3. `make host-setup`, for Caddy and a new CSR (the key stays), and then `make apply-env`.
4. Repeat "Cloudflare" above for the new domain: DNS, certificate, SSL, `VITE_API_URL` (it needs a new build) and the
   custom domain. Everybody has to sign in again.

### First deploy

```sh
git switch develop && git pull --ff-only
yarn make-tag --interactive    # first installation
yarn deploy --interactive      # the connector goes along, because the server has none yet
yarn monitor-status
```

Configure the custom domain before deployment. If public verification fails, check `make app-status` and retry the same version after fixing the cause.

### Upgrade from v1.12 with existing data

The v1.12 API depends on `deal.description`. It cannot run against the new schema. Do not use the ordinary migrate-before-stop sequence or reset the database for this upgrade.

1. Verify the current tag, the candidate images and a tested encrypted backup. Check for non-null deal descriptions again under the final write freeze and stop if any exist. Preserve the full text before proceeding.
2. Rehearse a logical restore in an isolated PG15 instance with vector available, no workers, connector or network access. Check database locale and encoding, migration history, account, deal, contact, chat, message and device counts and invalid indexes. Keep backup keys outside the server.
3. During the approved window, block incoming requests, stop API, jobs and connector gracefully and preserve the previous images, configuration, Redis state and PostgreSQL volume. Restore the final consistent dump to a separate volume. Apply the release migrations there, check the counts, migrations, extensions and indexes again. Preserve the old volume intact.
4. Set `KACTO_PG_VOLUME` in `infra/data/.env` to the exact Docker volume name of the restored database. If Redis also uses a separate volume, set `KACTO_REDIS_VOLUME` to its name. Check both mounts before starting the API. Keep these settings on subsequent host setups. Without them Compose selects the original project volumes.
5. Before accepting traffic, verify readiness using the new API, the dedicated context cache, and the primary Redis configured for no eviction. A safe rollback to the original database requires that no new writes, worker effects or connector session changes have occurred. If this check fails, restore the previous configuration and services on the preserved volume.
6. Once jobs, connector or writes have resumed, prefer a forward fix. Before any database switch reconcile changed messages, connector credentials, pending deliveries, idempotency records and external effects. Never replay all jobs or switch to the old image against the new schema. Confirm the connector and public health, then release the matching dashboard.

### Release notes that change how to deploy

**Historical baseline (20270109000000_baseline).**
The migrations were squashed into a new baseline. It cannot upgrade the
databases of an older version: follow **D) The rebuild: start on empty databases** before its first `yarn deploy`.
What changes for whoever runs or uses Kacto:

- **Customers start over:** accounts, devices, API tokens and webhook secrets are created again, and every number is
  paired again. Tell them before.
- **New `.env.prod` keys:** compare with `infra/.env.prod.example` (the env spec fails the build when they drift).
- **Cloudflare R2** — verify the production bucket, scoped credentials, web origin and the seven-day expiration
  of `uploads/` using [Media in R2](README.md#media-in-r2-outside-the-pg_dump-scope).
- **Process roles** use a single API image and pg-boss in Postgres. Default to combined for a single replica.
  Use the deployment procedure under [Process roles](#process-roles) for a split deployment.
  The templates are imported when a customer presses "Sincronizar" and when Meta's template webhook arrives.
- **The live stream** (`GET /api/events/live`) needs the proxy as in `infra/README.md` › "Live stream (SSE)": no
  buffering, HTTP/2 to the browser, CORS with credentials, and an eye on `pg_notification_queue_usage()`.
- **Postgres:** the migrations create `pg_trgm` and `btree_gin`; the user of `DATABASE_URL` must own the database.
- **Public API:** a "delete for everyone" (`DELETE …/messages/:id?for=everyone`) answers `202` with a send to follow
  (it was `204`); a retried `Idempotency-Key` after its upload expired (24 h) answers `MEDIA_NOT_FOUND`. The outbound
  webhooks of Instagram comments and mentions (`onComment`, `onMention`) are delivered; `onAlert` is gone (alerts stay
  in the event log, read with `get_updates`).

---

## B) Database backup — dump → object storage, with retention

Logical dump on a schedule → client-side encrypted (`age`) → offsite object storage → keep the most recent
dumps (`daily/`) → dead-man switch. Keep weekly copies for 28 days and monthly copies for 30 days from capture. Step-by-step and restore commands
in `infra/backup/README.md`.

1. **`age` key** (the PRIVATE one stays OFFSITE, never on the host):
   ```sh
   age-keygen -o backup-age.key    # on YOUR machine; "Public key: age1..." → AGE_RECIPIENT
   ```
   Store `backup-age.key` in a vault (1Password/etc). **Losing it = permanent data loss.**
2. **Object storage:** create the `kacto-backups` bucket + an API token scoped to it with
   **Object Read & Write** → generates an **Access Key ID + Secret Access Key + endpoint**.
   On the server, `rclone config` (or write `/root/.config/rclone/rclone.conf` as **root**):
   type=s3, the access/secret, the endpoint, and **`no_check_bucket = true`**.
   - ⚠️ **`no_check_bucket = true` is required** for a bucket-scoped token — without it rclone tries to
     check/create the bucket and gets a **403**.
   - ✅ Validate with `rclone lsf <remote>:kacto-backups/` (inside the bucket) — **not** `rclone lsd`
     (lists the whole account → 403 on a scoped token).
   - Confirm **egress** from the server to the storage endpoint (if `ufw` is `deny outgoing`, the upload
     fails silently — only the dead-man switch catches it).
3. **Dead-man switch:** create a check at healthchecks.io → copy the ping URL. Set the check period to match
   the schedule + grace.
4. **`/etc/kacto/backup.env`** (on the server): copy from `infra/backup/backup.env.example`, fill in
   `AGE_RECIPIENT` · `HC_PING_URL` · `RCLONE_*` (optional `DAILY_RETENTION_COUNT`), then `chmod 600`.
5. **Activate (from your machine):**
   ```sh
   make backup-setup     # copy the scripts + install/enable the timers
   make backup-now       # run a dump NOW and show the log
   make backup-check     # verify retention
   make backup-status    # scheduled timers + count/latest dumps offsite
   ```
6. **GATE — restore-drill** (a backup never restored is a hypothesis):
   ```sh
   make restore-drill AGE_KEY=/path/backup-age.key
   # downloads the latest dump, decrypts it, and restores into a DISPOSABLE Postgres (does not touch prod)
   ```
   Only consider the backup "active" after the drill passes.

---

## C) WhatsApp connector — day to day

**Where to look:** the device page in the dashboard shows the alert, what to do and the connection history.
Then `make app-status` (is the connector healthy? how many restarts?) and `make logs-connector`.

| What you see | What to do |
|---|---|
| "Connecting" again and again | Network or WhatsApp trouble. It backs off and keeps trying by itself. Do not restart it: that does not help. |
| "Open elsewhere" | The same session runs in another place. Find it and stop it, then click Connect. |
| "Unlinked" | WhatsApp or the phone removed the pairing. Pair again. |
| "Temporary ban" | Wait: it comes back by itself at the time shown. Do not pair the number elsewhere meanwhile. Review what was being sent. |
| "Banned" | Nothing to do here: ask for a review in WhatsApp, on the phone. |
| "Needs an update" | Update whatsmeow (below), deploy and replace the connector, then click Connect. The pairing is kept. |
| "Needs attention" | Check the history and the logs before you click Connect. |
| "The phone has been silent" | Open WhatsApp on that phone. It unlinks Kacto after about 14 days without it. |
| The connector container keeps restarting | `make logs-connector`. "Lock" = another connector uses this database (a local one, or an old container): stop that one. Otherwise, check the database (`make db-status`). |

**Update whatsmeow** (pinned in `apps/connector/go.mod`): follow `.claude/patterns/connector.md` §7 — backup
first, then a spare number for at least a day, then the others. Its tables migrate by themselves and never go
back, so after an update an **older connector may not start**: prefer to fix forward.

### Restore and the WhatsApp sessions

A session's keys change with every message. A restored backup brings back **old** keys, and WhatsApp may no
longer accept them: messages fail to decrypt, or the number is unlinked. Two copies of the same session also
fight each other.

1. **Never** start a connector on a restored copy while the real one runs. A drill only checks the data.
2. In a real recovery, stop the connector first (`docker stop kacto-connector`), and then restore.
3. **Before you start it again**, hold the messages that were still in the queue. They would be sent by
   themselves as soon as the number connects, and some of them may have left after the backup:

   ```sql
   UPDATE message m
      SET status = 'UNCERTAIN', updated_at = now()
     FROM device d
    WHERE d.id = m.device_id
      AND d.type = 'WHATSAPP'
      AND m.type = 'OUTBOUND'
      AND m.idempotency_key IS NOT NULL
      AND m.status IN ('PENDING', 'SENDING');
   ```

4. Start it: `docker start kacto-connector`.
5. Test each number with a message in each direction. If one fails, use **Unlink** and pair it again. The
   device, its settings, its tokens and its history stay.
6. Those messages stay `UNCERTAIN` until a late receipt settles them: Kacto never sends them again. Check the
   chats in **Conversations**, and send as a new message only what did not arrive. A message that left after the
   backup is back in its earlier state too.

---

## D) The rebuild: start on empty databases (once)

Historical procedure for the baseline only. Do not reset an existing v1.12 installation.

The rebuild starts from empty databases. It cannot upgrade an older one: on it, `prisma migrate deploy` fails at once,
the new API does not start, and your data stays as it was. Still, **do the reset before its first deploy**: see
"Deployed too early?" below. **The reset erases everything:** accounts, users, devices, messages, API tokens and the
WhatsApp sessions. Afterwards, everybody signs up again, every number is paired again, and every integration needs a
new token and a new webhook secret. There is no data migration and no compatibility with the previous image.

Do it in a quiet hour. No number works from step 3 to step 8.

1. Write down what has to be created again: the names of the devices, their webhook URLs, and who uses each token.
2. `make backup-now`, and check it with `make backup-check`. It is the only way back.
3. Stop everything that uses the database, on the server:
   `docker stop kacto-api kacto-connector`.
4. On the phones, remove Kacto under **Linked devices**. The keys are about to be erased, and it would stay listed there.
5. Run `make host-setup`, which starts the database and Redis. Check that nothing else is connected
   (`SELECT application_name, client_addr FROM pg_stat_activity WHERE datname = current_database()`). Then empty the
   database, the sessions included:

   ```sql
   DROP SCHEMA IF EXISTS whatsmeow CASCADE;
   DROP SCHEMA public CASCADE;
   CREATE SCHEMA public;
   ```

   The user of `DATABASE_URL` must **own the database**: the migrations create the extensions `pg_trgm` and
   `btree_gin`, and the schema `whatsmeow` belongs to the connector, which creates and migrates it at start (Prisma never
   touches it).

   During a full environment restore, invalidate stale sessions and tokens before serving traffic.
   Preserve or rebuild usage controls before reopening admission. Recreate the disposable redis-context
   instance to discard cached projections from the previous timeline.
6. Verify the private production R2 bucket and its lifecycle rule in [Media in R2](README.md#media-in-r2-outside-the-pg_dump-scope).
   A database reset leaves bucket contents untouched.
7. Add the new variables to `.env.prod` on the server (`infra/.env.prod.example` has all of them). Deploy **with the
   connector**: `yarn deploy --interactive`, and answer yes. The order is fixed: the API applies the migrations
   (`prisma migrate deploy`) and starts, then the connector.
8. Check `/api/health`, `make db-status` and `make app-status`. Sign up, create the devices and pair the numbers.

**To go back:** stop the three containers, restore the dump of step 2, and deploy the previous version with its
connector. Read "Restore and the WhatsApp sessions" first: the phones will need to be paired again anyway.

**Deployed too early?** The failed attempt leaves a row in `_prisma_migrations` without `finished_at`. Because of it,
no version starts, not even the previous one (`P3009`), and `yarn rollback` fails too. Either do the reset now, or
clear that row (`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NULL` names it) and go back:

```sql
DELETE FROM _prisma_migrations WHERE migration_name = '<the one above>' AND finished_at IS NULL;
```

On your computer, `yarn docker:reset` empties the local database.

---

## E) WhatsApp Official (Meta)

### Turn it on

1. In [Meta's console](https://developers.facebook.com/apps), use **one** app for the whole Kacto, with the WhatsApp
   product and in **Live** mode: in Dev mode, some webhooks never arrive.
2. Set `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`, `OFFICIAL_CREDENTIALS_KEY`, `API_PUBLIC_URL` and
   `WHATSAPP_OFFICIAL_ENABLED=true` in `.env.prod`. Keep the key in your vault, away from the backups. Deploy.
3. In Cloudflare, add a rule that skips the WAF, the bot checks and the rate limits for
   `/api/webhooks/whatsapp-official`. Nobody answers a challenge there, and the API checks the signature. If strangers
   ever fill that route (Meta gets `503` and its messages arrive late), block their addresses in Cloudflare.
4. In the console, under **WhatsApp > Configuration**, paste the URL and the verify token, and subscribe to the fields.
   The dashboard shows all of them when you add an official device.
   When a version of Kacto adds one, subscribe to it by hand **after** that version is up: an older one drops what it
   does not know. `user_preferences` says who stopped marketing messages; without it nobody is ever marked.
5. Create the Facebook Login for Business configuration of `DEPLOY.md` › "Meta app configuration" and set
   `META_WHATSAPP_SIGNUP_CONFIG_ID`. The number must already be registered in the Cloud API.
6. Add the device in the dashboard, with **Log in with Facebook**: it is the only way to connect one. It stays in "waiting for the first webhook" until somebody writes to the number.
   If that does not change, check steps 1, 3 and 4.

### Day to day

| What you see | What to do |
|---|---|
| "The token does not work any more" | Log in with Facebook again on the device page. It applies to every number of that account. What failed is not sent again. |
| "Meta blocked the sends" | See the account, the number and the payment method in the WhatsApp Manager. Then press "Verificar agora" on the device page: nothing checks it by the clock. |
| A message "not confirmed" | Meta did not answer, so nobody knows whether it left. Kacto never sends it again: a later status settles it. Check with the person before you write it again. |
| A failed message | Its bubble says why, with Meta's code when Kacto does not know the reason. |
| "(code N)" in a message | Meta has a new code. Add it to `packages/shared-types/src/meta-errors.ts`, with its reason. |
| "Already in use" for an account that is the customer's | Whoever registers a WABA first with a valid token owns it here, and a token does not prove who the real owner is. Confirm it with Meta's Business Manager. Then whoever has it deletes its devices in the dashboard, which frees the WABA (and deletes their chats), and the real owner registers it. Never move a row in the database. |
| A registration without an answer | The device may exist, and nobody saw its webhook secret. If it is in the list, delete it and register it again. |

**Rotate the app secret:** Meta signs with the new one at once, so put it in `.env.prod` and restart the API right
away. The webhooks that were refused meanwhile come back by themselves, for up to 7 days.

**Rotate `OFFICIAL_CREDENTIALS_KEY`:** every stored token becomes unreadable. Each account needs its token again, on the
device page.

**Change the Graph API version** (`META_GRAPH_API_VERSION`): a version works for about two years. Read Meta's changelog,
try the new one with a test number (send, receive, media, templates), and only then change it.

---

## E2) Instagram (Meta)

It uses the same Meta app, secret and verify token as the official WhatsApp, and its own webhook URL.

### Turn it on

1. In the same app, add the use cases and create the Facebook Login for Business configuration of `DEPLOY.md` ›
   "Meta app configuration", and set `META_INSTAGRAM_SIGNUP_CONFIG_ID`.
2. Set `INSTAGRAM_ENABLED=true` in `.env.prod` (the four Meta values of section E are required too). Deploy.
3. In Cloudflare, the same rule as the official webhook, for `/api/webhooks/instagram`.
4. Under **Configure webhooks**, paste `https://<api>/api/webhooks/instagram` and the verify token, and subscribe to
   `messages`, `message_edit`, `message_reactions`, `comments`, `live_comments` and `mentions`. The dashboard shows them
   when you add an Instagram device. The URL of the official WhatsApp does not read Instagram: its events would only be
   ignored.
5. **Publish the app.** Meta sends no webhook to an app that is not live. Until App Review, it only sends the ones of
   people with a role on the app (admin, developer, tester, Instagram Tester), and a reply to anybody else is refused
   (`app_review_required`). Customers who are strangers to the app need **Advanced Access** to the three permissions,
   which needs **Business Verification** and App Review (a video of the flow, a privacy policy and a data deletion URL).
6. Add the device in the dashboard, with **Log in with Facebook**: it is the only way to connect one, and the account
   must be linked to a Facebook Page that the person administers and ticks in Meta's window. It stays in "waiting for the first
   webhook" until somebody writes to the account. On the account, **Allow access to messages** must be on (Instagram app >
   Settings > Messages > Connected tools).
7. An image sent from the dashboard is an upload (`POST /media`, under `uploads/` in the bucket), and Meta fetches it by
   a signed link. The lifecycle rule of `infra/README.md` › "Media in R2" covers it. Without the bucket, only images by
   URL can be sent (API and MCP).
8. Optional: to let people answer for 7 days instead of 24 h, ask for the **Human Agent** feature in App Review. Once
   granted, set `INSTAGRAM_HUMAN_AGENT_ENABLED=true` and deploy. Only what a person writes in the dashboard uses it.

### Day to day

| What you see | What to do |
|---|---|
| "The Instagram token does not work any more" | Click **Reconectar** on the device page and log in with the same Facebook account. Meta ends a token's access to data about 90 days after the login and only a new login extends it, so the device warns 14 days before and is marked disconnected on the date. |
| "The login does not reach the Facebook Page" | The account has no Page, or the Page was not ticked in Meta's window. Link one (or tick it) and log in again: without the Page, Meta never calls about the account. |
| "Instagram blocked the messages of this account" | Usually "Allow access to messages" was turned off on the account. Turn it on; the next send that works brings the device back. |
| Comments and DMs from the team arrive, the customers' do not | The app is not live, or it has no Advanced Access yet (step 5). |
| DMs never arrive, even from the team, and comments do | Meta's known limitation: an account linked to a Facebook Page may need that Page in the login, with `pages_show_list`. |
| The log says "an item of an Instagram webhook cannot be read" | Meta sent a shape that Kacto does not know: the line names the field. Meta got its 200 and will not send it again: fix the reader. |
| A comment answer "not confirmed" | Meta did not answer. Kacto never posts it again: look at the post before you answer again. |
| Where are the comments and mentions? | In the inbox, in the chat of who wrote them (there is no comments page): it is found by @username. Somebody who never wrote in a direct message has a chat with only the @username, which cannot be sent to; it joins their direct-message chat as soon as Kacto learns the username there (their first message, or our private answer). |
| A comment or a share shows "Meta no longer shows this picture" | Normal for a story that expired, or a post Meta does not show to the account. The text and the link to the post stay. |
| A comment or a mention that is nowhere | Meta did not say who wrote it (no `from.username`), or refused the details of a mention. Without an author there is no chat to show it in and nothing to answer, so it is not kept: every interaction of the API and MCP (`instagram_interactions`) is a message of a chat. If Meta tells it again with the author, it is kept then. |

**Roll back** below the version that added Instagram only with no Instagram device left: the older code cannot read
a device or a chat of that type. Delete them in the dashboard first, or roll forward instead.

---

## F) Background jobs and webhook deliveries

Recurring jobs run on pg-boss (Postgres schema `pgboss`). A crashed job may run again after its lease.
Use the persisted effect identity and reconcile ambiguous results before permitting more sends.
Preserve the primary Redis because it stores usage controls. Only the separate context cache is disposable.

**A customer's webhook** has at most three reservations per cycle, including the initial one. `WEBHOOK_MAX_ATTEMPTS`
can reduce that limit. HTTP and pull share the agent's budget. An expired final lease closes as `outcome_unknown`.
Check the receiver's record of the event ID before replaying. The 7-day retention runs from creation. Active leases
are protected during cleanup. Attempt metadata lasts 30 days. Account and device sweeps run every minute and
the job log distinguishes `rescheduled` from `completed`. For rollout and diagnostics see
[Event operations](../docs/eventos-p0.md). The device page lists the failed ones and sends one again
on request (`GET /devices/:id/webhook-deliveries`, `POST …/:deliveryId/resend`).

**A job that fails** logs it (`job` in the log) and settles its own rows (a file FAILED, a profile left as it was); the
next event asks for it again, and a daily task runs the next day. `make logs` shows both.

**Slow?** Production compose sets `max_connections=200`. Confirm with `SHOW max_connections` before scaling.
Budget each process for Prisma (`DATABASE_POOL_MAX=20`), work admission (`WORK_CAPACITY_POOL_MAX=8`),
pg-boss (4) and one dedicated connection per active LISTEN client. Count HTTP and worker replicas separately.
Include connector pools and leave at least 20 slots for administration, migrations and recovery.
Use `SELECT application_name,state,count(*) FROM pg_stat_activity GROUP BY 1,2` under load before adding replicas.
Only one instance should run migrations. Check pg_index.indisvalid after interrupted concurrent index builds.

**Load test**, only on your computer: `scripts/load-official-webhooks.mjs` explains how to run it.

---

### CRM processing cutover

Coordinate the API, jobs and connector in one maintenance window. Legacy readers can show
retired records. Verify an isolated backup restore before the change. Pause new submissions and
wait for both queries to return zero before stopping old consumers. Never replay a partially applied
legacy operation as an atomic batch.

```sql
SELECT count(*) FROM bulk_operation WHERE finished_at IS NULL;
SELECT count(*) FROM contact_import WHERE status = 'PROCESSING';
SELECT account_id, template_id, count(*) FROM custom_field
WHERE deleted_at IS NULL GROUP BY account_id, template_id, lower(label) HAVING count(*) > 1;
```

Resolve each group returned by the last query before building the active field index. Keep answers
on their original field IDs. Check concurrent index validity and the migration ledger after deployment.
Use the coordinated release procedure. A rollback that brings back a reader from before CRM
retention is incompatible. Roll forward with the same selection, cancellation and commit protocol.

**Bulk processing** uses PostgreSQL as the durable record. The default signal transport is pg-boss.
Only configure `BULK_REDIS_URL` against a dedicated Redis with a no-eviction policy. Configure
the same endpoint on HTTP and worker processes before switching. BullMQ handles CRM operation
signals, while recurring work and CSV imports still use pg-boss. An outage must leave the original
operation in place. Inspect `bulk_operation`, `bulk_attempt`, and `contact_import` before any retry.
A terminal rejection requires a new preview. Check the committed result before resubmitting after a timeout.

1. Read `bulk_executor` row 1. Record the driver, generation, pressure, slots and approved maximum.
   A global switch affects all accounts **without** an explicit row in `crm_bulk_route`.
   Exercise both directions on an isolated copy first. Keep the default on pg-boss until load criteria pass.
2. Set `pressure` on row 1 to true and let reservations finish. Take a row lock with a short timeout
   before changing the driver. Abort on timeout. The database advances the generation and waits for active
   key-share locks. Keep the previous adapter available for rollback.
3. Set the desired driver to `bullmq` or `pg-boss`. Release pressure and check the new generation.
   Recovery samples every five seconds. After a stop, allow at least a healthy minute for the first slot.
   Check pending IDs, queue age and send/receive latency. Revert with the same sequence. Never reset the cursor.
4. Limit work to one active transaction per account. The default global ceiling is two. The controller caps
   it at four and checks the pool budget. `crm_channel_pressure` contains transient aggregates per process.
   A replica stops contributing after 15 seconds. Monitor missing samples, channel errors and the age of
   ready messages independently. Stop expansion if p95 grows by over 10% in either direction, reaches
   two seconds, or if any message is lost or delivered twice.

For an account pilot, provision both adapters. Use a private worker pool separate from HTTP.
Set `BULK_TURN_INTERVAL_MS` identically across workers. The default interval is 120 ms between
BullMQ starts across the queue. The database controls simultaneous turns across adapters.
Optionally set `BULK_PREPARATION_INTERVAL_MS=30` on all workers to trial faster first signals
for large tag submissions. Omit it to use one interval. Subsequent turns and recovery signals
retain the regular interval. An accelerated signal can only prepare the first page of a
qualifying head. The worker checks this under lock and defers all other work to a normal signal. Monitor both channels before widening this pilot.
The pg-boss fallback starts a single bulk consumer per worker process. With two worker replicas
this avoids eight concurrent contenders for two slots. Scale the number of replicas within the
connection budget. This setting does not apply to messages, CSV or other pg-boss queues.
A queued account has one pending Redis wake per generation. Each HTTP process reserves at most
two submissions, proportional to its pool, and keeps up to 200 waiters. A 429 at this gate has
no protocol. Retry using the original idempotency key. Keep the submission timeout above the
measured admission latency.

1. Start a short transaction with a five-second lock timeout. Use a bound account ID. Insert
   `crm_bulk_route(account_id,driver,paused)` with the current driver and `paused=true` for the first
   switch. For an existing row use `UPDATE` by account ID. Serialize operator changes. Commit.
   The trigger waits for the account's current turn. A timeout means the pause did not take effect.
2. Check unfinished protocols and recent attempts. The override covers bulk operations only.
   CSV and maintenance use the common budget. Global pressure stops new reservations across all routes.
3. Update the same row to the target driver and `paused=false` in one statement. Verify a new
   negative generation. Allow recovery to signal pending heads. Old jobs cannot claim a turn or
   record its failure. For rollback repeat these steps with pg-boss. Keep the row, including after
   rollback. Deleting it would allow a stale global wake. Always inspect paused overrides separately.
4. Check `crm_channel_pressure` on every replica. An unavailable transport must leave the other
   adapter draining. Recovery alternates adapters and advances past failed wake-ups.

**Deletion** permits recovery by an authorized account administrator for 720 hours. Physical CRM cleanup
starts disabled. Check all three independent grants before every trial. Global
`crm_purge_control.enabled` covers every account. A row in `crm_purge_pilot` enables cleanup
across the account, including independent maintenance. Prefer `crm_purge_family(account_id,entity)`
for a single verified category in the trash worker inventory. It does not activate independent template,
receipt or inbox cleanup. Start with a leaf category. Parents wait for retained children. To stop,
turn off the global flag and remove both pilot grants for the target. Verify the last reservation
has settled. Require retention, object cleanup, backup and per-entity restore tests before adding grants.
The deadline remains in effect when cleanup is paused. Never reset a deletion timestamp to force a restore.
Reauthenticate a recovered QR device. A restored account webhook has a new ID and no destination or secret.
Save the URL, install the new signing secret at the receiver and resume explicitly.

A recovered scheduled message requires a new delivery time. Retiring a chat pauses pending work.
An existing lease may settle, but an expired interrupted lease cannot trigger a new send.
Only failed dashboard text without a provider ID, raw payload, media or prior attempt is recoverable.
Member recovery shows the removal snapshot. Reinstatement requires a fresh invitation and current permissions.

**Reporting time zones** use the admin-only sales month configuration. Supply `zone` and
`effectiveMonth` (YYYY-MM) to schedule the next complete month after enrollment. The old zone
determines the transition instant. Read the returned periods and pending zone before retrying.
Reconcile closed periods separately from adjustments.

**Disposable load lab** requires Docker with at least 11 logical CPUs. Run
`bash apps/api/load/isolated.sh control bullmq control pg-boss control` from a clean checkout.
The script uses only the committed revision. Dependency installation uses normal build networking.
The runners have no external network or published ports. PostgreSQL 15 uses CPUs 6–9, two Redis
instances use CPU 10, and Node processes use CPUs 0–5. This separates resources within the VM.
Other host activity can still invalidate a comparison. Each run gets an empty migrated database
and a fresh signal broker. Only the generated logs survive. Run `recovery crash skew` separately
for transport loss, a stopped replica and 80/10/10 traffic across three of the hundred accounts.
Use `skew-control skew skew-control` to bracket that distribution. The `cache` profile exercises
read-cache invalidation, concurrent fills and a lost connection using the disposable Redis.
In batch runs, `allStartedByMs` is the first poll with progress on every account. It includes
submission and 300 ms polling intervals from the start of traffic.

Use 100 batches of 1,000 tag additions with 30 synthetic inbound messages per second, one stored
reply per arrival and ten percent duplicate inputs. Set `P3_RATE` from 1 to 30 to probe lower arrival rates without changing the batch volume.
Compare only runs at the same rate. The two worker processes report pool pressure.
The generator preserves planned ticks, bounds outstanding exchanges at 60 and drains queued arrivals.
Compare both concurrent p95s with adjacent controls. Check generated counts, scheduled latencies,
arrival lag, individual windows, errors, per-account totals and both active peers. A passing assertion
verifies integrity only. These short trials do not certify a sustained rate or provider delivery.
Repeat on a quiet dedicated host before any customer rollout.

**Manual load check** runs from `apps/api` with a migrated disposable PostgreSQL database on loopback
named `kacto_test` followed by digits. Set `API_TEST_DATABASE_URL` and `DATABASE_URL` to that URL,
and `P3_TEST_REDIS` to a dedicated loopback Redis with no other users. Use a fresh clone of the same empty
database for every run. Select `P3_DRIVER=control`, then `bullmq`, then `pg-boss`. For example,

```sh
P3_DRIVER=bullmq P3_ACCOUNTS=100 P3_SIZE=1000 P3_SLOTS=2 P3_SECONDS=20 \
  node_modules/.bin/vitest run --config vitest.load.config.ts
```

Inspect `MIXED_RESULT` for active-window latency, arrival lag, errors and exact link, event and chat counts.
Set `P3_KILL=1` only on a separate failure run to kill the child worker after its first turn.
For a separate transport drill, use `P3_DRIVER=recovery` with the same command on another empty clone.
It interrupts only its local proxy, verifies recovery with pg-boss, then returns to BullMQ with a new generation.
The run uses synthetic WhatsApp Official persistence with two local processes and no external provider.
Keep the results separate from end-to-end channel measurements.

## G) Read the content of a message

The messages are stored in clear (the rebuild starts on empty databases, so there is nothing to convert: the
connector's `convert-content` only matters for a dump of a version older than the rebuild).

`content` and `raw` are JSON in text columns:

```sql
SELECT occurred_at, type, content::jsonb ->> 'text' AS text FROM message WHERE content LIKE '{%' ORDER BY occurred_at DESC LIMIT 50;
```

A row with the character `\u0000` makes this cast fail. Add `AND content NOT LIKE '%\u0000%'`, and read that row as text.
A `raw` that starts with `pb:` has the exact bytes of a message that JSON could not represent. Its `content` is still JSON.

---

## Still pending (outside this runbook — see the backlog in `.claude/skills/devops/reference.md`)

- External uptime monitor — **GATE** before real traffic.
- Edge access control on internal surfaces · rotate secrets.
- PITR (tier 2, pgBackRest) — enable when the data justifies it · media backup and lifecycle in R2.

### Event monitor

After migrating the database and replacing the workers, follow the [event monitor procedure](../docs/eventos-p0.md#alertas-de-operação). The systemd timer runs independently of pg-boss. Check the service journal and verify delivery to the configured HTTPS receiver. Use [event-baseline.sql](event-baseline.sql) on a read replica to measure retained volume and latency before setting capacity targets.

## Process roles

Use one image and a shared migrated database. Apply all pending migrations with `prisma migrate deploy`. The routing and live event migrations share timestamp prefixes with other features, so use the complete directory names when checking migration history.
Run the concurrent index outside an enclosing transaction. Confirm the new index is valid in
`pg_index` before increasing load. Apply migrations before switching application versions.

* `PROCESS_ROLE=combined` serves requests and consumes jobs. Keep this default in local development.
* Start a private `PROCESS_ROLE=worker` replica first. Probe `/readyz` on its own API_PORT until HTTP 200.
  Only probes are served on this port. Readiness requires consumer registration and a live database.
  Check worker throughput separately. A stalled consumer after registration can still pass the probe.
* Change the public replica to `PROCESS_ROLE=http` only when a worker is ready. Check `/readyz` on every rollout.
  Use `/healthz` for liveness. Drain load balancers before SIGTERM, allow more than SHUTDOWN_TIMEOUT_MS
  before SIGKILL and supervise the process with restart on failure. Restore a combined replica before
  retiring the last worker. Daily maintenance checks the last completed São Paulo business day on
  startup and on the hour. The PostgreSQL advisory lock and maintenance_checkpoint cover replicas.
* Start redis-context on the private kacto network and set CONTEXT_REDIS_HOST and CONTEXT_REDIS_PORT
  in all roles. It uses the same Redis credential and a separate memory budget. Without a host the
  development fallback uses the primary server. Inspect evicted_keys and context.active,
  context.wait_ms and context.requests with an OpenTelemetry metrics provider.
  Capacity is six builds per process, two per account, including writes checking their preconditions.
  Limits are per assembly and per replica. Size the pool for additional concurrent block reads.

## Triage by account

Run `psql -X -v account_id="$ACCOUNT" -v event_id="$EVENT" -f infra/operation-health.sql` against a replica
with read access. Omit event_id for just the counts. Follow correlation_id as traceId in the job logs,
then the event, decision revision, work and action IDs. Old records may have no correlation. A direct
action outside work has no work link. Look it up by the action ID returned by MCP.
The latency measures row creation, not the exact commit instant. Check intentional gathering time separately.

| State | Owner and action |
|---|---|
| Overdue waiting, leased, queued or expired delivery | On-call checks the worker, pool and queue delay, then verifies lease recovery and current ownership. |
| Quarantined, unreadable or exhausted | Integration owner checks schema and provider. Verify receipt identity before controlled replay. |
| Held, conflict, changed assignment or no owner | Account administrator checks the effective routing mode and simulates scope in Agents. Review manually and make a new decision from current facts. |
| No answer, failed or discarded | Operator checks work attempts and the receiver before resuming or reassigning. |
| Executing too long or unconfirmed | Operator compares the provider receipt and action ID in History. Resolve the interrupted action only with evidence. Never automatically issue a fresh intent. |
| Interrupted import or manual sync | On-call checks the import cursor and per-line receipts. A sync has a five-minute renewable lease. Verify cancellation or expiry before manual restart. |

### Manual webhook reconciliation

Use the authorized account and delivery identifiers from the operations view.
Run the read-only query from the repository root in the intended database
with `psql -v account_id="$ACCOUNT_ID" -v delivery_id="$DELIVERY_ID" -f scripts/reconcile-webhook.sql`.
It returns up to 20 cycles and omits payloads, destinations and credentials.
An empty result can mean a different tenant, a removed delivery or expiration.
Stop and check scope and retention before taking action.

1. Match the event ID against the receiver's receipt. If the outcome is uncertain,
   obtain confirmation from the receiver before allowing a repeat. If already
   accepted, do not request another send.
2. Confirm the channel and account are active. Use the dashboard's single
   delivery action for a confirmed failure. Use account-wide replay only
   after reconciling every affected event. Never edit the queue rows by hand.
3. Rerun the query. Expect the same delivery, one new cycle and a recorded actor.
   A cycle can be pending before it has a reservation. Confirm a single effect
   at the receiver. On divergence, suspend manual retries and investigate the
   worker and receiver together. The original seven-day window still applies.

The [job inventory](../scripts/job-inventory.json) lists the statically
registered worker, producers, concurrency and UTC schedule for each queue.
Run `node scripts/job-inventory.mjs --update` only after reviewing a change.
