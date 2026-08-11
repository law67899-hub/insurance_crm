# Household Family Tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat household relationship list with a secure, per-household traditional generation tree that supports linked CRM clients, household-only people, reciprocal and historical relationships, and formal Supabase persistence.

**Architecture:** Add provider-neutral family-tree contracts and graph validation in `shared/`, then add two append-only Supabase migrations for tables/RLS and transactional RPCs. Expose the same tRPC contract through the formal Supabase adapter and a synthetic demo store, then compose focused React tree, node, drawer, and form components into `/households` and the client-detail household tab.

**Tech Stack:** React 19, TypeScript 5.9, tRPC 11, Zod 4, Vitest 2, Tailwind CSS 4, Radix/shadcn components, PostgreSQL/Supabase RLS and RPC, PowerShell staging guards.

## Global Constraints

- The approved design is `docs/superpowers/specs/2026-08-12-household-family-tree-design.md`.
- Each household has one independent tree; cross-household extended-family graphs are outside this plan.
- Use the traditional generation layout: elders above, peers in the middle, descendants below.
- Do not add a graph-layout dependency; use a deterministic pure TypeScript layout plus SVG connectors.
- Relationship edits use forms; dragging nodes never changes family relationships.
- Linked clients and household-only people must remain visually and structurally distinct.
- Existing `household_members`, `client_relations`, and demo `familyRelations` remain readable through a read-only compatibility assembler until explicitly migrated; legacy compatibility rows must be marked non-writable and must never be silently copied into the new tables.
- Relationship mutations are owner-only, reciprocal, transactional, archived instead of hard-deleted, and audited.
- Human roles `owner`, `admin`, `advisor`, and `read_only` may read within their workspace; only `owner` may mutate, matching the current security-hardening baseline.
- `ai_service`, anonymous users, and other workspaces cannot read family-tree base tables.
- Do not modify or import real SQLite, Notion, or customer data. Notion remains read-only.
- Remote migration application and staging mutations require a separate explicit approval after local verification and preview output.
- Do not deploy or push GitHub in this plan unless the user separately authorizes it.
- Run Node/pnpm validation sequentially on Windows to avoid non-interactive pnpm module-directory conflicts.

## File Responsibility Map

- `shared/householdTree.ts`: provider-neutral DTOs, inverse relationships, graph validation, generation assignment, and deterministic layout.
- `supabase/migrations/202608120001_household_family_tree.sql`: tables, constraints, indexes, RLS, grants, updated-at/workspace/audit triggers.
- `supabase/migrations/202608120002_household_family_tree_rpcs.sql`: owner-only transactional person, relationship, archive, and conversion RPCs.
- `server/_core/supabaseRest.ts`: formal Supabase read/write adapter for the shared household-tree contracts.
- `server/_core/demoHouseholdTreeStore.ts`: synthetic in-memory implementation of the same contracts.
- `server/db.ts`: provider selection without fallback from Supabase to demo/legacy.
- `server/routers.ts`: authenticated tRPC input validation and error mapping.
- `client/src/components/household-tree/*`: focused visual and interaction components.
- `client/src/pages/HouseholdsPage.tsx`: global household selection, tree workspace, mutations, and states.
- `client/src/pages/ClientDetailPage.tsx`: reuse the same family-tree component, focused on the selected client.
- `scripts/validate-schema.mjs` and guarded PowerShell scripts: migration-order, SQL-matrix, and staging preview coverage.

---

### Task 1: Provider-neutral family-tree contracts and graph engine

**Files:**
- Create: `shared/householdTree.ts`
- Create: `shared/householdTree.test.ts`

**Interfaces:**
- Produces: `HouseholdSummary`, `HouseholdPerson`, `HouseholdRelationship`, `HouseholdTree`, `HouseholdTreeLayout`, `RelationshipKind`, `inverseRelationshipKind()`, `validateRelationshipCandidate()`, `buildHouseholdTree()`, and `layoutHouseholdTree()`.
- Consumed by: server adapters, tRPC routers, demo store, and React components in Tasks 4–8.

- [ ] **Step 1: Write failing inverse, history, and cycle tests**

```ts
import { describe, expect, it } from "vitest";
import {
  inverseRelationshipKind,
  validateRelationshipCandidate,
  type HouseholdRelationship,
} from "./householdTree";

describe("household relationship rules", () => {
  it.each([
    ["parent", "child"],
    ["child", "parent"],
    ["grandparent", "grandchild"],
    ["grandchild", "grandparent"],
    ["spouse", "spouse"],
    ["sibling", "sibling"],
  ] as const)("maps %s to %s", (forward, reverse) => {
    expect(inverseRelationshipKind(forward)).toBe(reverse);
  });

  it("rejects a parent cycle", () => {
    const relationships: HouseholdRelationship[] = [
      relation("a", "b", "parent"),
      relation("b", "c", "parent"),
    ];
    expect(
      validateRelationshipCandidate(relationships, {
        fromPersonId: "c",
        toPersonId: "a",
        relation: "parent",
      }),
    ).toEqual({ ok: false, code: "GENERATION_CYCLE" });
  });
});
```

- [ ] **Step 2: Run the focused test and confirm the missing-module failure**

Run: `npm.cmd test -- --run shared/householdTree.test.ts`

Expected: FAIL because `shared/householdTree.ts` does not exist.

