# CRM Wave 2 Household Family Tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat demo family-relation page with formal household CRUD and one accessible traditional generation tree per household.

**Architecture:** Persist household people and only canonical direct relationship pairs inside a workspace. A transaction RPC creates parent/child or spouse reverse pairs and rejects self-links, duplicates, cross-household links and ancestry cycles. A pure projector derives sibling/grandparent/grandchild views and generation rows for both adapters and the React tree.

**Tech Stack:** TypeScript, Zod, tRPC, React/CSS Grid, Vitest, Supabase PostgreSQL/RPC with transaction-safe SQL assertions.

## Global Constraints

- Wave 1 shared IDs, `CrmSession`, provider factory and owner-write procedures are required.
- Each household owns exactly one tree; cross-household edges are forbidden.
- Persist only `parent`, `child` and `spouse` direct pairs. Derive sibling, grandparent and grandchild labels; never persist derived edges.
- Unknown relationships remain explicitly `pending`; do not infer them from names, ages or addresses.
- Relationship removal archives both directions and preserves audit history.
- Do not alter Google Drive, policy or real customer data.

---

### Task 1: Define household contracts and pure tree projection

**Files:**
- Create: `shared/crm/households.ts`
- Modify: `shared/crm/index.ts`
- Create: `server/domain/householdTree.ts`
- Create: `server/domain/householdTree.test.ts`

**Interfaces:**
- Consumes: `CrmId`, ISO dates
- Produces: `HouseholdDto`, `HouseholdPersonDto`, `HouseholdRelationDto`, `HouseholdTreeDto`, `projectHouseholdTree(people, relations)`

- [ ] **Step 1: Write failing graph tests**

```ts
import { describe, expect, it } from "vitest";
import type { HouseholdPersonDto, HouseholdRelationDto } from "@shared/crm";
import { projectHouseholdTree } from "./householdTree";

const people: HouseholdPersonDto[] = [
  { id: "p1", householdId: "h1", displayName: "父", recordKind: "external", birthDate: "1960-01-01", archivedAt: null },
  { id: "p2", householdId: "h1", displayName: "母", recordKind: "external", birthDate: "1962-01-01", archivedAt: null },
  { id: "p3", householdId: "h1", displayName: "子", recordKind: "external", birthDate: "1990-01-01", archivedAt: null },
  { id: "p4", householdId: "h1", displayName: "女", recordKind: "external", birthDate: "1992-01-01", archivedAt: null },
];
const directRelations: HouseholdRelationDto[] = [
  { pairId: "r1", fromPersonId: "p1", toPersonId: "p2", relation: "spouse", status: "confirmed" },
  { pairId: "r2", fromPersonId: "p1", toPersonId: "p3", relation: "parent", status: "confirmed" },
  { pairId: "r3", fromPersonId: "p2", toPersonId: "p3", relation: "parent", status: "confirmed" },
  { pairId: "r4", fromPersonId: "p1", toPersonId: "p4", relation: "parent", status: "confirmed" },
  { pairId: "r5", fromPersonId: "p2", toPersonId: "p4", relation: "parent", status: "confirmed" },
];

it("places spouses together and children one generation below", () => {
  const tree = projectHouseholdTree(people.slice(0, 3), directRelations.slice(0, 3));
  expect(tree.generations.map(row => row.people.map(p => p.id))).toEqual([["p1", "p2"], ["p3"]]);
});

it("derives reciprocal siblings without storing extra direct edges", () => {
  const tree = projectHouseholdTree(people, directRelations);
  expect(tree.derivedRelations).toContainEqual(expect.objectContaining({ relation: "sibling" }));
  expect(tree.derivedRelations.filter(item => item.relation === "sibling")).toHaveLength(2);
});

it("derives grandparent and grandchild from two parent edges", () => {
  const extendedPeople: HouseholdPersonDto[] = [...people, { id: "p0", householdId: "h1", displayName: "祖父", recordKind: "external", birthDate: "1935-01-01", archivedAt: null }];
  const extendedRelations: HouseholdRelationDto[] = [...directRelations, { pairId: "r0", fromPersonId: "p0", toPersonId: "p1", relation: "parent", status: "confirmed" }];
  const tree = projectHouseholdTree(extendedPeople, extendedRelations);
  expect(tree.derivedRelations).toContainEqual(expect.objectContaining({ fromPersonId: "p0", toPersonId: "p3", relation: "grandparent" }));
  expect(tree.derivedRelations).toContainEqual(expect.objectContaining({ fromPersonId: "p3", toPersonId: "p0", relation: "grandchild" }));
});
```

