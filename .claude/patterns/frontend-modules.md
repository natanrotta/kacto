# Frontend Structure — Where Every File Goes (Authority)

Use the source maps in `apps/web/src/modules/README.md` and `apps/web/src/design-system/README.md`. The import graph is checked by `apps/web/scripts/architecture.mjs`, ESLint and Vitest. Follow `AGENTS.md` for design review and verification. Update this file with boundary changes.

## 1. Top level

Paths below start at `apps/web/src`.

| Owner | Responsibility |
| --- | --- |
| `app/` | Router, providers, shell in `layout/`, theme composition and guards |
| `core/` | HTTP, DI, session scope, errors, access, query keys and policies |
| `design-system/` | Generic components, Chakra snippets in `primitives/`, icons in `foundations/icons/`, motion and controls by category |
| `entities/` | Reusable product views, including chat bubbles, channels, assignees, pipeline and events |
| `modules/<feature>/` | Feature rules, contracts, data access, screens and their controllers |
| `shared/` | Generic hooks, contexts, i18n, constants, utilities and libraries |
| `test/` | Setup, render helpers, factories and cross-module contracts |

Find the closest example in the Styleguide before adding a component. Use the existing owner and add a compatible variant if needed. Keep screen-specific composition close to the screen. Expose data and callbacks to shared controls. Keep the shell in `app/layout` and give `LanguageSelector` a callback for language changes.

## 2. The module

### 2.1 The flow

```
pages / components → hooks (controller)
                   → application/queries or application/mutations
                   → core/di/repositories → infrastructure → core/http
```

- Domain rules and repository interfaces stay independent of React, Chakra, storage, transport and application code. Alias wire DTOs from `@kacto/shared-types`.
- A view never imports the HTTP client, DI, a query client or infrastructure. The controller handles user interactions, form state, optional resource activation and focus.
- Server data belongs to application hooks. Keep cache reconciliation and realtime updates under `application/cache` and `application/realtime`. Session ownership stays in `auth/context`. UI-only providers belong to the module's `context/`.

Follow Contacts for paginated queries. Use a stable filter key, pass the cancellation signal to
the HTTP repository and ask for the total on the first page only. Keep successful pages on a later
error. `LoadMoreFooter` suspends automatic loading until retry. `DataTable` windows flat lists
above 100 rows when `virtualize` is enabled. Use stable resource IDs for selection.

ProtectedRoute supplies the effective seat. Gate requests and actions separately. For example,
`useTagOptions` allows selection on a contact while `useFeature("TAGS")` controls management.
The API checks each operation independently. Use `@kacto/theme/motion` for curves and durations
and honor reduced motion. Cover loading, empty, failure, retry and keyboard interaction in the
component spec. Keep all feature names in the three settings locales.

### 2.2 The skeleton

Create only the folders used, directly under the feature. See Contacts and Bulk Operations for large and small examples.

```
modules/<feature>/
  index.ts                  explicit public exports
  routes.tsx                lazy entries with lazyWithRetry when needed
  pages/ components/        route composition and views
  hooks/ context/ store/    interaction and local state
  application/              queries/ mutations/ cache/ realtime/
  domain/                   entities, schemas, rules and repository interfaces
  infrastructure/           transport adapters
  utils/ constants/         pure helpers and local values
```

Colocate the spec with its implementation. Playwright lives in `apps/web/e2e/`. Follow the current module's file names. Do not recreate legacy compatibility folders.

### 2.3 Names

A module takes the name of the API module when it is the same area: `auth`, `account`, `devices`,
`conversations`, `messaging`, `instagram`, `contacts` (its contacts and their tags), `email-marketing` (the MillionSend connection, the e-mail templates and the campaigns), `pipeline` (the groups of origins, their stages and the deals), `custom-fields` (the templates of custom fields and the answers of a contact or a deal; its one page is the editor of a template, `/settings/custom-fields/:templateId`, opened from the list Configurações draws), `ai-actions` (the AI agents and their policies, what they did and what waits for the user), `marketplace` (the ready-made models and applying one), `activity` (the text of every event of the account's log and its timeline). `official`, `templates`, `settings` and `development` exist only in the web. The URL does not follow the module
name (`/templates` is `templates`, `/email-marketing` is `email-marketing`, `/pipeline` is `pipeline`, `/inbox` is `conversations`, `/api` and `/oauth/consent` are `account`: the tokens and the OAuth authorizations are the two ways a system connects, `/ai-actions` is `ai-actions`, `/marketplace` is `marketplace`, `/settings` is `settings`); `ROUTE_PATHS` is the
authority.

### 2.4 `modules/development` (never ships)

It holds what exists only in local development: the styleguide page (`/dev/styleguide`) and the dev
quick login of the sign-in page. Three rules keep it out of production:

- `app/router/developmentRoutes.tsx` gates lazy imports with `import.meta.env.DEV` for the guide and `import.meta.env.MODE === "development"` plus the quick-login switch for the login panel.
- It has its own composition point, `modules/development/di.ts`, and its own query keys: nothing of
  it goes into `core/di` or `core/query/queryKeys.ts`, because those ship.
- The Vite plugin `kacto:dev-only-modules-excluded` fails a production build that bundles any of its
  files. CI runs that build on every PR.

## 3. How modules meet

- Import another module through its public root (`index.ts`) or `routes.tsx` for lazy UI. Use local paths internally. Keep public exports explicit. Compose guards and layouts in `app/router/AppRouter.tsx`.
- The composition root in `core/di/repositories.ts` wires adapters. Feature queries and mutations use the registry.
- Keep `shared/`, `entities/` and `design-system/` independent of `app/` and `modules/`. The design system also stays independent of entities. UI uses the icon barrel and the primitives of the design system.
- **No cycle between modules.** When A must show something of B and B already depends on A,
  pass it as a prop or compose both in `app/`: the device's Sandbox tab is `messaging`'s
  `DeviceSandbox`, which `AppRouter` hands to `DeviceDetailPage` as `renderSandbox`. A hook may read
  another module's repository from `core/di` when it is the only owner of that query key (`templates`
  reads `repositories.official`; the Sandbox sends a template through `repositories.official`).