- [ ] **Step 3: Define exact shared DTOs and inverse rules**

```ts
export const relationshipKinds = [
  "self", "spouse", "parent", "child", "sibling",
  "grandparent", "grandchild", "guardian", "dependent", "other",
] as const;
export type RelationshipKind = (typeof relationshipKinds)[number];
export type RelationshipStatus = "active" | "divorced" | "ended";
export type HouseholdPersonStatus = "active" | "deceased" | "archived";

export type HouseholdSummary = {
  id: string;
  name: string | null;
  headPersonId: string | null;
  headClientId: string | null;
  memberCount: number;
  source: "native" | "legacy";
  writable: boolean;
};

export type HouseholdPerson = {
  id: string;
  householdId: string;
  clientId: string | null;
  displayName: string;
  gender: string | null;
  birthDate: string | null;
  deceasedOn: string | null;
  status: HouseholdPersonStatus;
  notesProtected: boolean;
  source: "native" | "legacy";
  writable: boolean;
};

export type HouseholdRelationship = {
  id: string;
  householdId: string;
  fromPersonId: string;
  toPersonId: string;
  relation: RelationshipKind;
  status: RelationshipStatus;
  validFrom: string | null;
  validTo: string | null;
  pairId: string;
  notesProtected: boolean;
  source: "native" | "legacy";
  writable: boolean;
};

export type HouseholdTreeWarning = {
  code: "UNPLACED_PERSON" | "INCONSISTENT_RELATIONSHIP" | "LEGACY_READ_ONLY";
  personIds: string[];
  message: string;
};

export type HouseholdTree = {
  household: HouseholdSummary;
  people: HouseholdPerson[];
  relationships: HouseholdRelationship[];
  warnings: HouseholdTreeWarning[];
};

export type HouseholdTreeLayout = {
  width: number;
  height: number;
  nodes: Array<{
    personId: string;
    generation: number;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  edges: Array<{
    relationshipId: string;
    pairId: string;
    fromPersonId: string;
    toPersonId: string;
    status: RelationshipStatus;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>;
  unplacedPersonIds: string[];
};

const inverseMap: Record<RelationshipKind, RelationshipKind> = {
  self: "self", spouse: "spouse", parent: "child", child: "parent",
  sibling: "sibling", grandparent: "grandchild",
  grandchild: "grandparent", guardian: "dependent",
  dependent: "guardian", other: "other",
};
```

- [ ] **Step 4: Implement duplicate, self-link, and directed-ancestor cycle validation**

Use a depth-first traversal over active `parent` and `grandparent` edges. Return one of these exact results:

```ts
export type RelationshipValidation =
  | { ok: true }
  | { ok: false; code: "SELF_RELATION" | "DUPLICATE_RELATION" | "GENERATION_CYCLE" };

export function validateRelationshipCandidate(
  relationships: HouseholdRelationship[],
  candidate: Pick<HouseholdRelationship, "fromPersonId" | "toPersonId" | "relation">,
): RelationshipValidation;
```

- [ ] **Step 5: Add failing generation and layout tests**

```ts
it("places grandparents, parents and children on deterministic generations", () => {
  const tree = buildHouseholdTree(fixture, { showHistorical: false });
  const layout = layoutHouseholdTree(tree, { nodeWidth: 176, nodeHeight: 88 });
  expect(layout.nodes.find(node => node.personId === "grandparent")?.generation).toBe(-1);
  expect(layout.nodes.find(node => node.personId === "head")?.generation).toBe(0);
  expect(layout.nodes.find(node => node.personId === "child")?.generation).toBe(1);
  expect(layout.unplacedPersonIds).toEqual(["ambiguous"]);
});
```

- [ ] **Step 6: Implement tree filtering and deterministic coordinates**

`buildHouseholdTree()` must exclude archived people and, unless `showHistorical` is true, exclude non-active relationships. `layoutHouseholdTree()` must group nodes by generation, keep spouses adjacent, sort remaining peers by `displayName` then `id`, return SVG edge endpoints, and place conflicting/unconnected people in `unplacedPersonIds` rather than inventing a generation.

- [ ] **Step 7: Run focused and full tests**

Run sequentially:

```powershell
npm.cmd test -- --run shared/householdTree.test.ts
npm.cmd test -- --run
```

Expected: all tests PASS.

- [ ] **Step 8: Commit the domain engine**

```powershell
git add shared/householdTree.ts shared/householdTree.test.ts
git commit -m "feat: add household family tree domain"
```

---

### Task 2: Supabase family-tree tables, RLS, constraints, and audit coverage

**Files:**
- Create: `supabase/migrations/202608120001_household_family_tree.sql`
- Create: `supabase/tests/0009_household_family_tree_security_test.sql`
- Modify: `scripts/validate-schema.mjs`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`

**Interfaces:**
- Produces: `public.household_people`, `public.household_relationships`, and `public.households.head_person_id`.
- Consumed by: RPC migration in Task 3 and formal adapter in Task 4.

- [ ] **Step 1: Add the new migration and SQL-test filenames to static validation before creating them**

Update `expectedMigrationOrder` with the schema migration only:

```js
"202608120001_household_family_tree.sql",
```

Load the schema migration plus test `0009`, then require these patterns:

```js
/create table public\.household_people/,
/create table public\.household_relationships/,
/household_people_select_human_member/,
/household_relationships_insert_owner/,
/HOUSEHOLD FAMILY TREE SECURITY MATRIX PASSED/,
```

- [ ] **Step 2: Run static schema validation and confirm it fails on missing files**

Run: `npm.cmd run schema:validate`

Expected: FAIL because the new schema migration and SQL test have not been created.

- [ ] **Step 3: Create the schema migration**

The migration must run inside `begin; ... commit;` and define:

```sql
create type public.household_person_status as enum ('active', 'deceased', 'archived');
create type public.household_relationship_status as enum ('active', 'divorced', 'ended');