- [ ] **Step 2: Run the test and confirm missing-module failure**

```powershell
npm.cmd test -- --run server/domain/householdTree.test.ts
```

Expected: FAIL because `householdTree.ts` does not exist.

- [ ] **Step 3: Implement schemas and deterministic projection**

```ts
export const directHouseholdRelationSchema = z.enum(["parent", "child", "spouse"]);
export const householdPersonSchema = z.object({
  id: crmIdSchema, householdId: crmIdSchema, clientId: crmIdSchema.nullable().optional(),
  displayName: z.string().min(1), birthDate: isoDateSchema.nullable(), gender: z.string().nullable().optional(),
  recordKind: z.enum(["client", "external", "pending"]), archivedAt: isoDateTimeSchema.nullable(),
}).strict();
export type HouseholdPersonDto = z.infer<typeof householdPersonSchema>;
export const householdRelationSchema = z.object({
  pairId: crmIdSchema, fromPersonId: crmIdSchema, toPersonId: crmIdSchema,
  relation: directHouseholdRelationSchema, status: z.enum(["confirmed", "pending"]),
}).strict();
export type HouseholdRelationDto = z.infer<typeof householdRelationSchema>;
export const householdTreeSchema = z.object({
  people: z.array(householdPersonSchema),
  generations: z.array(z.object({ level: z.number().int(), people: z.array(householdPersonSchema) })),
  connectors: z.array(z.object({ fromPersonId: crmIdSchema, toPersonId: crmIdSchema, kind: directHouseholdRelationSchema })),
  derivedRelations: z.array(z.object({ fromPersonId: crmIdSchema, toPersonId: crmIdSchema, relation: z.enum(["sibling", "grandparent", "grandchild"]) })),
}).strict();
export type HouseholdTreeDto = z.infer<typeof householdTreeSchema>;
export const householdSchema = z.object({ id: crmIdSchema, name: z.string().nullable(), headPersonId: crmIdSchema.nullable(), updatedAt: isoDateTimeSchema }).strict();
export type HouseholdDto = z.infer<typeof householdSchema>;
export const relationCommandSchema = z.object({
  householdId: crmIdSchema,
  fromPersonId: crmIdSchema,
  toPersonId: crmIdSchema,
  relation: z.enum(["parent_of", "child_of", "spouse_of"]),
  status: z.enum(["confirmed", "pending"]).default("confirmed"),
  expectedUpdatedAt: isoDateTimeSchema.optional(),
});
```

```ts
export function projectHouseholdTree(people: HouseholdPersonDto[], relations: HouseholdRelationDto[]): HouseholdTreeDto {
  const active = people.filter(person => !person.archivedAt);
  const generation = assignGenerations(active, relations);
  const generations = [...new Set(generation.values())]
    .sort((a, b) => a - b)
    .map(level => ({ level, people: active.filter(person => generation.get(person.id) === level).sort(comparePeople) }));
  return { people: active, generations, connectors: buildConnectors(relations), derivedRelations: deriveRelations(active, relations) };
}
```

`assignGenerations` uses parent edges as `child = parent + 1`, unions spouses at the same level, normalizes the minimum level to zero, and emits disconnected people in a separate cluster at level zero. `comparePeople` is stable by birth date, then display name, then ID.

- [ ] **Step 4: Run graph and type tests**

```powershell
npm.cmd test -- --run server/domain/householdTree.test.ts
npm.cmd run check
```

Expected: PASS for parent, spouse, sibling, grandparent, disconnected and pending examples.

- [ ] **Step 5: Commit**

```powershell
git add shared/crm/households.ts shared/crm/index.ts server/domain/householdTree.ts server/domain/householdTree.test.ts
git commit -m "feat: define household family tree domain"
```

---

### Task 2: Add household people, relation pairs and guarded RPCs

