# Task 5 Report — Formal Client 360 workflow

## Result

Task 5 completed locally in the isolated `household-family-tree` worktree. The formal CRM client workflow now uses request-scoped `crmSession`, concrete repositories and split tRPC routers. The existing route/sidebar and four-tab Client 360 layout remain; overview and interaction workflows are active, while household and policy tabs are explicit next-wave empty states.

No remote Supabase, Notion, Drive, LINE, deployment or GitHub operation was performed.

## TDD evidence

### RED

Before the Task 5 implementation, the new service/view-model tests failed because the production modules did not exist:

- `server/services/clientService.test.ts`: missing `./clientService`
- `client/src/features/client360/client360ViewModel.test.ts`: missing `client360ViewModel`

The tests were then expanded to cover:

- repository `VERSION_CONFLICT` mapping to stable service code `CONFLICT`;
- owner-only writes;
- create without `clientId`;
- update forwarding `clientId` and `expectedUpdatedAt`;
- ROC `079/01/02` ↔ ISO `1990-01-02`;
- null/empty/date/money view-model normalization.

### GREEN

Focused Task 5 suite:

```text
Test Files  5 passed (5)
Tests       11 passed (11)
```

Full regression:

```text
Test Files  17 passed (17)
Tests       73 passed (73)
```

The existing npm warning about `node-linker` is environmental and does not change the exit status.

## Implementation

### Server

- Added `server/services/clientService.ts` with owner guards, request-session service methods and repository-error mapping.
- Added split formal routers:
  - `server/routers/clientsRouter.ts`
  - `server/routers/client360Router.ts`
  - `server/routers/interactionsRouter.ts`
- Formal routes use `readProcedure` for reads and `ownerWriteProcedure` for writes.
- Removed the former inline `legacyClients`, `legacyClient360` and `legacyInteractions` routes and their unused schemas from `server/routers.ts`.
- Added `createFormalRepositories(session)` composition and repository-contract exports.
- Added `Client360Update` shared type to keep the view-model/service boundary provider-neutral.

### Client

- Reworked `ClientsPage` and `ClientDetailPage` to use formal string/UUID client IDs and formal tRPC calls.
- Kept the four stable tabs: overview, household, policies and interactions.
- Implemented overview editing, financial/assets/address fields, occupation code/name/grade, company phone and ROC date presentation.
- Added interaction/visit list and secure write UI using the narrow interaction contract.
- Added loading, empty, permission/error and optimistic-conflict messaging; conflict/error leaves the edit form mounted.
- Added numeric-ID guards to legacy numeric-only pages so UUID clients cannot trigger old policy/claim/household/schedule APIs.
- Preserved the existing design tokens, semantic blue accent, shadcn/Radix controls, labels and responsive layout.

## Verification

- `npm.cmd test -- --run server/services/clientService.test.ts client/src/features/client360/client360ViewModel.test.ts client/src/components/Client360Form.test.tsx client/src/components/client360Date.test.ts client/src/data/occupationClassifications.test.ts` — PASS
- `npm.cmd test -- --run` — PASS (17 files / 73 tests)
- `npm.cmd run check` — PASS
- Changed-file Prettier check — PASS
- `git diff --check` — PASS
- `rg` for legacy router names/schemas in `server/routers.ts` — 0 hits

Browser visual verification was not performed by this worker; it remains a controller/reviewer responsibility.

## Fix round 1 — formal auth, fidelity and UX hardening

The independent Task 5 review found one Critical formal-auth gap and several Important data-flow and UX gaps. This fix round closes them locally without connecting to staging.

### RED / GREEN evidence

