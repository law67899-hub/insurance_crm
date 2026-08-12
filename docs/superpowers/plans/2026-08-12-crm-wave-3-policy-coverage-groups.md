# CRM Wave 3 Policy Coverage Groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver policy-group creation and presentation with one main coverage, optional riders, locked insurer/proposer/policy number, coverage-specific insured parties and explicit rider overrides.

**Architecture:** `policies` is the group/shared record, `policy_coverages` is the normalized main/rider tree, and `policy_parties` stores proposer/insured/beneficiary roles. One owner-gated RPC writes the complete aggregate transactionally. The demo adapter maps existing `additionalCoverages` JSON into the same normalized DTO without changing the formal schema to JSON.

**Tech Stack:** TypeScript, Zod, tRPC, React, Vitest, Supabase PostgreSQL/RPC with transaction-safe SQL assertions.

## Global Constraints

- Wave 1 repository/session contracts are required.
- Every policy group has exactly one main coverage; every rider points to that main coverage.
- Insurer, proposer and policy number are group-locked and cannot be overridden by a rider.
- Product, insured party, sum assured/plan and premium are coverage-specific.
- Riders may explicitly override only issue/effective date, term, payment term and payment frequency.
- Policy numbers and external party names remain encrypted; logs and errors contain no plaintext.
- No automatic policy/customer code rule is added.

---

### Task 1: Define aggregate contracts and inheritance rules

**Files:**
- Create: `shared/crm/policies.ts`
- Modify: `shared/crm/index.ts`
- Create: `server/domain/policyGroup.ts`
- Create: `server/domain/policyGroup.test.ts`

**Interfaces:**
- Consumes: shared common schemas
- Produces: `PolicyGroupDto`, `PolicyCoverageDto`, `PolicyBeneficiaryDto`, `PolicyGroupSaveInput`, `resolveCoverageInheritance(group)`

- [ ] **Step 1: Write failing inheritance tests**

```ts
const mainCoverage = {
  clientKey: "00000000-0000-4000-8000-000000000101", kind: "main" as const,
  productCode: null, productName: "Synthetic Main", insuredParty: { kind: "client" as const, clientId: "client-1" },
  issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "20", paymentTermYears: "10",
  paymentFrequency: "annual", sumAssured: "1000000.00", planName: null, premium: "12000.00", overrideFields: [],
};
const inheritedRider = {
  clientKey: "00000000-0000-4000-8000-000000000102", kind: "rider" as const,
  productCode: null, productName: "Synthetic Rider", insuredParty: { kind: "client" as const, clientId: "client-1" },
  issueDate: null, effectiveDate: null, termYears: null, paymentTermYears: null,
  paymentFrequency: null, sumAssured: "100000.00", planName: null, premium: "1200.00", overrideFields: [],
};
const group = { mainCoverage, riders: [inheritedRider] };

it("inherits dates and payment settings but never insurer or proposer at rider level", () => {
  const resolved = resolveCoverageInheritance(group);
  expect(resolved.riders[0]).toMatchObject({ issueDate: resolved.mainCoverage.issueDate, paymentFrequency: resolved.mainCoverage.paymentFrequency });
  expect(resolved.riders[0]).not.toHaveProperty("insurerId");
  expect(resolved.riders[0]).not.toHaveProperty("proposer");
});

it("retains an explicitly overridden rider effective date", () => {
  const resolved = resolveCoverageInheritance({ ...group, riders: [{ ...inheritedRider, effectiveDate: "2026-09-01", overrideFields: ["effectiveDate" as const] }] });
  expect(resolved.riders[0].effectiveDate).toBe("2026-09-01");
});
```

- [ ] **Step 2: Run and confirm missing-module failure**

```powershell
npm.cmd test -- --run server/domain/policyGroup.test.ts
```

Expected: FAIL because policy contracts/domain do not exist.

- [ ] **Step 3: Implement schemas and pure resolver**