create table public.household_people (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  household_id uuid not null,
  client_id uuid,
  display_name text not null check (nullif(btrim(display_name), '') is not null),
  gender text,
  birth_date date,
  deceased_on date,
  person_status public.household_person_status not null default 'active',
  notes_ciphertext text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id, household_id),
  foreign key (household_id, workspace_id)
    references public.households(id, workspace_id),
  foreign key (client_id, workspace_id)
    references public.clients(id, workspace_id),
  check (notes_ciphertext is null or notes_ciphertext ~ '^enc:v[0-9]+:'),
  check (
    (person_status = 'active' and deceased_on is null)
    or (person_status = 'deceased' and deceased_on is not null)
    or person_status = 'archived'
  )
);

create unique index household_people_household_client_active_idx
  on public.household_people(household_id, client_id)
  where client_id is not null and person_status <> 'archived';

create table public.household_relationships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  household_id uuid not null,
  from_person_id uuid not null,
  to_person_id uuid not null,
  relation public.relation_kind not null,
  relationship_status public.household_relationship_status not null default 'active',
  valid_from date,
  valid_to date,
  pair_id uuid not null,
  notes_ciphertext text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_person_id <> to_person_id),
  check (valid_to is null or valid_from is null or valid_to >= valid_from),
  check (notes_ciphertext is null or notes_ciphertext ~ '^enc:v[0-9]+:'),
  foreign key (from_person_id, workspace_id, household_id)
    references public.household_people(id, workspace_id, household_id),
  foreign key (to_person_id, workspace_id, household_id)
    references public.household_people(id, workspace_id, household_id)
);
```

Add `households.head_person_id`, the deferred same-household FK, workspace indexes, active directional uniqueness, RLS, owner-only insert/update policies, human-member select policies, explicit grants, `set_updated_at`, `guard_workspace_id`, `prevent_protected_hard_delete`, and `write_row_audit` triggers for both new tables.

- [ ] **Step 4: Write the SQL security matrix**

`0009_household_family_tree_security_test.sql` must start a transaction, create pg_temp assertions and synthetic owner/admin/advisor/read_only/ai_service identities, then prove:

```sql
select pg_temp.assert_true(
  has_table_privilege('authenticated', 'public.household_people', 'SELECT'),
  'authenticated humans require table SELECT before RLS'
);

-- Under each synthetic role, test owner write success; admin/advisor/read_only
-- read success but write rejection; ai_service/anon rejection; cross-workspace
-- FK rejection; plaintext notes rejection; protected hard-delete rejection;
-- audit row creation.

select 'HOUSEHOLD FAMILY TREE SECURITY MATRIX PASSED' as result;
rollback;
```

- [ ] **Step 5: Include tests 0007–0009 in local and staging runners**

Append exact `{ File, Marker }` entries to `run-staging-security-matrix.ps1` and exact paths to `Run-LocalSecurityTests.ps1`. Preserve `-Preview` as non-mutating and do not run `-ConfirmStaging` in this task.

- [ ] **Step 6: Run static and local SQL verification**

Run sequentially:

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
```

Expected: schema validation passes; local SQL matrix prints `HOUSEHOLD FAMILY TREE SECURITY MATRIX PASSED`. If the existing Vector runtime gate fails after the SQL marker, report SQL and Vector as separate layers and do not claim the full local security command passed.

- [ ] **Step 7: Commit the schema layer**

```powershell
git add supabase/migrations/202608120001_household_family_tree.sql supabase/tests/0009_household_family_tree_security_test.sql scripts/validate-schema.mjs scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1
git commit -m "feat: add secure household tree schema"
```

---

### Task 3: Transactional family-tree write RPCs