- **A — browser formal authentication:** RED tests began with the missing `crmAuth` module and header/session behavior. GREEN now covers no-token headers, exact request token forwarding, validated sign-in persistence, invalid refresh clearing and logout clearing (`client/src/lib/crmAuth.test.ts`, 4 tests). Browser code contains no `SUPABASE_AUTH_JWT` or static JWT fallback.
- **B — formal demo persistence:** RED proved separate formal repository constructions lost writes. GREEN now proves save, interaction and archive visibility across separate constructions and workspace isolation (`server/repositories/formalDemoStore.test.ts`, 2 tests).
- **C — field fidelity:** RED covered occupation code loss, unsupported `single`, banking-summary clearing and protected-address mask submission. GREEN preserves occupation code/name/grade, emits `unmarried`, preserves banking summary, rejects protected masks, omits an untouched empty address placeholder and renders derived totals read-only (`client360ViewModel.test.ts`, `Client360Form.test.tsx`).
- **D — pagination / interaction:** RED covered missing cursor propagation and incomplete interaction cross-field rules. GREEN preserves `{ items, nextCursor }`, passes only the opaque cursor to the next tRPC request, requires consent/details for visits and rejects visit details for non-visits (`clientListPagination.test.ts`, `client360.contract.test.ts`).
- **E — permission / legacy compatibility:** owner-only controls and inline mutation errors are present. RED additionally proved the reusable numeric-client compatibility module was absent; GREEN filters formal UUIDs out of all five legacy write selectors and renders a compatibility notice (`legacyNumericClients.test.ts`, 2 tests).
- **F — maintainability / information architecture:** RED form SSR evidence showed the planned section markers/order were absent. GREEN uses `ClientOverview`, `ClientAddressEditor`, `ClientFinancialSection` and `ClientAssetEditor`, ordered basic identity/contact → addresses → occupation/employment → finance → assets → notes.

### Fix-round files

New client modules:

- `client/src/lib/crmAuth.ts`
- `client/src/lib/crmAuth.test.ts`
- `client/src/components/CrmSessionGate.tsx`
- `client/src/components/ClientOverview.tsx`
- `client/src/components/ClientAddressEditor.tsx`
- `client/src/components/ClientFinancialSection.tsx`
- `client/src/components/ClientAssetEditor.tsx`
- `client/src/components/LegacyNumericClientNotice.tsx`
- `client/src/features/clients/clientListPagination.ts`
- `client/src/features/clients/clientListPagination.test.ts`
- `client/src/features/clients/legacyNumericClients.ts`
- `client/src/features/clients/legacyNumericClients.test.ts`

Modified client integration:

- `client/src/main.tsx`
- `client/src/components/DashboardLayout.tsx`
- `client/src/components/Client360Form.tsx`
- `client/src/components/Client360Form.test.tsx`
- `client/src/components/Client360Summary.tsx`
- `client/src/components/ClientInteractionPanel.tsx`
- `client/src/features/client360/client360ViewModel.ts`
- `client/src/features/client360/client360ViewModel.test.ts`
- `client/src/pages/ClientsPage.tsx`
- `client/src/pages/ClientDetailPage.tsx`
- `client/src/pages/Home.tsx`
- `client/src/pages/ClaimRecordsPage.tsx`
- `client/src/pages/HouseholdsPage.tsx`
- `client/src/pages/OrganizationsPage.tsx`
- `client/src/pages/PoliciesPage.tsx`
- `client/src/pages/SchedulesPage.tsx`

Modified server/shared integration:

- `shared/crm/client360.ts`
- `server/contracts/client360.contract.test.ts`
- `server/repositories/createRepositories.ts`
- `server/repositories/demo/store.ts`
- `server/repositories/formalDemoStore.test.ts`
- `server/routers.ts`
- `server/routers/clientsRouter.ts`

### Final fix-round verification

- Full regression: **21 test files / 89 tests PASS**.
- `npm.cmd run check`: PASS.
- `npm.cmd run schema:validate`: PASS (27 tables; RLS baseline and synthetic seed confirmed).
- `npm.cmd run build`: PASS.
- Changed-file Prettier: PASS.
- `git diff --check`: PASS.
- Legacy inline client/client360/interaction router marker scan: 0 hits.
- Browser static JWT scan: 0 hits.
- UTF-8 scan of changed user-facing files: no replacement/control characters or mojibake markers introduced.

Build emitted the existing local-only warnings for unset Analytics placeholders, npm `node-linker`, and a roughly 946 kB frontend bundle. These are not functional failures and remain deployment/performance follow-up gates.

## Remaining assumptions / follow-up

- Household tree and policy-group behavior remain intentionally deferred to Tasks 6+.
- Legacy numeric-only pages remain on their existing APIs; their guards fail closed for formal UUID client IDs until those modules receive formal adapters.
- `clients.list` now returns `{ items, nextCursor }`; the client list exposes an explicit “載入更多保戶” action using the opaque cursor.
- Formal browser login requires `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` at runtime. No secret/service-role token belongs in the browser.
- Browser visual QA and remote staging verification remain controller-owned later gates; neither was run in this fix round.

## Commit

Commit: `feat: complete formal client 360 workflow`

Fix round commit subject: `fix: harden formal client workflow` (the controller records the resulting SHA in the SDD ledger immediately after commit).