**Files:**
- Create: `supabase/migrations/202608120002_household_family_tree.sql`
- Create: `supabase/tests/0010_household_family_tree_test.sql`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`
- Modify: `scripts/run-staging-security-matrix.test.ps1`

**Interfaces:**
- Consumes: existing `households`, `clients`, workspace role helpers and audit triggers
- Produces: `household_people`, `household_relationships`, `save_household_relation`, `archive_household_relation`

- [ ] **Step 1: Write failing security/state assertions**

```sql
begin;
create or replace function pg_temp.assert_true(condition boolean,message text)
returns void language plpgsql as $$ begin if condition is not true then raise exception 'ASSERTION FAILED: %',message; end if; end; $$;
create or replace function pg_temp.become_authenticated(user_id uuid)
returns void language plpgsql as $$ begin perform set_config('request.jwt.claims',json_build_object('sub',user_id,'role','authenticated')::text,true); end; $$;

select pg_temp.assert_true(to_regclass('public.household_people') is not null,'household people exists');
select pg_temp.assert_true(to_regclass('public.household_relationships') is not null,'household relations exists');
select pg_temp.assert_true(to_regprocedure('public.save_household_relation(uuid,uuid,uuid,text,text)') is not null,'save relation RPC exists');
select pg_temp.assert_true(to_regprocedure('public.archive_household_relation(uuid,uuid,text)') is not null,'archive relation RPC exists');
select pg_temp.assert_true(exists(select 1 from pg_policies where tablename='household_people'),'people have RLS');
select pg_temp.assert_true(exists(select 1 from pg_policies where tablename='household_relationships'),'relations have RLS');

insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at) values
('e1100000-0000-4000-8000-000000000001','authenticated','authenticated','wave2-owner@example.invalid','',now(),now()),
('e1100000-0000-4000-8000-000000000002','authenticated','authenticated','wave2-advisor@example.invalid','',now(),now())
on conflict(id) do nothing;
insert into public.workspaces(id,name) values
('e1200000-0000-4000-8000-000000000001','Synthetic Wave2'),
('e1200000-0000-4000-8000-000000000002','Synthetic Other Workspace')
on conflict(id) do nothing;
insert into public.workspace_members(workspace_id,user_id,role) values
('e1200000-0000-4000-8000-000000000001','e1100000-0000-4000-8000-000000000001','owner'),
('e1200000-0000-4000-8000-000000000001','e1100000-0000-4000-8000-000000000002','advisor')
on conflict(workspace_id,user_id) do nothing;
insert into public.households(id,workspace_id,name) values('e1300000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','Synthetic Household');
insert into public.household_people(id,workspace_id,household_id,display_name,record_kind) values
('e1400000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000001','e1300000-0000-4000-8000-000000000001','Synthetic A','external'),
('e1400000-0000-4000-8000-000000000002','e1200000-0000-4000-8000-000000000001','e1300000-0000-4000-8000-000000000001','Synthetic B','external'),
('e1400000-0000-4000-8000-000000000003','e1200000-0000-4000-8000-000000000001','e1300000-0000-4000-8000-000000000001','Synthetic C','external');

set local role authenticated;
select pg_temp.become_authenticated('e1100000-0000-4000-8000-000000000001');
do $$ declare rejected boolean:=false; begin
  begin perform public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','parent_of','confirmed');
  exception when others then rejected:=sqlerrm like '%CRM_RELATION_SELF%'; end;
  perform pg_temp.assert_true(rejected,'self relation rejected');
end $$;
select public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000002','parent_of','confirmed');
select public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000002','e1400000-0000-4000-8000-000000000003','parent_of','confirmed');
do $$ declare rejected boolean:=false; begin
  begin perform public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000003','e1400000-0000-4000-8000-000000000001','parent_of','confirmed');
  exception when others then rejected:=sqlerrm like '%CRM_RELATION_CYCLE%'; end;
  perform pg_temp.assert_true(rejected,'ancestry cycle rejected');