**Files:**
- Create: `supabase/migrations/202608120002_household_family_tree_rpcs.sql`
- Create: `supabase/tests/0010_household_family_tree_rpc_test.sql`
- Modify: `scripts/validate-schema.mjs`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`

**Interfaces:**
- Produces RPCs: `create_household`, `create_household_person`, `update_household_person`, `archive_household_person`, `create_household_relationship`, `update_household_relationship`, `archive_household_relationship`, and `convert_household_person_to_client`.
- Consumed by: `SupabaseRestClient` in Task 4.

- [ ] **Step 1: Register the RPC migration and test in static validation**

Append the second migration to `expectedMigrationOrder`, load `0010_household_family_tree_rpc_test.sql`, and require its pass marker:

```js
"202608120002_household_family_tree_rpcs.sql",
/HOUSEHOLD FAMILY TREE RPC MATRIX PASSED/,
```

Run: `npm.cmd run schema:validate`

Expected: FAIL because the RPC migration and SQL test do not exist.

- [ ] **Step 2: Write the failing RPC SQL matrix**

Test exact behavior before creating the functions:

```sql
-- Owner creates a household, head person and parent/child pair.
-- Assert both directions share pair_id and the audit trigger wrote rows.
-- Assert duplicate, self-link, recursive parent cycle, plaintext envelope,
-- advisor write, read_only write, and cross-workspace link all fail.
-- Update one pair and assert both directions stay inverse and share pair_id.
-- Archive by pair_id and assert both rows become ended with valid_to.
-- Convert a household-only person and assert the same person id now links client_id.
-- Assert head_person_id and head_client_id keep the same semantic head after
-- setting a head and after conversion.
select 'HOUSEHOLD FAMILY TREE RPC MATRIX PASSED' as result;
rollback;
```

- [ ] **Step 3: Run the focused local SQL test and confirm missing-function failure**

Run through the local runner after adding `0010` to its test list:

```powershell
npm.cmd run security:test:local
```

Expected: `0010_household_family_tree_rpc_test.sql` fails because the RPCs do not yet exist.

- [ ] **Step 4: Implement owner-only person and household RPCs**

Every public function must be `SECURITY INVOKER`, set `search_path = public, pg_temp`, require `auth.uid()`, and call `private.has_workspace_role(... array['owner'])`. Accept only encrypted note envelopes.

Use these stable signatures:

```sql
public.create_household(
  p_workspace_id uuid, p_name text, p_head_client_id uuid default null
) returns uuid

public.create_household_person(
  p_workspace_id uuid, p_household_id uuid, p_client_id uuid,
  p_display_name text, p_gender text, p_birth_date date,
  p_deceased_on date, p_notes_ciphertext text, p_make_head boolean
) returns setof public.household_people

public.update_household_person(
  p_workspace_id uuid, p_person_id uuid, p_display_name text,
  p_gender text, p_birth_date date, p_deceased_on date,
  p_notes_ciphertext text
) returns setof public.household_people

public.archive_household_person(
  p_workspace_id uuid, p_person_id uuid
) returns integer
```

`create_household_person(..., p_make_head => true)` must update `households.head_person_id` and set `head_client_id` to the same person's `client_id` or `null`. `update_household_person` derives `person_status` from `deceased_on` without destroying an already archived status. `archive_household_person` must reject the current head and any person with active relationship pairs; the caller must reassign the head and archive those pairs first.

- [ ] **Step 5: Implement reciprocal relationship creation with SQL cycle detection**

`create_household_relationship` must derive the inverse relation in SQL, generate one `pair_id`, and insert both rows in the same function call. Before inserting a `parent`, `child`, `grandparent`, or `grandchild` edge, use a recursive CTE over active ancestry to reject a path back to the source.

```sql
public.create_household_relationship(
  p_workspace_id uuid, p_household_id uuid,
  p_from_person_id uuid, p_to_person_id uuid,
  p_relation public.relation_kind,
  p_valid_from date, p_notes_ciphertext text
) returns uuid
```

- [ ] **Step 6: Implement relationship update, pair archive, and conversion**

`update_household_relationship` keeps endpoints fixed, revalidates duplicates and ancestry cycles, recalculates the inverse relation, and updates both rows with the same pair ID in one transaction. Changing either endpoint requires archiving the old pair and creating a new pair.

```sql
public.update_household_relationship(
  p_workspace_id uuid, p_pair_id uuid,
  p_relation public.relation_kind,
  p_valid_from date, p_notes_ciphertext text
) returns uuid

public.archive_household_relationship(
  p_workspace_id uuid, p_pair_id uuid,
  p_status public.household_relationship_status,
  p_valid_to date
) returns integer

public.convert_household_person_to_client(
  p_workspace_id uuid, p_person_id uuid,
  p_existing_client_id uuid,
  p_client_code text, p_full_name text, p_gender text, p_birth_date date,
  p_identity_ciphertext text, p_identity_hash text,
  p_mobile_phone text, p_email text,
  p_duplicate_review_confirmed boolean default false
) returns uuid
```

`archive_household_relationship` accepts only `divorced` or `ended`, requires `p_valid_to`, and updates exactly the two rows belonging to the pair. When `p_existing_client_id` is present, validate and link it. Otherwise, stop on matching identity hash or matching normalized name plus birth date unless `p_duplicate_review_confirmed` is true; insert one `clients` row and update only `household_people.client_id`. If the converted person is the current head, update `households.head_client_id` in the same transaction so it matches `head_person_id`.

- [ ] **Step 7: Lock RPC privileges**

For every signature, execute:

```sql
revoke all on function public.<function_signature> from public, anon;
grant execute on function public.<function_signature> to authenticated;
```

Do not grant base-table access to `anon` or `ai_service`.

- [ ] **Step 8: Run schema and local SQL matrices**

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
```

Expected: `HOUSEHOLD FAMILY TREE SECURITY MATRIX PASSED` and `HOUSEHOLD FAMILY TREE RPC MATRIX PASSED` before the existing Vector gate.

- [ ] **Step 9: Commit RPCs and runner coverage**

```powershell
git add supabase/migrations/202608120002_household_family_tree_rpcs.sql supabase/tests/0010_household_family_tree_rpc_test.sql scripts/validate-schema.mjs scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1
git commit -m "feat: add transactional household tree writes"
```

---

### Task 4: Formal Supabase household-tree adapter

**Files:**
- Modify: `server/_core/supabaseRest.ts:101-114,476-1320`
- Create: `server/_core/householdTreeAdapter.test.ts`