- **The modules of the devices go one way**: `official` ← `devices` ← `instagram` ← `templates` ← `messaging` ←
  `conversations` (each one may use any of the ones before it), and `account` → `ai-actions` (a token chooses its agents with `useAgentsList`).
- **`conversations` → `ai-actions`** and **`pipeline` → `ai-actions`**: a chat and a deal are handed to
  one of the account's agents, read with `useAgentsList` (the chat's header; the board's filter and the
  deal modal). `ai-actions` imports only `devices`.
- **`contacts` and `pipeline` → `activity` → `ai-actions`**: each reads its own history and hands the
  query to `ActivityTimeline`, which writes the text of every event (`activityText`, namespace
  `activity`) and opens the agent's action a line came from (`useAiAction`, `AiActionModal`). A new
  type of event gets its text there, in the three languages; its spec fails without one.
- **An action has a link**: `/ai-actions?action=<id>` opens its modal over the tab of the URL
  (`AiActionsPage` puts the id there when a line opens it and takes it out when the modal closes; an
  id that cannot be read is said in a toast and leaves the URL). A screen that already draws
  `AiActionModal` over itself (a history) keeps doing so; one that cannot links there.
- **`settings` → `ai-actions` → `devices`**: the Aprovações tab of Configurações (`ApprovalsPanel`) is
  drawn by `settings` over the notices' hooks of the `ai-actions` barrel (`useAiNoticeSettings` and
  its mutations, `useAiNotifierPairing`, `useAiNoticePreview`): the data is of `/ai/notifications`, so
  its entity, repository and hooks live in `ai-actions`. The notifier is no device, but it is paired
  like one: `ai-actions` gives its own connect and QR routes to the devices' `useQrPairingSession`
  (a `QrPairingSource`), and `settings` draws the devices' `QrPairingStep`. Neither `devices` nor
  `ai-actions` imports `settings`, and `devices` never imports `ai-actions`.
- **`settings` → `webhooks` → `pipeline`**: the Webhooks tab of Configurações draws the panel of
  `webhooks` (the account's URLs, `/account-webhooks`), whose form lists the origins with
  `usePipelineGroups`. The names of the events are the namespace `webhooks` (`events.<type>`): the
  catalogue of `/api/reference?surface=events` (`account`) and what an agent hears (`ai-actions`) read
  them too, both forms through `EventTypesField` (`entities/events`). A new type gets its name there.
- **`contacts`, `pipeline` and `settings` → `custom-fields`**: the contact and deal forms show the
  fields of their linked templates, and Settings holds the template editor; `custom-fields` imports
  none of them.
- **`email-marketing` → `contacts`**: the campaign wizard picks its audience with the contacts
  list's own hooks (`useContactsList`, `useTags` from the `contacts` barrel); `contacts` never
  imports `email-marketing`.
- **`pipeline` → `contacts`**: a group and a stage show their color with the contacts' `TagDot` and
  pick it with `TagColorPicker` (the same eight colors as a tag); `contacts` never imports `pipeline`.
- **`marketplace` → `contacts`, `pipeline`, `custom-fields` and `email-marketing`**: a model is drawn
  with the parts of the module that owns the thing (`TagChip`, `TagDot`, `FIELD_TYPE_ICONS`,
  `EmailPreview`) and leads to its screens through that module's own paths (`pipelinePath`,
  `templatePath`, `emailTemplatePath`, `newCampaignPath`). None of them imports `marketplace`.
- **An e-mail template and a new campaign have a link**: `/email-marketing?tab=templates&template=<id>`
  opens the editor and `/email-marketing?newCampaign=<templateId>` opens the wizard with that template;
  closing either takes it out of the URL.

### 3.1 Named exceptions

Development-only imports follow §2.4. Product code must never import a gallery example. The public lazy entry point of another module is allowed by the architecture check.

### 3.2 The three types of device

