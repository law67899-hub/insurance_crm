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

## Remaining assumptions / follow-up

- Household tree and policy-group behavior remain intentionally deferred to Tasks 6+.
- Legacy numeric-only pages remain on their existing APIs; their guards fail closed for formal UUID client IDs until those modules receive formal adapters.
- `clients.list` returns the formal repository item array to preserve existing page consumers; pagination metadata remains owned by the repository contract.

## Commit

Commit: `feat: complete formal client 360 workflow`