**Interfaces:**
- Consumes: shared DTOs from Task 1 and RPC signatures from Task 3.
- Produces methods on `SupabaseRestClient`: `listHouseholds`, `getHouseholdTree`, `createHousehold`, `createHouseholdPerson`, `updateHouseholdPerson`, `archiveHouseholdPerson`, `createHouseholdRelationship`, `updateHouseholdRelationship`, `archiveHouseholdRelationship`, `findHouseholdConversionCandidates`, and `convertHouseholdPersonToClient`.

- [ ] **Step 1: Write failing read-adapter tests**

Use a fake fetcher and assert exact table requests and canonical client precedence:

```ts
it("assembles one household tree and uses linked client values as canonical", async () => {
  const adapter = new SupabaseRestClient(config, fakeHouseholdFetcher);
  const tree = await adapter.getHouseholdTree(householdId);
  expect(tree.household.id).toBe(householdId);
  expect(tree.people.find(person => person.clientId === clientId)).toMatchObject({
    displayName: "Synthetic Linked Client",
    birthDate: "1988-04-15",
  });
  expect(tree.relationships).toHaveLength(2);
});
```

- [ ] **Step 2: Run the focused test and confirm missing-method failure**

Run: `npm.cmd test -- --run server/_core/householdTreeAdapter.test.ts`

Expected: FAIL because the adapter methods do not exist.

- [ ] **Step 3: Implement formal reads**

`listHouseholds()` reads `households`; `getHouseholdTree()` reads the requested household, `household_people`, linked `clients`, and `household_relationships`, all with `workspace_id=eq.<configured workspace>`. It must call `buildHouseholdTree()` before returning and never fall back to demo data.

When a household still has `household_members` or related `client_relations` but no native tree rows, assemble deterministic read-only legacy DTO rows in memory (`source: "legacy"`, `writable: false`). Native rows always win. Do not insert compatibility rows, do not infer transitive relatives, and add tests proving legacy households remain visible without any write request.

```ts
async getHouseholdTree(householdId: string | number): Promise<HouseholdTree> {
  const id = this.assertUuid(householdId);
  // Request scoped rows, overlay linked clients, then buildHouseholdTree().
}
```

- [ ] **Step 4: Write failing protected-write tests**

Assert that plaintext notes never appear in request bodies and RPC names are exact:

```ts
expect(calls[0]?.url).toContain("/rest/v1/rpc/create_household_person");
expect(JSON.parse(String(calls[0]?.init?.body)).p_notes_ciphertext).toMatch(/^enc:v1:/);
expect(String(calls[0]?.init?.body)).not.toContain("private family note");
```

- [ ] **Step 5: Implement RPC methods and duplicate-candidate lookup**

Use `this.fieldProtector()` for notes and identity values. Include the update-relationship RPC and reject mutation attempts against `source: "legacy"` rows until they are explicitly adopted through a separately reviewed migration flow. Map upstream failures to `SupabaseAdapterError` without including response bodies or query values. Candidate lookup returns only IDs, display names, birth dates, and client codes that the authenticated user can already read under RLS.

- [ ] **Step 6: Run focused and full server tests**

```powershell
npm.cmd test -- --run server/_core/householdTreeAdapter.test.ts
npm.cmd test -- --run
npm.cmd run check
```

Expected: all commands PASS.

- [ ] **Step 7: Commit the formal adapter**

```powershell
git add server/_core/supabaseRest.ts server/_core/householdTreeAdapter.test.ts
git commit -m "feat: add formal household tree adapter"
```

---

### Task 5: Synthetic demo store, provider routing, and tRPC contract

**Files:**
- Create: `server/_core/demoHouseholdTreeStore.ts`
- Create: `server/_core/demoHouseholdTreeStore.test.ts`
- Modify: `server/db.ts:1-45,357-401`
- Modify: `server/routers.ts:9-90,317-342`
- Create: `server/households.router.test.ts`

**Interfaces:**
- Consumes: shared DTOs and formal adapter methods.
- Produces: `households`, `householdPeople`, and `householdRelationships` tRPC routers with one stable shape across demo and Supabase.

- [ ] **Step 1: Write failing demo-store tests**

```ts
it("creates reciprocal synthetic relationships and archives both rows", () => {
  const store = createDemoHouseholdTreeStore();
  const pairId = store.createRelationship({
    householdId: "demo-household-1",
    fromPersonId: "demo-person-head",
    toPersonId: "demo-person-child",
    relation: "parent",
    validFrom: "2026-08-12",
    notes: null,
  });
  expect(store.getTree("demo-household-1").relationships.filter(r => r.pairId === pairId)).toHaveLength(2);
  store.archiveRelationship(pairId, "ended", "2026-08-12");
  expect(store.getTree("demo-household-1", true).relationships.filter(r => r.pairId === pairId).every(r => r.status === "ended")).toBe(true);
});

it("converts a household-only person without changing its person or relationship ids", () => {
  const store = createDemoHouseholdTreeStore();
  const before = store.getTree("demo-household-1", true);
  const person = before.people.find(item => item.clientId === null)!;
  const relationshipIds = before.relationships
    .filter(item => item.fromPersonId === person.id || item.toPersonId === person.id)
    .map(item => item.id);
  const clientId = store.convertPersonToClient(person.id, confirmedSyntheticClientInput);
  const after = store.getTree("demo-household-1", true);
  expect(after.people.find(item => item.id === person.id)?.clientId).toBe(clientId);
  expect(after.relationships.filter(item => relationshipIds.includes(item.id))).toHaveLength(relationshipIds.length);
});
```

