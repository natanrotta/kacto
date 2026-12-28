# Module-first Web development

Start with a feature under `src/modules/<feature>`. Create only directories the feature uses. Keep JSX and its callbacks in the view. Put decisions, validation and transformations in pure TypeScript next to their domain tests.

| Location | Responsibility |
| --- | --- |
| `index.ts` | Explicit public values and types consumed by other features. No side effects or wildcard exports. |
| `routes.tsx` | Lazy page entry points via `lazyWithRetry`. The app composes shared guards, old URLs and layouts. |
| `pages`, `components` | Route composition and visual units named in PascalCase. Group related files by feature such as `components/filters`. |
| `hooks`, `context`, `store` | Controllers, keyboard, focus, draft state and subscriptions. Use a store only when several consumers need it. |
| `application/queries`, `mutations`, `cache`, `realtime` | Server state, invalidation, reconciliation and event handling. Reuse the key and options for deliberate prefetch. |
| `domain` | Entities, rules, schemas and repository interfaces. Keep React, Chakra, axios and storage outside. |
| `infrastructure` | Adapters for the transport protocol and DTOs. Register implementations at the composition root in `core/di`. |
| `utils`, `constants` | Module-local pure helpers and values. Promote only genuinely shared semantics. |

### Examples

The small [bulk operations module](bulk-operations/index.ts) exposes one component. Its [hook](bulk-operations/application/queries/useBulkProgress.ts) observes completion and the [repository](bulk-operations/infrastructure/repository.ts) handles HTTP.

The [Contacts module](contacts/index.ts) owns its [route](contacts/routes.tsx), [page](contacts/pages/ContactsPage.tsx), filters, table, import UI, typed repository contracts and HTTP adapters. Follow the sequence page → controller → query or mutation → repository → HTTP client. A module imports another module only through its root or lazy routes. The composition root can construct repositories. Generic controls belong in `design-system` and shared product views in `entities`. Both stay independent of product modules.

### Changes

1. Pick a name like `useContactQuery`, `useTagsInfiniteQuery` or `useCreateContactMutation`. Use explicit type imports and a local `*.types.ts` when more than one file needs the contract. Keep new callbacks narrow and test pure domain rules separately.
2. For remote data include the stable filter, account scope and response shape in the query policy. Pass the signal through the repository. Enable optional data on user intent and respect permission and visibility. Use one session subscription. Keep editor input out of shared state.
3. Use a cursor and `INFINITE_PAGE_SIZE` for infinite lists. Keep the original next token, direction and total policy. Stop on an absent or repeated cursor. Display a manual retry. Numbered lists keep the existing page size and reset on a new search.
4. Colocate `*.spec.ts` or `*.spec.tsx` with the behavior. Exercise empty, loading, failure, retry, keyboard, motion preference, translation, account switch and permission boundaries as applicable. Review a file at 300 lines and require a decomposition rationale above 500. Split by behavior and ownership.
5. Run `yarn architecture`, `yarn type-check`, `yarn lint` and the relevant Vitest and Playwright suites. The graph check follows relative paths, `@/` imports, re-exports, literal dynamic imports and cross-module cycles.

The old `presentation` folders map directly to their feature root. The old `application/query` directory is divided by responsibilities above. Do not add compatibility shims or copies under the old paths.

### Add a paginated control

Follow [ContactsPage](contacts/pages/ContactsPage.tsx) and its [controller](contacts/hooks/useContactsPageController.ts). Compose independent header, list, selection and dialog views. In the controller, normalize the search, wait for the control to open, check permissions and bind a feature query. Give single-record, finite and infinite results distinct keys. The [query scope](../core/query/sessionScope.ts) distinguishes account, user and grants.

For a string cursor, use [usePickerPages](../core/query/usePickerPages.ts) with a transport adapter that accepts the abort signal. For a structured cursor, use [campaign options](contacts/application/queries/useCampaignOptions.ts). Set the first parameter to null, pass `INFINITE_PAGE_SIZE`, and use [nextPage](../core/query/pagination.ts) to stop on empty responses or repeated cursors. Keep visible labels by resolving requested IDs separately. Change the key on search or sort. Preserve rows and focus on partial errors and provide an explicit retry. Test a 41-item dataset, closing before the response, changing scope and revisiting. Use [Knowledge](knowledge/components/KnowledgePanel.tsx) for a numbered contract.

### Add a reusable component

Choose a design-system category, type the props and expose events without wiring a feature. Put shared domain views in entities. For each visual export, add its name once in [the catalog](development/catalog) and specify when to use or avoid it, accessible behavior and an editable example. Include long translations and error, empty, busy and disabled states where applicable. Check keyboard focus on open and return, reduced motion, desktop and narrow viewports. Run `yarn test useCatalog StyleguidePage` and `yarn architecture` from apps/web.