```ts
export const policyOverrideFieldSchema = z.enum(["issueDate", "effectiveDate", "termYears", "paymentTermYears", "paymentFrequency"]);
export const policyProposerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("client"), clientId: crmIdSchema }),
  z.object({ kind: z.literal("organization"), organizationId: crmIdSchema }),
]);
export const policyPartyTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("client"), clientId: crmIdSchema }),
  z.object({ kind: z.literal("organization"), organizationId: crmIdSchema }),
  z.object({ kind: z.literal("external"), externalName: z.string().trim().min(1) }),
]);
export const policyBeneficiaryInputSchema = z.object({
  id: crmIdSchema.optional(),
  coverageKey: z.string().uuid(),
  role: z.enum(["death_beneficiary", "maturity_beneficiary", "living_beneficiary"]),
  target: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("client"), clientId: crmIdSchema }),
    z.object({ kind: z.literal("external"), externalName: z.string().trim().min(1) }),
  ]),
  order: z.number().int().min(1).nullable(),
  sharePercent: moneySchema.nullable(),
});
export const policyCoverageInputSchema = z.object({
  id: crmIdSchema.optional(),
  clientKey: z.string().uuid(),
  kind: z.enum(["main", "rider"]),
  productCode: z.string().nullable(),
  productName: z.string().min(1),
  insuredParty: policyPartyTargetSchema,
  issueDate: isoDateSchema.nullable(),
  effectiveDate: isoDateSchema.nullable(),
  termYears: moneySchema.nullable(),
  paymentTermYears: moneySchema.nullable(),
  paymentFrequency: z.string().nullable(),
  sumAssured: moneySchema.nullable(),
  planName: z.string().nullable(),
  premium: moneySchema.nullable(),
  overrideFields: z.array(policyOverrideFieldSchema),
});

export const policyGroupSaveSchema = z.object({
  id: crmIdSchema.optional(), expectedUpdatedAt: isoDateTimeSchema.optional(), insurerId: crmIdSchema,
  proposer: policyProposerSchema, policyKind: z.enum(["life","group_life","property","other_life","other_property","manual_note"]), policyNumber: z.string().nullable(), currency: z.literal("TWD"),
  mainCoverage: policyCoverageInputSchema.extend({ kind: z.literal("main") }),
  riders: z.array(policyCoverageInputSchema.extend({ kind: z.literal("rider") })),
  beneficiaries: z.array(policyBeneficiaryInputSchema),
}).superRefine((group, context) => validateBeneficiarySharesAndOrder(group.beneficiaries, context));

export type PolicyGroupSaveInput = z.infer<typeof policyGroupSaveSchema>;
export const policyCoverageDtoSchema = policyCoverageInputSchema.extend({ id: crmIdSchema, parentCoverageId: crmIdSchema.nullable() }).strict();
export type PolicyCoverageDto = z.infer<typeof policyCoverageDtoSchema>;
export const policyBeneficiaryDtoSchema = policyBeneficiaryInputSchema.omit({ coverageKey: true }).extend({ id: crmIdSchema, coverageId: crmIdSchema }).strict();
export type PolicyBeneficiaryDto = z.infer<typeof policyBeneficiaryDtoSchema>;
export const policyGroupDtoSchema = z.object({
  id: crmIdSchema, insurerId: crmIdSchema, insurerName: z.string(), proposer: policyProposerSchema,
  policyKind: z.enum(["life","group_life","property","other_life","other_property","manual_note"]),
  policyNumber: z.string().nullable(), currency: z.literal("TWD"), updatedAt: isoDateTimeSchema,
  mainCoverage: policyCoverageDtoSchema.extend({ kind: z.literal("main") }),
  riders: z.array(policyCoverageDtoSchema.extend({ kind: z.literal("rider") })),
  beneficiaries: z.array(policyBeneficiaryDtoSchema),
}).strict();
export type PolicyGroupDto = z.infer<typeof policyGroupDtoSchema>;
```

`resolveCoverageInheritance` copies only the five allowed fields from the main coverage when the rider's `overrideFields` does not contain that field. It returns new objects and never mutates input. `validateBeneficiarySharesAndOrder` groups beneficiaries by `coverageKey` and role, verifies every key belongs to the submitted main/rider array, rejects duplicate non-null orders, and rejects a sum of `sharePercent` greater than 100.00. The RPC uses `clientKey` to map new coverages to inserted UUIDs without treating a browser key as a database ID.

- [ ] **Step 4: Run domain and type tests**

```powershell
npm.cmd test -- --run server/domain/policyGroup.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add shared/crm/policies.ts shared/crm/index.ts server/domain/policyGroup.ts server/domain/policyGroup.test.ts
git commit -m "feat: define policy group contracts"
```