- [ ] **Step 2: Run and confirm missing-store failure**

Run: `npm.cmd test -- --run server/_core/demoHouseholdTreeStore.test.ts`

Expected: FAIL because the store module does not exist.

- [ ] **Step 3: Implement an isolated synthetic store**

Seed one traditional three-generation tree using synthetic names. Use string IDs, retain all data in memory, expose resettable factory functions for tests, and never read SQLite or Notion.

- [ ] **Step 4: Add provider-neutral database functions**

Add these exact exports to `server/db.ts`:

```ts
export async function listHouseholds(userId: number): Promise<HouseholdSummary[]>;
export async function getHouseholdTree(userId: number, householdId: string): Promise<HouseholdTree>;
export async function createHousehold(input: CreateHouseholdInput): Promise<string>;
export async function createHouseholdPerson(input: CreateHouseholdPersonInput): Promise<HouseholdPerson>;
export async function updateHouseholdPerson(input: UpdateHouseholdPersonInput): Promise<HouseholdPerson>;
export async function archiveHouseholdPerson(input: ArchiveHouseholdPersonInput): Promise<void>;
export async function createHouseholdRelationship(input: CreateHouseholdRelationshipInput): Promise<string>;
export async function updateHouseholdRelationship(input: UpdateHouseholdRelationshipInput): Promise<string>;
export async function archiveHouseholdRelationship(input: ArchiveHouseholdRelationshipInput): Promise<number>;
export async function findHouseholdConversionCandidates(input: ConversionCandidateInput): Promise<ClientCandidate[]>;
export async function convertHouseholdPersonToClient(input: ConvertHouseholdPersonInput): Promise<string>;
```

If `CRM_DATA_PROVIDER=supabase`, call only `SupabaseRestClient`; if demo mode, call only the synthetic store. Do not silently use legacy MySQL for the new tree contract.

- [ ] **Step 5: Define Zod schemas and tRPC routers**

Use UUID-or-demo-string IDs without accepting empty strings. Define:

```ts
households: router({ list, getTree, create }),
householdPeople: router({ create, update, archive, findConversionCandidates, convertToClient }),
householdRelationships: router({ create, update, archive }),
```

Map `SupabaseAdapterError` statuses to `BAD_REQUEST`, `FORBIDDEN`, `NOT_FOUND`, or `INTERNAL_SERVER_ERROR` without returning upstream details. Keep the old `familyRelations` router temporarily for compatibility. Its data is assembled into read-only legacy DTOs, but the new UI must not call the old router directly.

- [ ] **Step 6: Add caller-level router tests**

Use `appRouter.createCaller(authenticatedContext)` to prove `households.list/getTree` returns the shared DTO shape and unauthenticated callers are rejected. Verify that a self-link returns a safe `BAD_REQUEST` code.

- [ ] **Step 7: Run server tests and type checking**

```powershell
npm.cmd test -- --run server/_core/demoHouseholdTreeStore.test.ts server/households.router.test.ts
npm.cmd test -- --run
npm.cmd run check
```

Expected: all commands PASS.

- [ ] **Step 8: Commit the provider-neutral API**

```powershell
git add server/_core/demoHouseholdTreeStore.ts server/_core/demoHouseholdTreeStore.test.ts server/db.ts server/routers.ts server/households.router.test.ts
git commit -m "feat: expose household tree API"
```

---

### Task 6: Reusable traditional-generation tree UI

**Files:**
- Create: `client/src/components/household-tree/FamilyTreeNodeCard.tsx`
- Create: `client/src/components/household-tree/FamilyTreeCanvas.tsx`
- Create: `client/src/components/household-tree/HouseholdPersonDrawer.tsx`
- Create: `client/src/components/household-tree/HouseholdRelationshipDialog.tsx`
- Create: `client/src/components/household-tree/FamilyTreeCanvas.test.tsx`

**Interfaces:**
- Consumes: `HouseholdTree`, `HouseholdTreeLayout`, and tRPC input-compatible form values.
- Produces: reusable tree canvas, accessible node buttons, person drawer, and relationship form for Tasks 7 and 8.

- [ ] **Step 1: Write failing static-render tests for visual states**

```tsx
const markup = renderToStaticMarkup(
  <FamilyTreeCanvas
    tree={fixtureTree}
    focusPersonId="head"
    showHistorical={false}
    onSelectPerson={() => undefined}
  />,
);
expect(markup).toContain("目前焦點");
expect(markup).toContain("家戶成員");
expect(markup).toContain('aria-label="查看 Synthetic Head 的家戶資料"');
expect(markup).not.toContain("Former Spouse");
```

- [ ] **Step 2: Run and confirm component failure**

Run: `npm.cmd test -- --run client/src/components/household-tree/FamilyTreeCanvas.test.tsx`

Expected: FAIL because the components do not exist.

- [ ] **Step 3: Implement accessible node cards and SVG canvas**