end $$;
reset role;
insert into public.households(id,workspace_id,name) values
('e1300000-0000-4000-8000-000000000002','e1200000-0000-4000-8000-000000000001','Synthetic Second Household'),
('e1300000-0000-4000-8000-000000000003','e1200000-0000-4000-8000-000000000002','Synthetic Other Workspace Household');
insert into public.household_people(id,workspace_id,household_id,display_name,record_kind) values
('e1400000-0000-4000-8000-000000000004','e1200000-0000-4000-8000-000000000001','e1300000-0000-4000-8000-000000000002','Synthetic Other Household Person','external'),
('e1400000-0000-4000-8000-000000000005','e1200000-0000-4000-8000-000000000002','e1300000-0000-4000-8000-000000000003','Synthetic Other Workspace Person','external');
set local role authenticated;
select pg_temp.become_authenticated('e1100000-0000-4000-8000-000000000001');
do $$ declare rejected_same boolean:=false; rejected_cross boolean:=false; before_count bigint; begin
  select count(*) into before_count from public.household_relationships;
  begin perform public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000004','spouse_of','confirmed');
  exception when others then rejected_same:=sqlerrm like '%CRM_RELATION_SCOPE%' or sqlerrm like '%CRM_NOT_FOUND%'; end;
  begin perform public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000005','spouse_of','confirmed');
  exception when others then rejected_cross:=sqlerrm like '%CRM_RELATION_SCOPE%' or sqlerrm like '%CRM_NOT_FOUND%'; end;
  perform pg_temp.assert_true(rejected_same and rejected_cross,'cross-household and cross-workspace relations rejected');
  perform pg_temp.assert_true((select count(*) from public.household_relationships)=before_count,'rejected relations create no rows');
end $$;
select pg_temp.become_authenticated('e1100000-0000-4000-8000-000000000002');
do $$ declare rejected boolean:=false; begin
  begin perform public.save_household_relation('e1300000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000001','e1400000-0000-4000-8000-000000000002','spouse_of','confirmed');
  exception when others then rejected:=sqlerrm like '%CRM_FORBIDDEN%'; end;
  perform pg_temp.assert_true(rejected,'advisor relation write rejected');
end $$;
rollback;
```

- [ ] **Step 2: Run local security tests and confirm failure**

```powershell
npm.cmd run security:test:local
```

Expected: FAIL because new tables/functions are absent.

- [ ] **Step 3: Implement tables, constraints and pair transaction**

```sql
create table public.household_people (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  client_id uuid references public.clients(id),
  display_name text not null,
  birth_date date,
  gender text,
  record_kind text not null check (record_kind in ('client','external','pending')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, workspace_id),
  unique (id, household_id, workspace_id),
  unique (household_id, client_id)
);

alter table public.households add column head_person_id uuid;
alter table public.households add constraint households_head_person_same_household
  foreign key (head_person_id,id,workspace_id)
  references public.household_people(id,household_id,workspace_id);

create table public.household_relationships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  from_person_id uuid not null,
  to_person_id uuid not null,
  relation text not null check (relation in ('parent','child','spouse')),
  status text not null check (status in ('confirmed','pending')),
  pair_id uuid not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  check (from_person_id <> to_person_id)
);
create unique index household_relationships_active_direction_unique
  on public.household_relationships(household_id,from_person_id,to_person_id,relation)
  where archived_at is null;
create index household_relationships_pair_idx
  on public.household_relationships(workspace_id,household_id,pair_id)
  where archived_at is null;
```

`save_household_relation` locks both people, verifies they share `workspace_id` and `household_id`, checks owner role, uses a recursive CTE over active `parent` edges to reject cycles, creates one `pair_id`, then inserts `parent+child`, `child+parent`, or two `spouse` rows. `archive_household_relation` archives both rows sharing `pair_id` and writes the supplied reason to the audit event.

Add composite same-workspace foreign keys from `household_people.client_id` to `clients`, from each relationship person to `household_people`, and from `households.head_person_id` to a person in that exact household. `saveHousehold` must keep legacy `head_client_id` synchronized with the selected head person's `client_id`, or set it null for an external/pending head.

Enable RLS; grant SELECT to authenticated membership policies, grant no base-table mutation to authenticated, and grant only owner-checked RPC execution.

- [ ] **Step 4: Run schema, local matrix and dry run**

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
npx.cmd --yes supabase@latest db push --linked --dry-run
```