---

### Task 2: Add aggregate fields and owner-gated policy transaction

**Files:**
- Create: `supabase/migrations/202608120003_policy_coverage_groups.sql`
- Create: `supabase/tests/0011_policy_coverage_groups_test.sql`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`
- Modify: `scripts/run-staging-security-matrix.test.ps1`

**Interfaces:**
- Consumes: `policies`, `policy_coverages`, `policy_parties`, role helpers, encryption envelopes
- Produces: new coverage override columns and `public.save_policy_group(jsonb, timestamptz)`

- [ ] **Step 1: Write failing policy security assertions**

```sql
begin;
create or replace function pg_temp.assert_true(condition boolean,message text)
returns void language plpgsql as $$ begin if condition is not true then raise exception 'ASSERTION FAILED: %',message; end if; end; $$;
create or replace function pg_temp.become_authenticated(user_id uuid)
returns void language plpgsql as $$ begin perform set_config('request.jwt.claims',json_build_object('sub',user_id,'role','authenticated')::text,true); end; $$;

select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='policy_coverages' and column_name='effective_date'),'coverage effective date exists');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='policy_coverages' and column_name='payment_term_years'),'coverage payment term exists');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='policy_coverages' and column_name='payment_frequency'),'coverage payment frequency exists');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='policy_coverages' and column_name='override_fields'),'explicit override list exists');
select pg_temp.assert_true(to_regprocedure('public.save_policy_group(jsonb,timestamp with time zone)') is not null, 'policy aggregate RPC exists');

insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at) values
('d1100000-0000-4000-8000-000000000001','authenticated','authenticated','wave3-owner@example.invalid','',now(),now()),
('d1100000-0000-4000-8000-000000000002','authenticated','authenticated','wave3-advisor@example.invalid','',now(),now())
on conflict(id) do nothing;
insert into public.workspaces(id,name) values
('d1200000-0000-4000-8000-000000000001','Synthetic Wave3'),
('d1200000-0000-4000-8000-000000000002','Synthetic Other Workspace')
on conflict(id) do nothing;
insert into public.workspace_members(workspace_id,user_id,role) values
('d1200000-0000-4000-8000-000000000001','d1100000-0000-4000-8000-000000000001','owner'),
('d1200000-0000-4000-8000-000000000001','d1100000-0000-4000-8000-000000000002','advisor')
on conflict(workspace_id,user_id) do nothing;
insert into public.insurers(id,workspace_id,name) values
('d1300000-0000-4000-8000-000000000001','d1200000-0000-4000-8000-000000000001','Synthetic Insurer'),
('d1300000-0000-4000-8000-000000000002','d1200000-0000-4000-8000-000000000002','Synthetic Other Insurer');
insert into public.clients(id,workspace_id,client_code,status,full_name) values
('d1400000-0000-4000-8000-000000000001','d1200000-0000-4000-8000-000000000001','W3-SYN-1','active','Synthetic Policy Client');

set local role authenticated;
select pg_temp.become_authenticated('d1100000-0000-4000-8000-000000000001');
do $$
declare rejected boolean := false;
begin
  begin
    perform public.save_policy_group(
      jsonb_build_object(
        'insurerId','d3000000-0000-4000-8000-000000000001',
        'proposer',jsonb_build_object('kind','client','clientId','d4000000-0000-4000-8000-000000000001'),
        'mainCoverage',jsonb_build_object('clientKey','d1500000-0000-4000-8000-000000000001','kind','main','productName','Synthetic Main','insuredParty',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001')),
        'riders',jsonb_build_array(jsonb_build_object('clientKey','d1500000-0000-4000-8000-000000000002','kind','rider','productName','Synthetic Rider','insuredParty',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),'insurerId','d1300000-0000-4000-8000-000000000001')),
        'beneficiaries','[]'::jsonb
      ), null
    );
  exception when others then rejected := sqlerrm like '%CRM_POLICY_LOCKED_FIELD%';
  end;
  perform pg_temp.assert_true(rejected, 'locked rider field rejected');
end;
$$;