`FamilyTreeNodeCard` must render a semantic `<button>`, display name, relation label, formal/household-only badge, deceased badge, and focus styling. `FamilyTreeCanvas` must call `layoutHouseholdTree()`, render connectors in one SVG layer, render absolutely positioned cards, and expose zoom buttons limited to `0.65–1.4` plus a reset/center action.

- [ ] **Step 4: Implement the person drawer**

Use existing `Sheet` components. Show the minimum profile, formal-client status, relationship history, authorized policy/visit summary supplied by the page, and buttons for edit, archive, and convert. Disable mutation controls for `source: "legacy"` rows and explain that they are compatibility-only. Do not render protected notes plaintext unless the API explicitly returns an authorized decrypted value; the first version displays only `notesProtected` status.

- [ ] **Step 5: Implement the relationship dialog**

The dialog supports create and edit modes. Create mode selects an existing client or creates a household-only person, relation kind, effective date, and notes. Edit mode keeps endpoints fixed and edits relation kind, effective date, and notes through `householdRelationships.update`; changing endpoints requires archive-and-create with confirmation. It disables submit for same-person selection and displays exact validation messages for `SELF_RELATION`, `DUPLICATE_RELATION`, and `GENERATION_CYCLE`.

- [ ] **Step 6: Run focused tests, all tests, and type check**

```powershell
npm.cmd test -- --run client/src/components/household-tree/FamilyTreeCanvas.test.tsx
npm.cmd test -- --run
npm.cmd run check
```

Expected: all commands PASS.

- [ ] **Step 7: Commit reusable UI components**

```powershell
git add client/src/components/household-tree
git commit -m "feat: add traditional family tree components"
```

---

### Task 7: Upgrade the global households page

**Files:**
- Replace: `client/src/pages/HouseholdsPage.tsx`
- Create: `client/src/pages/HouseholdsPage.test.tsx`

**Interfaces:**
- Consumes: new tRPC routers and Task 6 components.
- Produces: complete `/households` workflow with household selection, tree display, history toggle, forms, drawer, and explicit states.

- [ ] **Step 1: Extract and test a presentational page state**

Export `HouseholdsPageContent` for static tests and cover loading, empty, error, tree, and unplaced states:

```tsx
expect(renderToStaticMarkup(<HouseholdsPageContent state={{ kind: "empty" }} />))
  .toContain("建立第一個家戶");
expect(renderToStaticMarkup(<HouseholdsPageContent state={{ kind: "error" }} />))
  .toContain("無法讀取家戶資料");
```

- [ ] **Step 2: Run the focused test and confirm failure**

Run: `npm.cmd test -- --run client/src/pages/HouseholdsPage.test.tsx`

Expected: FAIL because `HouseholdsPageContent` is not defined.

- [ ] **Step 3: Replace flat `familyRelations` queries with household-tree queries**

Use:

```ts
trpc.households.list.useQuery();
trpc.households.getTree.useQuery(
  { householdId: selectedHouseholdId, showHistorical },
  { enabled: Boolean(selectedHouseholdId) },
);
```

Add household search/selection, summary cards, create-household dialog, history switch, center/zoom toolbar, tree canvas, unplaced panel, loading skeleton, and person drawer. When a linked client is selected, lazily call the existing authorized `client360.get` query and pass only policy/visit summary fields to the drawer; do not duplicate sensitive profile fields in the family-tree DTO.

- [ ] **Step 4: Wire mutations and invalidation**

After a successful person or relationship mutation, invalidate `households.list`, `households.getTree`, and the selected client’s existing `client360.get` query. Surface safe Chinese errors through the existing toast system and keep the dialog open on failure.

- [ ] **Step 5: Run focused tests, full tests, type check, and build**

```powershell
npm.cmd test -- --run client/src/pages/HouseholdsPage.test.tsx
npm.cmd test -- --run
npm.cmd run check
npm.cmd run build
```

Expected: all commands PASS.

- [ ] **Step 6: Browser smoke the demo page with synthetic data**

Start the local demo server, open `/households`, and verify: traditional generation positions, household-only styling, legacy read-only styling, node drawer, authorized policy/visit summary, create and edit relationship, history toggle, archive confirmation, zoom, reset, loading/empty/error state copy, keyboard focus, mobile horizontal scrolling, and no browser console errors.

- [ ] **Step 7: Commit the global page**

```powershell
git add client/src/pages/HouseholdsPage.tsx client/src/pages/HouseholdsPage.test.tsx
git commit -m "feat: upgrade households to family tree"
```

---

### Task 8: Reuse the tree in client details

**Files:**
- Modify: `client/src/pages/ClientDetailPage.tsx:383-400`
- Create: `client/src/components/household-tree/ClientHouseholdTreePanel.tsx`
- Create: `client/src/components/household-tree/ClientHouseholdTreePanel.test.tsx`

**Interfaces:**
- Consumes: client 360 household ID, shared tree DTO, and `FamilyTreeCanvas`.
- Produces: the second client-detail tab focused on the current client without duplicating tree rules.

- [ ] **Step 1: Write a failing focus and fallback test**

```tsx
expect(renderToStaticMarkup(
  <ClientHouseholdTreePanel clientId={clientId} householdId={householdId} tree={fixtureTree} />,
)).toContain("置中目前客戶");
expect(renderToStaticMarkup(
  <ClientHouseholdTreePanel clientId={clientId} householdId={null} tree={null} />,
)).toContain("尚未加入家戶");
```

- [ ] **Step 2: Run and confirm missing-component failure**