## Fix round 2 — independent security-review closure

The post-fix independent review identified one Critical development-log boundary and two Important session/legacy compatibility boundaries. This round closes those findings locally without contacting Supabase staging or using real customer data.

### Security and session changes

- Added a shared final-disk sanitizer for the development collector. Persisted network diagnostics retain only safe metadata; request/response headers, bodies and URL query strings are removed.
- Added recursive credential and Client 360 field redaction as defense in depth for other diagnostic values.
- Added a session-change subscription and bound it to the React Query cache. A failed refresh or formal tRPC `UNAUTHORIZED` response now clears the formal session and all cached CRM responses.
- Kept the legacy OAuth redirect separate from the formal Supabase login gate.
- Made malformed HTTP-200 sign-in responses clear any pre-existing session and return a stable auth error.
- Documented the public browser `VITE_SUPABASE_URL` and publishable/anon key variables; the browser does not read `SUPABASE_AUTH_JWT`.

### Legacy compatibility changes

- Added one strict `parseLegacyNumericClientId` boundary used by Claims, Households, Organizations, Policies and Schedules.
- Non-numeric formal IDs now produce a visible compatibility error and never become `null`, a numeric coercion or a silent no-op.
- Optional organization contacts remain nullable only when the field is genuinely empty.

### RED / GREEN coverage

- Debug-log sentinel coverage proves bearer/JWT credentials, headers, bodies, identity values, addresses, banking data and URL query inputs do not reach the persisted payload.
- Auth coverage proves malformed sign-in cleanup, refresh-loss notification, cache clearing and formal-versus-legacy unauthorized classification.
- Legacy parsing coverage proves required/optional numeric behavior and explicit rejection of UUID values.

Final round-2 verification:

- focused: **5 files / 14 tests PASS**;
- full regression: **24 files / 97 tests PASS**;
- `npm.cmd run check`: PASS;
- `npm.cmd run schema:validate`: PASS (27 tables, RLS baseline, synthetic seed);
- `npm.cmd run build`: PASS;
- changed-file Prettier and `git diff --check`: PASS;
- secret scan: no committed secret values; only the empty documented `SUPABASE_AUTH_JWT=` placeholder remains.

The pre-existing ignored `.manus-logs/networkRequests.log` was inspected read-only: no bearer/JWT credential was present, and the only Client 360 field hits were synthetic demo data. It was not deleted or rewritten. Future persisted network entries pass through the new final-disk stripping boundary.

Fix round 2 commit subject: `fix: close formal CRM session leak boundaries` (the controller records the finalized SHA in the SDD ledger).

## Fix round 3 — persisted-text and mounted-gate closure

The next independent pass reproduced two paths not covered by round 2 and one legacy-auth classifier collision:

- embedded `Authorization: Bearer <JWT>` and URL query PII inside a console/error string;
- a mounted React Query observer retaining prior data after cache removal;
- the real legacy error shape carrying both the legacy message and tRPC `UNAUTHORIZED` code.

The final sanitizer now removes embedded bearer/JWT values and URL query strings in arbitrary diagnostic text while preserving sanitized session replay events. `CrmSessionGate` now uses `useSyncExternalStore` against the auth session source, so a clear/refresh failure immediately makes the gate fail closed independently of React Query observer behavior. Legacy message classification takes precedence over the generic formal tRPC code, preserving the existing OAuth redirect.

New regression evidence covers the embedded sentinel credential/query, session-event preservation, stored-session loss and the real dual-field legacy error shape. After these changes, full regression is **24 files / 98 tests PASS**; TypeScript, schema validation and production build also PASS.

Fix round 3 commit subject: `fix: make formal auth gate fail closed` (the controller records the finalized SHA in the SDD ledger).

## Fix round 4 — session replay metadata-only boundary

The round-3 review proved that preserving recursively sanitized session events was still unsafe because generic DOM `text` and form `value` fields can contain names, contact data, addresses, finances or visit notes without a recognizable key. The final persistence boundary now reduces every session event to metadata only: timestamp, event kind, query-free URL and viewport. The complete DOM target and event payload are discarded before disk write.

The regression fixture includes sentinel client name and address values in both `payload.value` and `target.text`; neither can appear in the sanitized output, while safe event metadata remains available for diagnostics.

Fix round 4 commit subject: `fix: reduce session replay to safe metadata` (the controller records the finalized SHA in the SDD ledger).