create temporary table captured_policy(id uuid) on commit drop;
insert into captured_policy(id) select public.save_policy_group(
  jsonb_build_object(
    'insurerId','d1300000-0000-4000-8000-000000000001','policyKind','life','currency','TWD',
    'proposer',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),
    'mainCoverage',jsonb_build_object('clientKey','d1500000-0000-4000-8000-000000000001','kind','main','productName','Synthetic Main','insuredParty',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),'premium','12000.00','overrideFields','[]'::jsonb),
    'riders',jsonb_build_array(jsonb_build_object('clientKey','d1500000-0000-4000-8000-000000000002','kind','rider','productName','Synthetic Rider','insuredParty',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),'premium','1200.00','overrideFields','[]'::jsonb)),
    'beneficiaries',jsonb_build_array(jsonb_build_object('coverageKey','d1500000-0000-4000-8000-000000000001','role','death_beneficiary','target',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),'order',1,'sharePercent','100.00'))
  ),null
);
select pg_temp.assert_true((select count(*) from public.policy_coverages where policy_id=(select id from captured_policy) and coverage_kind='main' and archived_at is null)=1,'exactly one active main coverage');
select pg_temp.assert_true((select count(*) from public.policy_coverages where policy_id=(select id from captured_policy) and coverage_kind='rider' and archived_at is null)=1,'one active rider stored');
select pg_temp.assert_true((select count(*) from public.policy_parties where policy_id=(select id from captured_policy) and role='death_beneficiary' and archived_at is null)=1,'active beneficiary stored');