A device is `WHATSAPP` (unofficial), `WHATSAPP_OFFICIAL` (Meta's Cloud API) or `INSTAGRAM` (an
Instagram professional account, through Meta's Graph API):

- **What each type can do is in one map**, `DEVICE_CAPABILITIES`
  (`devices/utils/deviceCapabilities.ts`), with `devicePhase()` and `canSendNow()`. Ask
  it instead of comparing `type`. Only two things compare it: code that needs the fields of one
  type, which narrows the union once at its root (`DeviceDetailPage`, `ChatConversation`, the create
  flow's form, `deviceDisplay`, `deviceAlerts`); a repository that picks
  the route (`HttpDeviceRepository`, `HttpConversationRepository`). A behaviour
  that is not a field of the type (can it send, does it upload, which webhooks) goes in the map.
- **`devices`** owns every type: registration, credentials, webhooks and deletion. The setup
  checklist and the credentials panel are shared (`SetupChecklist`, `DeviceCredentialsPanel`): a
  token is only ever renewed by a new login with Facebook, with the login of the device's channel.
- **`official`** is a leaf. It owns the template send of the inbox (`POST /official/devices/:id/messages`),
  the upload of files to Meta, what a send's outcome means (`withOneRetry`, `hadNoAnswer`, `provesNotSent`,
  `isMessageGone`) and the texts of Meta's errors (`messageErrorText`, `accountErrorText`; namespace
  `official`). The status of a send is followed by `messaging` (`useSentMessages`).
- **`instagram`** owns the Instagram calls (`HttpInstagramRepository`: the state of comments and
  mentions, the pictures of posts; its sends go through the dashboard's single send) and the reply and hide mutations (`useReplyInteraction`,
  `useHideInteraction`; namespace `instagram`). There is no comments page: a comment, a mention or a
  share is a message, and the inbox's conversation (`conversations`: `MessageRow`, `InteractionActions`,
  `ConversationComposer`) draws it as a card and answers it from the composer, in public or in the Direct.
- **`templates`** owns the page, the import and `TemplatePicker`, which the inbox and the Sandbox tab use.
- **`entities/channels/DeviceTypeIcon`** is the only icon of a type. It always has a name, and its
  seal means "official API", never Meta's verification of the business.

## 4. Requests, loading and effects

| Need | Where | Rule |
|---|---|---|
| Query, mutation, cache | `application/queries`, `application/mutations` and `application/cache` | `F-H29`: never inline in a page, component or context |
| Live updates | `useLiveEvents` (`shared/hooks`) in the owning controller or application hook | one stream per session (`LiveEventsProvider`); never a second `EventSource`, never `refetchInterval` for what the stream already says (the only poll is the provider's fallback while the stream is down, through `onResync`); `usePageReturn` (`shared/hooks`) to catch up when the user comes back to the page |
| Query keys | `core/query/queryKeys.ts` | no literal key arrays (`F-H2`, `F-H21`); `development` is the one exception (§ 2.4) |
| Loading | `design-system/feedback` | no page-level `<Spinner>` (`F-H8`); a `size="xs"`/`"sm"` spinner may mark one busy item |
| Entrance animation | `app/router` and `design-system` (`PageTransition`, `PageHeader`, `SectionCard`, `EmptyState`) | a module gets it by using these; anything else goes through `design-system/motion` (the only place that imports GSAP) |
| Ambient animation | `keyframes` in `app/theme/index.ts` | a loop means a live or pending state (`livePulse`, `statusBlink`) |
| Web storage | `STORAGE_KEYS` in `shared/constants/storageKeys.ts` | no literal key in a module; a preference that survives sign-out is listed in `DEVICE_PREFERENCE_KEYS` |
| Asset shared by the app | `apps/web/assets/`, through the `@assets` alias | Vite fingerprints it. `apps/web/public/` is only for a URL that must not change (see `frontend.md` § Styling System) |

## 5. A `.tsx` file

- One exported component per file, named like the file. A private subcomponent only when it is
  small and used only there (`Step` in `OfficialSetupChecklist.tsx`). The exceptions are the
  snippets in `design-system/primitives`, the brand icons, and the dev-only `DevQuickLoginPanel.tsx` (it also
  exports `DevBadge`).
- Usual order: imports → `<Name>Props` → component → pure helpers. **Named exports only**; a lazy page
  maps its name (`import(...).then((m) => ({ default: m.DevicesListPage }))`).
- No request and no business rule in the component body: they go to a hook.
- Styles come from tokens: semantic colors, `textStyle`, recipe `variant`/`size`. No hex.
- Every reusable piece is one `design-system` or `entities` component with variants, shown in the styleguide
  page; a module never copies it (`F-H33`).
- When a file grows past about 300 lines, split it by responsibility (a hook for state and effects,
  a component per visual block) when touching that behavior. Explain any file above 500 lines.

## 6. Comments

The code speaks for itself. A new comment explains what the code cannot show (a business rule, a
workaround for a library or browser, a security constraint), in English and as short as possible.
No roadmap, step or PR history.