Expected: PASS; dry run includes migration `202608120002_household_family_tree.sql` after Wave 1 migration state.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/202608120002_household_family_tree.sql supabase/tests/0010_household_family_tree_test.sql scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1 scripts/run-staging-security-matrix.test.ps1
git commit -m "feat: add secure household relationship model"
```

---

### Task 3: Implement household repositories, service and routers

**Files:**
- Create: `server/repositories/contracts/householdRepository.ts`
- Create: `server/repositories/demo/householdRepository.ts`
- Create: `server/repositories/supabase/householdRepository.ts`
- Create: `server/repositories/householdRepository.contract.test.ts`
- Create: `server/services/householdService.ts`
- Create: `server/services/householdService.test.ts`
- Create: `server/routers/householdsRouter.ts`
- Create: `server/routers/householdPeopleRouter.ts`
- Create: `server/routers/householdRelationshipsRouter.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/routers.ts`
- Modify: `server/db.ts`

**Interfaces:**
- Consumes: Wave 1 repository context, `projectHouseholdTree`
- Produces: `households.list/get/create/update/archive`, `householdPeople.add/update/archive`, `householdRelationships.save/archive`

- [ ] **Step 1: Write failing adapter/service tests**

```ts
it("returns the same tree DTO from demo and Supabase adapters", async () => {
  const demoTree = await demo.getTree("1");
  const formalTree = await formal.getTree(formalHouseholdId);
  expect(householdTreeSchema.parse(demoTree).generations).toHaveLength(2);
  expect(householdTreeSchema.parse(formalTree).generations).toHaveLength(2);
  expect(demoTree.derivedRelations.map(item => item.relation)).toEqual(formalTree.derivedRelations.map(item => item.relation));
});