do $$ declare rejected boolean:=false; begin
  begin perform public.save_policy_group(jsonb_build_object('insurerId','d1300000-0000-4000-8000-000000000002','proposer',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),'mainCoverage',jsonb_build_object('clientKey','d1500000-0000-4000-8000-000000000001','kind','main','productName','Cross Workspace','insuredParty',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001')),'riders','[]'::jsonb,'beneficiaries','[]'::jsonb),null);
  exception when others then rejected:=sqlerrm like '%CRM_NOT_FOUND%' or sqlerrm like '%CRM_POLICY_SCOPE%'; end;
  perform pg_temp.assert_true(rejected,'cross-workspace insurer rejected');
end $$;

select pg_temp.become_authenticated('d1100000-0000-4000-8000-000000000002');
do $$ declare rejected boolean:=false; begin
  begin perform public.save_policy_group(jsonb_build_object('insurerId','d1300000-0000-4000-8000-000000000001','proposer',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001'),'mainCoverage',jsonb_build_object('clientKey','d1500000-0000-4000-8000-000000000001','kind','main','productName','Advisor Blocked','insuredParty',jsonb_build_object('kind','client','clientId','d1400000-0000-4000-8000-000000000001')),'riders','[]'::jsonb,'beneficiaries','[]'::jsonb),null);
  exception when others then rejected:=sqlerrm like '%CRM_FORBIDDEN%'; end;
  perform pg_temp.assert_true(rejected,'advisor policy write rejected');
end $$;
rollback;
```

- [ ] **Step 2: Run local security matrix and confirm failure**

```powershell
npm.cmd run security:test:local
```

Expected: FAIL on missing columns/RPC.

- [ ] **Step 3: Implement migration and aggregate RPC**

```sql
alter table public.policy_coverages
  add column effective_date date,
  add column payment_term_years numeric(6,2),
  add column payment_frequency text,
  add column archived_at timestamptz,
  add column override_fields text[] not null default '{}',
  add constraint policy_coverage_override_fields_valid check (
    override_fields <@ array['issueDate','effectiveDate','termYears','paymentTermYears','paymentFrequency']::text[]
  );
alter table public.policy_parties add column archived_at timestamptz;
create unique index policy_coverages_one_active_main
  on public.policy_coverages(policy_id)
  where coverage_kind='main' and archived_at is null;
```

The RPC parses one `mainCoverage`, a `riders` array and a `beneficiaries` array; rejects rider keys `insurerId`, `proposer`, `proposerId`, `organizationId` or `policyNumber`; and derives the current workspace from `private.current_workspace_id()`. It verifies every referenced insurer, client and organization—including each coverage's insured-party target—belongs to that workspace. The adapter must protect the policy number and every external insured/beneficiary name before the call; the RPC never encrypts and rejects plaintext `policyNumber` or `externalName` keys. It inserts/updates the policy, replaces the active group-level policyholder party, upserts exactly one active main coverage, upserts riders with `parent_coverage_id=main_id`, upserts coverage-level insured parties and protected beneficiary parties, sets `archived_at=statement_timestamp()` on removed riders/parties, preserves `created_at`, validates beneficiary order/share totals, and compares `p_expected_updated_at` under a row lock. The partial unique index prevents even privileged direct writes from creating a second active main.

Use security invoker, revoke base-table mutation from authenticated roles, and grant RPC execute only after the function verifies `owner`.

- [ ] **Step 4: Run schema/security/dry-run gates**

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
npx.cmd --yes supabase@latest db push --linked --dry-run
```

Expected: PASS; dry run lists `202608120003_policy_coverage_groups.sql` after prior wave state.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/202608120003_policy_coverage_groups.sql supabase/tests/0011_policy_coverage_groups_test.sql scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1 scripts/run-staging-security-matrix.test.ps1
git commit -m "feat: add transactional policy coverage groups"
```

---

### Task 3: Implement policy repositories, service and router

**Files:**
- Create: `server/repositories/contracts/policyRepository.ts`
- Create: `server/repositories/demo/policyRepository.ts`
- Create: `server/repositories/supabase/policyRepository.ts`
- Create: `server/repositories/policyRepository.contract.test.ts`
- Create: `server/services/policyService.ts`
- Create: `server/services/policyService.test.ts`
- Create: `server/routers/policiesRouter.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/routers.ts`
- Modify: `server/db.ts`
- Modify: `server/_core/demoStore.ts`

**Interfaces:**
- Consumes: policy contracts, inheritance resolver, field protection
- Produces: `policies.list/listByClient/get/save/archive`

- [ ] **Step 1: Write failing adapter/service tests**

```ts
it("maps demo additionalCoverages to normalized riders", async () => {
  const group = await demoRepository.get("1");
  expect(group.mainCoverage.kind).toBe("main");
  expect(group.riders.every(rider => rider.kind === "rider")).toBe(true);
});

it("sends one encrypted aggregate RPC request", async () => {
  const syntheticGroupInput = policyGroupSaveSchema.parse({
    insurerId: "insurer-1", proposer: { kind: "client", clientId: "client-1" }, policyKind: "life",
    policyNumber: "SYNTHETIC-POLICY-NUMBER", currency: "TWD",
    mainCoverage: { clientKey: "00000000-0000-4000-8000-000000000401", kind: "main", productCode: null, productName: "Synthetic Main", insuredParty: { kind: "client", clientId: "client-1" }, issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "20", paymentTermYears: "10", paymentFrequency: "annual", sumAssured: "1000000.00", planName: null, premium: "12000.00", overrideFields: [] },
    riders: [], beneficiaries: [{ coverageKey: "00000000-0000-4000-8000-000000000401", role: "death_beneficiary", target: { kind: "external", externalName: "SYNTHETIC EXTERNAL BENEFICIARY" }, order: 1, sharePercent: "100.00" }],
  });
  await formalRepository.save(syntheticGroupInput);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(String(fetchMock.mock.calls[0][0])).toContain("/rpc/save_policy_group");
  expect(String(fetchMock.mock.calls[0][1]?.body)).not.toContain("SYNTHETIC-POLICY-NUMBER");
  expect(String(fetchMock.mock.calls[0][1]?.body)).not.toContain("SYNTHETIC EXTERNAL BENEFICIARY");
});
```

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/policyRepository.contract.test.ts server/services/policyService.test.ts
```

Expected: FAIL because repositories/service are absent.

- [ ] **Step 3: Implement adapters, service and thin router**

```ts
export interface PolicyRepository {
  list(input: { clientId?: string; search?: string }): Promise<PolicyGroupSummaryDto[]>;
  get(policyId: string): Promise<PolicyGroupDto>;
  save(input: PolicyGroupSaveInput): Promise<PolicyGroupDto>;
  archive(policyId: string, expectedUpdatedAt: string, reason: string): Promise<void>;
}
```

The Supabase adapter reads policy, coverages and parties in bounded parallel queries, normalizes decimal values to strings, decrypts only fields authorized for the current owner session, and sends the protected aggregate to one RPC call. The service resolves inheritance before validation and rejects non-owner mutations. Replace the inline policies router with `policiesRouter`.

- [ ] **Step 4: Run adapter, encryption and regression tests**

```powershell
npm.cmd test -- --run server/repositories/policyRepository.contract.test.ts server/services/policyService.test.ts server/_core/fieldProtection.test.ts server/_core/demoStore.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/repositories server/services/policyService.ts server/services/policyService.test.ts server/routers/policiesRouter.ts server/routers.ts server/db.ts server/_core/demoStore.ts
git commit -m "feat: expose policy coverage group API"
```

---

### Task 4: Build the three-step policy group editor

**Files:**
- Create: `client/src/features/policies/PolicyGroupWizard.tsx`
- Create: `client/src/features/policies/PolicyGroupFields.tsx`
- Create: `client/src/features/policies/MainCoverageFields.tsx`
- Create: `client/src/features/policies/RiderFields.tsx`
- Create: `client/src/features/policies/policyGroupForm.ts`
- Create: `client/src/features/policies/policyGroupForm.test.ts`
- Modify: `client/src/pages/PoliciesPage.tsx`

**Interfaces:**
- Consumes: policy tRPC router and `PolicyGroupSaveInput`
- Produces: create/edit wizard with validation and unsaved-change protection

- [ ] **Step 1: Write failing form-state tests**

```ts
it("locks insurer and proposer after entering the main-coverage step", () => {
  const initialPolicyForm = createEmptyPolicyForm();
  const validGroupFields = { insurerId: "insurer-1", proposer: { kind: "client" as const, clientId: "client-1" }, policyKind: "life" as const, policyNumber: null, currency: "TWD" as const };
  const state = reducePolicyForm(initialPolicyForm, { type: "NEXT_FROM_GROUP", group: validGroupFields });
  expect(state.lockedFields).toEqual(["insurerId", "proposer", "policyNumber"]);
});

it("adds a rider with inherited values and no overrides", () => {
  const mainCoverage = { clientKey: "00000000-0000-4000-8000-000000000201", kind: "main" as const, productCode: null, productName: "Synthetic Main", insuredParty: { kind: "client" as const, clientId: "client-1" }, issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "20", paymentTermYears: "10", paymentFrequency: "annual", sumAssured: "1000000.00", planName: null, premium: "12000.00", overrideFields: [] };
  const mainCompleteState = reducePolicyForm(createEmptyPolicyForm(), { type: "SET_MAIN", coverage: mainCoverage });
  const state = reducePolicyForm(mainCompleteState, { type: "ADD_RIDER" });
  expect(state.riders[0]).toMatchObject({ overrideFields: [], effectiveDate: state.mainCoverage.effectiveDate });
});
```

- [ ] **Step 2: Run form tests and confirm failure**

```powershell
npm.cmd test -- --run client/src/features/policies/policyGroupForm.test.ts
```

Expected: FAIL because form reducer/components do not exist.

- [ ] **Step 3: Implement wizard and validation flow**

The wizard has three labeled steps: `基本資料`, `主約`, `附約`. Step 1 locks insurer/proposer/policy number in later steps. Step 2 contains insured and beneficiary sections for the main coverage. Step 3 begins with “沒有附約” and an explicit add button; each rider is a card with insured/product/amount/premium, optional beneficiary rows and toggles for the five overrideable fields. Beneficiary rows support death, maturity and living roles, client/external targets, order and percentage; the UI shows a running percentage total per role/coverage and blocks totals above 100.00. A summary panel shows inherited versus overridden values before save.

```ts
export function createEmptyPolicyForm(): PolicyGroupFormState {
  return { step: "group", group: null, mainCoverage: null, riders: [], beneficiaries: [], lockedFields: [] };
}

export function createInheritedRider(main: PolicyCoverageInput): PolicyCoverageInput {
  return { ...main, id: undefined, clientKey: crypto.randomUUID(), kind: "rider", productCode: null, productName: "", sumAssured: null, planName: null, premium: null, overrideFields: [] };
}

export function reducePolicyForm(state: PolicyGroupFormState, action: PolicyGroupFormAction): PolicyGroupFormState {
  switch (action.type) {
    case "NEXT_FROM_GROUP": return { ...state, step: "main", group: action.group, lockedFields: ["insurerId", "proposer", "policyNumber"] };
    case "SET_MAIN": return { ...state, step: "riders", mainCoverage: action.coverage };
    case "ADD_RIDER": return { ...state, riders: [...state.riders, createInheritedRider(state.mainCoverage)] };
    case "SET_RIDER_OVERRIDE": return applyRiderOverride(state, action.index, action.field, action.enabled);
    case "REMOVE_RIDER": return { ...state, riders: state.riders.filter((_, index) => index !== action.index) };
    default: return state;
  }
}
```

Use server-returned errors to keep the form open. A 409 shows a reload/compare action; 422 focuses the first invalid field; 403 disables save and states the role restriction.

- [ ] **Step 4: Run form and type tests**

```powershell
npm.cmd test -- --run client/src/features/policies/policyGroupForm.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add client/src/features/policies client/src/pages/PoliciesPage.tsx
git commit -m "feat: add policy group creation wizard"
```

---

### Task 5: Present expandable main/rider groups everywhere

**Files:**
- Create: `client/src/features/policies/PolicyGroupCard.tsx`
- Create: `client/src/features/policies/PolicyCoverageTable.tsx`
- Create: `client/src/features/policies/PolicyGroupCard.test.tsx`
- Modify: `client/src/pages/PoliciesPage.tsx`
- Modify: `client/src/pages/ClientDetailPage.tsx`

**Interfaces:**
- Consumes: `PolicyGroupDto`
- Produces: responsive expandable policy group UI reused by policy list and Client 360

- [ ] **Step 1: Write failing SSR markup test**

```tsx
it("renders one group header and a collapsed rider disclosure", () => {
  const syntheticGroup = policyGroupDtoSchema.parse({
    id: "policy-1", insurerId: "insurer-1", insurerName: "Synthetic Insurer",
    proposer: { kind: "client", clientId: "client-1" }, policyKind: "life", policyNumber: "SYN-MASKED", currency: "TWD", updatedAt: "2026-08-12T00:00:00.000Z",
    mainCoverage: { id: "coverage-main", clientKey: "00000000-0000-4000-8000-000000000301", parentCoverageId: null, kind: "main", productCode: null, productName: "Synthetic Main", insuredParty: { kind: "client", clientId: "client-1" }, issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "20", paymentTermYears: "10", paymentFrequency: "annual", sumAssured: "1000000.00", planName: null, premium: "12000.00", overrideFields: [] },
    riders: [{ id: "coverage-rider", clientKey: "00000000-0000-4000-8000-000000000302", parentCoverageId: "coverage-main", kind: "rider", productCode: null, productName: "Synthetic Rider", insuredParty: { kind: "client", clientId: "client-1" }, issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "20", paymentTermYears: "10", paymentFrequency: "annual", sumAssured: "100000.00", planName: null, premium: "1200.00", overrideFields: [] }],
    beneficiaries: [],
  });
  const markup = renderToStaticMarkup(<PolicyGroupCard group={syntheticGroup} />);
  expect(markup).toContain("主約");
  expect(markup).toContain(`附約 ${syntheticGroup.riders.length} 筆`);
  expect(markup).toContain("aria-expanded");
  expect(markup.match(/data-policy-group=/g)).toHaveLength(1);
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run client/src/features/policies/PolicyGroupCard.test.tsx
```

Expected: FAIL because `PolicyGroupCard` is absent.

- [ ] **Step 3: Implement expandable cards/tables**

Desktop uses a compact group header and coverage table; mobile uses stacked coverage cards. The main coverage stays visible. Riders are inside a keyboard-operable disclosure and show an “例外” badge beside each overridden field. Archive lives in an action menu with a dialog that names the main coverage and rider count.

- [ ] **Step 4: Run UI and full Wave 3 gate**

```powershell
npm.cmd test -- --run client/src/features/policies/PolicyGroupCard.test.tsx client/src/features/policies/policyGroupForm.test.ts
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add client/src/features/policies client/src/pages/PoliciesPage.tsx client/src/pages/ClientDetailPage.tsx
git commit -m "feat: present expandable policy coverage groups"
```

## Wave 3 Acceptance

- One aggregate save creates/updates group, main, riders and parties atomically.
- Insurer/proposer/policy number are never rider-editable.
- Different insured parties and allowed explicit overrides are preserved.
- Death, maturity and living beneficiary roles preserve client/external targets, order and share without exposing external names.
- Demo JSON and formal normalized rows produce one DTO.
- Main coverage is always visible; riders are expandable and mobile readable.
- Owner writes succeed; other current roles remain read-only.