Run: `npm.cmd test -- --run client/src/components/household-tree/ClientHouseholdTreePanel.test.tsx`

Expected: FAIL because the panel does not exist.

- [ ] **Step 3: Implement one shared-tree composition**

Query `households.getTree` only when `client360.household?.id` exists, find the person whose `clientId` matches the current client, pass that person ID as `focusPersonId`, and reuse the same drawer and history switch. Do not keep the old list renderer beside the tree.

- [ ] **Step 4: Run focused tests and complete frontend verification**

```powershell
npm.cmd test -- --run client/src/components/household-tree/ClientHouseholdTreePanel.test.tsx
npm.cmd test -- --run
npm.cmd run check
npm.cmd run build
```

Expected: all commands PASS.

- [ ] **Step 5: Browser smoke a client household tab**

Open a synthetic client detail page, select `家戶關係`, confirm the same tree appears with the current client centered, and confirm navigation to `/households` retains the same household identity.

- [ ] **Step 6: Commit client-detail integration**

```powershell
git add client/src/pages/ClientDetailPage.tsx client/src/components/household-tree/ClientHouseholdTreePanel.tsx client/src/components/household-tree/ClientHouseholdTreePanel.test.tsx
git commit -m "feat: show family tree in client details"
```

---

### Task 9: Guarded staging smoke, evidence, and final local checkpoint

**Files:**
- Modify: `scripts/staging-adapter-smoke.ts`
- Modify: `scripts/run-staging-adapter-smoke.ps1`
- Modify: `docs/STAGING_SUPABASE_RUNBOOK_20260804.md`
- Modify when an approved staging run occurs: `docs/STAGING_SECURITY_EVIDENCE_20260804.md`
- Modify when an approved staging run occurs: `docs/STAGING_ADAPTER_SMOKE_EVIDENCE_20260804.md`

**Interfaces:**
- Consumes: formal migration, SQL matrix, adapter, router, and UI work.
- Produces: non-secret local/staging evidence and a clean local Git checkpoint.

- [ ] **Step 1: Extend the guarded synthetic staging scenario without exposing secrets**

After the PowerShell harness creates a synthetic workspace/client, use authenticated RPCs to create one household with a head, spouse, parent, sibling, child, grandchild, and at least one household-only person. Convert that household-only person into a new synthetic client after an explicit duplicate-review confirmation, update one relationship, archive the spouse pair as `divorced`, sign out, sign back in, and read the same tree again. Query non-sensitive audit metadata and prove the write sequence was audited. Pass `STAGING_SMOKE_HOUSEHOLD_ID` to `staging-adapter-smoke.ts` and assert:

```ts
const households = await client.listHouseholds();
const tree = await client.getHouseholdTree(expectedHouseholdId);
if (!households.some(item => item.id === expectedHouseholdId)) throw new Error("synthetic household was not listed");
if (tree.people.length < 7) throw new Error("synthetic multigeneration household was incomplete");
if (!tree.relationships.some(item => item.status === "divorced")) throw new Error("historical spouse pair was not returned");
if (!tree.people.some(item => item.clientId === convertedSyntheticClientId)) throw new Error("synthetic person conversion was not retained");
if (auditOperationCount < expectedMinimumAuditOperationCount) throw new Error("synthetic household audit sequence was incomplete");
```

Also assert advisor/admin/read access, owner-only mutation, read_only mutation rejection, anonymous rejection, and cross-workspace isolation through the already-authenticated synthetic identities. Redact JWTs, API keys, ciphertext, identity hashes, emails, and upstream response bodies from all output.

- [ ] **Step 2: Update preview output and runbook**

`-Preview` must explicitly list the complete multigeneration creation, conversion, relationship update/archive, re-authentication, RLS, and audit checks; print `mutating=true`, `realCustomerData=false`, and the exact project reference. Document that `-ConfirmStaging` is not authorized by plan completion alone.

- [ ] **Step 3: Run the full local verification sequence**

Run sequentially:

```powershell
npm.cmd run schema:validate
npm.cmd test -- --run
npm.cmd run check
npm.cmd run build
powershell -ExecutionPolicy Bypass -File .\scripts\run-staging-security-matrix.ps1 -Preview
powershell -ExecutionPolicy Bypass -File .\scripts\run-staging-adapter-smoke.ps1 -Preview
git diff --check
git status --short --branch
```

Expected: static schema validation, tests, type check, build, both previews, and whitespace check PASS. Preview output must identify staging, synthetic-only mutations, and no real customer data.

- [ ] **Step 4: Stop at the remote-action gate**

Present migration dry-run, security-matrix preview, adapter-smoke preview, and local verification results. Do not run migration `-ConfirmStaging`, security `-ConfirmStaging`, adapter smoke `-ConfirmStaging`, real import, deployment, or GitHub push without a new explicit user authorization.

- [ ] **Step 5: Commit the local smoke and documentation changes**

```powershell
git add scripts/staging-adapter-smoke.ts scripts/run-staging-adapter-smoke.ps1 docs/STAGING_SUPABASE_RUNBOOK_20260804.md
git commit -m "test: cover household tree staging smoke"
```

- [ ] **Step 6: Verify the final checkpoint**

```powershell
git status --short --branch
git log -10 --oneline --decorate
```

Expected: clean worktree on the feature branch with no remote push performed.