it("blocks a read-only advisor before invoking a write repository", async () => {
  const save = vi.fn();
  const advisorSession = { userId: "demo-advisor", workspaceId: "demo-workspace", role: "advisor" } as const;
  const command = { householdId: "1", fromPersonId: "p1", toPersonId: "p2", relation: "spouse_of", status: "confirmed" } as const;
  await expect(service.saveRelation(advisorSession, command, { save } as never)).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(save).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/householdRepository.contract.test.ts server/services/householdService.test.ts
```

Expected: FAIL because repository/service modules do not exist.

- [ ] **Step 3: Implement repositories and thin routers**

```ts
export interface HouseholdRepository {
  list(): Promise<HouseholdSummaryDto[]>;
  get(householdId: string): Promise<HouseholdDto>;
  getTree(householdId: string): Promise<HouseholdTreeDto>;
  saveHousehold(input: HouseholdSaveInput): Promise<HouseholdDto>;
  savePerson(input: HouseholdPersonSaveInput): Promise<HouseholdPersonDto>;
  saveRelation(input: HouseholdRelationCommand): Promise<HouseholdTreeDto>;
  archiveRelation(input: { householdId: string; pairId: string; reason: string }): Promise<HouseholdTreeDto>;
}
```

The Supabase adapter reads people/relations with workspace-scoped queries and calls the two RPCs for relationship writes. The demo adapter stores direct relation pairs and calls the same projector. Routers use `readProcedure` for queries and `ownerWriteProcedure` for mutations; remove the old `familyRelations` inline router and return a documented deprecation error for stale clients during one release.

- [ ] **Step 4: Run repository/service/router regression tests**

```powershell
npm.cmd test -- --run server/repositories/householdRepository.contract.test.ts server/services/householdService.test.ts server/_core/demoStore.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/repositories server/services/householdService.ts server/services/householdService.test.ts server/routers server/routers.ts server/db.ts
git commit -m "feat: expose household family tree API"
```

---

### Task 4: Build the traditional generation-tree experience

**Files:**
- Create: `client/src/features/households/HouseholdEditor.tsx`
- Create: `client/src/features/households/HouseholdPeoplePanel.tsx`
- Create: `client/src/features/households/HouseholdRelationDialog.tsx`
- Create: `client/src/features/households/HouseholdFamilyTree.tsx`
- Create: `client/src/features/households/HouseholdFamilyTree.test.tsx`
- Create: `client/src/features/households/treeLayout.ts`
- Create: `client/src/features/households/treeLayout.test.ts`
- Modify: `client/src/pages/HouseholdsPage.tsx`
- Modify: `client/src/pages/ClientDetailPage.tsx`

**Interfaces:**
- Consumes: household tRPC modules and `HouseholdTreeDto`
- Produces: list/detail/edit/tree UI and Client 360 household tab

- [ ] **Step 1: Write failing layout and markup tests**

```ts
const syntheticTree: HouseholdTreeDto = {
  people: [
    { id: "spouseA", householdId: "h1", displayName: "夫", recordKind: "external", birthDate: "1985-01-01", archivedAt: null },
    { id: "spouseB", householdId: "h1", displayName: "妻", recordKind: "external", birthDate: "1987-01-01", archivedAt: null },
    { id: "child", householdId: "h1", displayName: "子", recordKind: "external", birthDate: "2015-01-01", archivedAt: null },
  ],
  generations: [
    { level: 0, people: [
      { id: "spouseA", householdId: "h1", displayName: "夫", recordKind: "external", birthDate: "1985-01-01", archivedAt: null },
      { id: "spouseB", householdId: "h1", displayName: "妻", recordKind: "external", birthDate: "1987-01-01", archivedAt: null },
    ] },
    { level: 1, people: [{ id: "child", householdId: "h1", displayName: "子", recordKind: "external", birthDate: "2015-01-01", archivedAt: null }] },
  ],
  connectors: [
    { fromPersonId: "spouseA", toPersonId: "spouseB", kind: "spouse" },
    { fromPersonId: "spouseA", toPersonId: "child", kind: "parent" },
  ],
  derivedRelations: [],
};

it("keeps parents above children and spouses on one row", () => {
  const layout = layoutTree(syntheticTree, { width: 960 });
  expect(layout.node("spouseA").y).toBeLessThan(layout.node("child").y);
  expect(layout.node("spouseA").y).toBe(layout.node("spouseB").y);
});
```

```tsx
it("renders a keyboard reachable node for every person", () => {
  const markup = renderToStaticMarkup(<HouseholdFamilyTree tree={syntheticTree} onSelect={() => undefined} />);
  expect(markup.match(/data-tree-person=/g)).toHaveLength(syntheticTree.people.length);
  expect(markup).toContain('aria-label="家族樹"');
});
```

- [ ] **Step 2: Run UI tests and confirm failure**

```powershell
npm.cmd test -- --run client/src/features/households/treeLayout.test.ts client/src/features/households/HouseholdFamilyTree.test.tsx
```

Expected: FAIL because feature files do not exist.

- [ ] **Step 3: Implement responsive tree and editing flows**

```ts
export function layoutTree(tree: HouseholdTreeDto, viewport: { width: number }) {
  const nodeWidth = viewport.width < 640 ? 152 : 184;
  const rowGap = viewport.width < 640 ? 88 : 112;
  return positionGenerationRows(tree.generations, { nodeWidth, rowGap, clusterGap: 32 });
}
```

Use semantic buttons for people, an SVG layer with `aria-hidden=true` for connectors, CSS Grid for generation rows, and a horizontal scroll container only when the calculated minimum width exceeds the viewport. Provide a compact relationship list below the visual tree for screen readers and narrow devices.

`HouseholdsPage.tsx` becomes route composition: household selector, summary, people panel, tree, pending relationships and action menu. Client 360's household tab reuses the same tree component with the selected client emphasized.

- [ ] **Step 4: Run UI, type and full Wave 2 gate**

```powershell
npm.cmd test -- --run client/src/features/households/treeLayout.test.ts client/src/features/households/HouseholdFamilyTree.test.tsx
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add client/src/features/households client/src/pages/HouseholdsPage.tsx client/src/pages/ClientDetailPage.tsx
git commit -m "feat: add traditional household family tree"
```

## Wave 2 Acceptance

- Every household has one tree and every person belongs to that household.
- Parent/child and spouse reverse pairs are written atomically.
- Self, duplicate, cross-household/workspace and cyclic ancestry commands fail.
- Sibling, grandparent and grandchild labels are derived, not stored.
- Pending relationships are visually distinct.
- Traditional generation layout works on desktop and has a readable mobile fallback.
- Owner can mutate; all other current roles are read-only.
