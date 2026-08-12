# CRM Wave 1 Client 360 and Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish the provider-neutral CRM foundation and deliver owner-write/read-only-role Client 360 plus a data-backed dashboard through the formal Supabase path.

**Architecture:** Shared Zod contracts define one string-ID/ISO-date/decimal-money API. A validated `CrmSession` resolves one workspace membership, a fail-closed repository factory selects demo or Supabase adapters, and thin tRPC routers call domain services. Existing monolith helpers remain only as temporary delegates until later waves migrate their domains.

**Tech Stack:** TypeScript, Zod, tRPC, React, Vitest, Supabase PostgREST/RPC, PostgreSQL transaction-safe SQL assertions.

## Global Constraints

- Follow the program constraints in `2026-08-12-core-operational-crm-program-implementation.md`.
- Do not change household, policy, reminder, schedule, claim, organization or settings behavior in this wave.
- Client code generation is deferred: existing `client_code` values are preserved, new formal rows may keep it null, and no temporary business code is invented.
- `personalTotalAssets` is server/database-derived from active asset rows; clients cannot submit it.
- Identity, banking, asset institution/address/loan and visit-detail plaintext never enters logs or ordinary table writes.

---

### Task 1: Add provider-neutral common and Client 360 contracts

**Files:**
- Create: `shared/crm/common.ts`
- Create: `shared/crm/client360.ts`
- Create: `shared/crm/index.ts`
- Modify: `shared/types.ts`
- Test: `server/contracts/client360.contract.test.ts`

**Interfaces:**
- Consumes: Zod 4
- Produces: `CrmId`, `CrmRole`, `client360Schema`, `client360UpdateSchema`, `clientListQuerySchema`, `interactionCreateSchema`

- [ ] **Step 1: Write the failing contract test**

```ts
import { describe, expect, it } from "vitest";
import { client360UpdateSchema, moneySchema } from "@shared/crm";

describe("Client 360 contracts", () => {
  it("accepts decimal money and excludes derived personal total", () => {
    expect(moneySchema.parse("1200000.00")).toBe("1200000.00");
    const parsed = client360UpdateSchema.parse({
      expectedUpdatedAt: "2026-08-12T00:00:00.000Z",
      client: { name: "合成客戶", birthDate: "1990-01-02" },
      financialProfile: { annualWorkIncome: "1200000.00" },
      addresses: [],
      assets: [],
    });
    expect(parsed.financialProfile).not.toHaveProperty("personalTotalAssets");
  });

  it("rejects ROC display dates at the API boundary", () => {
    expect(() => client360UpdateSchema.parse({
      client: { name: "合成客戶", birthDate: "079/01/02" },
      addresses: [], assets: [],
    })).toThrow();
  });
});
```

- [ ] **Step 2: Run the test and confirm the missing-module failure**

```powershell
npm.cmd test -- --run server/contracts/client360.contract.test.ts
```

Expected: FAIL because `@shared/crm` does not exist.

- [ ] **Step 3: Implement the contracts**

```ts
// shared/crm/common.ts
import { z } from "zod";

export const crmIdSchema = z.string().min(1);
export type CrmId = z.infer<typeof crmIdSchema>;
export const crmRoleSchema = z.enum(["owner", "admin", "advisor", "read_only", "ai_service"]);
export type CrmRole = z.infer<typeof crmRoleSchema>;
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const isoDateTimeSchema = z.string().datetime({ offset: true });
export const moneySchema = z.string().regex(/^\d+(\.\d{1,2})?$/);
export const writeRoleSchema = z.literal("owner");
```

`CrmSession` is deliberately server-only and must not be exported from `shared/` because it can carry the request JWT used by the formal adapter.

```ts
// shared/crm/client360.ts
import { z } from "zod";
import { crmIdSchema, isoDateSchema, isoDateTimeSchema, moneySchema } from "./common";

export const clientCoreSchema = z.object({
  id: crmIdSchema,
  clientCode: z.string().nullable(),
  status: z.enum(["prospect", "active", "paused", "archived", "pending_deletion"]),
  name: z.string().trim().min(1),
  identityNumber: z.string().nullable(),
  gender: z.string().nullable(),
  birthDate: isoDateSchema.nullable(),
  mobilePhone: z.string().nullable(),
  homePhone: z.string().nullable(),
  companyPhone: z.string().nullable(),
  companyExtension: z.string().nullable(),
  email: z.string().email().nullable(),
  education: z.string().nullable(),
  occupationCode: z.string().nullable(),
  occupationName: z.string().nullable(),
  occupationGrade: z.string().nullable(),
  employerName: z.string().nullable(),
  jobTitle: z.string().nullable(),
  jobContent: z.string().nullable(),
  militaryStatus: z.enum(["served", "exempt", "deferred", "not_applicable", "unknown"]).nullable(),
  maritalStatus: z.enum(["married", "unmarried", "divorced", "unknown"]).nullable(),
  notes: z.string().nullable(),
  updatedAt: isoDateTimeSchema,
}).strict();

export const clientAddressSchema = z.object({
  id: crmIdSchema, type: z.enum(["residential", "company", "billing", "other"]),
  postalCode: z.string().nullable(), city: z.string().nullable(), district: z.string().nullable(),
  addressLine: z.string().min(1), isPrimary: z.boolean(),
}).strict();

export const clientFinancialProfileSchema = z.object({
  annualWorkIncome: moneySchema.nullable(), annualOtherIncome: moneySchema.nullable(),
  financialAssetsTotal: moneySchema, stockValue: moneySchema.nullable(), timeDepositValue: moneySchema.nullable(),
  realEstateTotal: moneySchema, personalTotalAssets: moneySchema,
  householdAnnualIncome: moneySchema.nullable(), householdTotalAssets: moneySchema.nullable(),
  householdTotalsAsOf: isoDateSchema.nullable(), bankingSummary: z.string().nullable(), riskProfile: z.string().nullable(),
}).strict();

export const clientAssetSchema = z.object({
  id: crmIdSchema, assetKind: z.enum(["financial", "real_estate"]), assetType: z.string().min(1),
  assetName: z.string().nullable(), institutionName: z.string().nullable(), estimatedValue: moneySchema,
  ownershipShare: moneySchema, address: z.string().nullable(), loanAmount: moneySchema.nullable(),
  loanInstitution: z.string().nullable(), loanInterestRate: moneySchema.nullable(), loanTermMonths: z.number().int().positive().nullable(),
  monthlyPayment: moneySchema.nullable(), currency: z.literal("TWD"), valuationDate: isoDateSchema.nullable(), notes: z.string().nullable(),
}).strict();

export const client360Schema = z.object({
  client: clientCoreSchema,
  addresses: z.array(clientAddressSchema),
  financialProfile: clientFinancialProfileSchema.nullable(),
  assets: z.array(clientAssetSchema),
  interactions: z.array(z.object({ id: crmIdSchema, channel: z.string(), occurredAt: isoDateTimeSchema, subject: z.string().nullable() }).strict()),
}).strict();

const submittedClientSchema = clientCoreSchema.omit({ id: true, clientCode: true, updatedAt: true })
  .partial().extend({ name: z.string().trim().min(1) });

export const client360UpdateSchema = z.object({
  expectedUpdatedAt: isoDateTimeSchema.optional(),
  client: submittedClientSchema,
  financialProfile: z.object({
    annualWorkIncome: moneySchema.nullable().optional(),
    annualOtherIncome: moneySchema.nullable().optional(),
    householdAnnualIncome: moneySchema.nullable().optional(),
    householdTotalAssets: moneySchema.nullable().optional(),
    householdTotalsAsOf: isoDateSchema.nullable().optional(),
    bankingSummary: z.string().nullable().optional(),
  }).optional(),
  addresses: z.array(clientAddressSchema.omit({ id: true }).extend({ id: crmIdSchema.optional() }).strict()),
  assets: z.array(clientAssetSchema.omit({ id: true }).extend({ id: crmIdSchema.optional() }).strict()),
}).strict();

export const clientListQuerySchema = z.object({ search: z.string().trim().max(100).default(""), limit: z.number().int().min(1).max(100).default(25), cursor: z.string().nullable().default(null) });
export const interactionCreateSchema = z.object({
  clientId: crmIdSchema, channel: z.enum(["visit", "phone", "line", "email", "video", "counter", "web", "other"]),
  occurredAt: isoDateTimeSchema, subject: z.string().min(1),
  visitDetails: z.object({ locationKind: z.string(), location: z.string().nullable(), attendeeNames: z.string().nullable(), purpose: z.string().nullable(), keyNeeds: z.string().nullable(), recommendation: z.string().nullable(), decision: z.string().nullable(), consentConfirmed: z.boolean() }).strict().optional(),
}).strict();
```

Export these modules from `shared/crm/index.ts` and export `./crm` from `shared/types.ts`.

- [ ] **Step 4: Run contract and type checks**

```powershell
npm.cmd test -- --run server/contracts/client360.contract.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add shared/crm shared/types.ts server/contracts/client360.contract.test.ts
git commit -m "feat: define provider-neutral client contracts"
```

---

### Task 2: Resolve authenticated CRM sessions and fail-closed providers

**Files:**
- Create: `server/auth/crmSession.ts`
- Create: `server/auth/crmSession.test.ts`
- Create: `server/errors/crmError.ts`
- Create: `server/errors/crmError.test.ts`
- Create: `server/repositories/contracts/index.ts`
- Create: `server/repositories/createRepositories.ts`
- Create: `server/repositories/createRepositories.test.ts`
- Modify: `server/_core/context.ts`
- Modify: `server/_core/trpc.ts`
- Modify: `server/_core/env.ts`

**Interfaces:**
- Consumes: `CrmRole`, `ENV.dataProvider`
- Produces: `CrmSession`, `resolveCrmSession(req)`, `crmError`, `mapRepositoryError`, `readProcedure`, `ownerWriteProcedure`, `createRepositories(session)`

- [ ] **Step 1: Write failing auth and provider tests**

```ts
import { describe, expect, it } from "vitest";
import { extractBearerToken } from "./crmSession";

describe("CRM session", () => {
  it("accepts one bearer token and rejects malformed authorization", () => {
    expect(extractBearerToken("Bearer synthetic.jwt.value")).toBe("synthetic.jwt.value");
    expect(() => extractBearerToken("Basic secret")).toThrow("CRM_AUTH_REQUIRED");
  });
});
```

```ts
import { describe, expect, it } from "vitest";
import { mapRepositoryError } from "./crmError";

it.each([
  ["AUTH_REQUIRED", "UNAUTHORIZED"],
  ["ROLE_FORBIDDEN", "FORBIDDEN"],
  ["NOT_FOUND", "NOT_FOUND"],
  ["VERSION_CONFLICT", "CONFLICT"],
  ["VALIDATION_ERROR", "BAD_REQUEST"],
  ["UPSTREAM_UNAVAILABLE", "SERVICE_UNAVAILABLE"],
])("maps %s without exposing an upstream body", (source, expected) => {
  const error = mapRepositoryError({ code: source, message: "secret upstream body" });
  expect(error.code).toBe(expected);
  expect(error.message).not.toContain("secret upstream body");
});
```

```ts
import { describe, expect, it } from "vitest";
import { createRepositories } from "./createRepositories";

describe("repository provider selection", () => {
  it("fails closed for an unconfigured formal provider", () => {
    expect(() => createRepositories({ provider: "unconfigured", session: { userId: "demo-user", workspaceId: "demo-workspace", role: "owner" } })).toThrow("CRM_PROVIDER_UNCONFIGURED");
  });
});
```

- [ ] **Step 2: Run tests and confirm missing exports**

```powershell
npm.cmd test -- --run server/auth/crmSession.test.ts server/errors/crmError.test.ts server/repositories/createRepositories.test.ts
```

Expected: FAIL because the new auth and repository modules do not exist.

- [ ] **Step 3: Implement session resolution and procedures**

```ts
// server/auth/crmSession.ts
import type { Request } from "express";
import type { CrmRole } from "@shared/crm";

export type CrmSession = { userId: string; workspaceId: string; role: CrmRole; accessToken?: string };

export function extractBearerToken(value: string | undefined): string {
  const match = value?.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) throw new Error("CRM_AUTH_REQUIRED");
  return match[1];
}

export async function resolveCrmSession(req: Request): Promise<CrmSession | null> {
  // Demo sessions are created only when CRM_DATA_PROVIDER=demo and CRM_DEMO_MODE=true.
  // Supabase sessions validate /auth/v1/user, then query active workspace_members with the same JWT.
  // Zero membership returns null; more than one returns CRM_WORKSPACE_SELECTION_REQUIRED.
  return resolveConfiguredSession(req);
}
```

```ts
// server/errors/crmError.ts
import { TRPCError } from "@trpc/server";

const codeMap = {
  AUTH_REQUIRED: "UNAUTHORIZED", ROLE_FORBIDDEN: "FORBIDDEN", NOT_FOUND: "NOT_FOUND",
  VERSION_CONFLICT: "CONFLICT", VALIDATION_ERROR: "BAD_REQUEST", UPSTREAM_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

export function mapRepositoryError(error: { code?: string }): TRPCError {
  const code = codeMap[error.code as keyof typeof codeMap] ?? "INTERNAL_SERVER_ERROR";
  return new TRPCError({ code, message: code === "SERVICE_UNAVAILABLE" ? "CRM 服務暫時無法使用" : `CRM_${error.code ?? "ERROR"}` });
}
```

Implement `resolveConfiguredSession` with injected `fetch` for tests. Call `${SUPABASE_URL}/auth/v1/user`, then `/rest/v1/workspace_members?user_id=eq.<id>&select=workspace_id,role&limit=2`. Never accept a workspace ID from request input. Formal browser requests always use this request JWT; `SUPABASE_AUTH_JWT` remains available only to guarded staging scripts and must be rejected as a production web-session fallback.

```ts
// server/_core/trpc.ts additions
const requireCrmSession = t.middleware(({ ctx, next }) => {
  if (!ctx.crmSession) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { ...ctx, crmSession: ctx.crmSession } });
});

export const readProcedure = t.procedure.use(requireCrmSession);
export const ownerWriteProcedure = readProcedure.use(({ ctx, next }) => {
  if (ctx.crmSession.role !== "owner") throw new TRPCError({ code: "FORBIDDEN" });
  return next({ ctx });
});
```

`createRepositories` must have explicit `demo` and `supabase` branches and throw `CRM_PROVIDER_UNCONFIGURED` for `legacy_mysql` or `unconfigured` in the new CRM modules.

- [ ] **Step 4: Run focused and existing auth tests**

```powershell
npm.cmd test -- --run server/auth/crmSession.test.ts server/errors/crmError.test.ts server/repositories/createRepositories.test.ts server/auth.logout.test.ts
npm.cmd run check
```

Expected: PASS; existing logout behavior remains intact.

- [ ] **Step 5: Commit**

```powershell
git add server/auth server/errors server/repositories server/_core/context.ts server/_core/trpc.ts server/_core/env.ts
git commit -m "feat: add authenticated CRM repository context"
```

---

### Task 3: Add formal Client 360 migration and security matrix

**Files:**
- Create: `supabase/migrations/202608120001_client360_operational_fields.sql`
- Create: `supabase/tests/0009_client360_operational_test.sql`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`
- Test: `scripts/run-staging-security-matrix.test.ps1`

**Interfaces:**
- Consumes: existing encryption envelope helpers and owner-only policies
- Produces: nullable `clients.client_code`, `client_financial_profiles.household_totals_as_of`, private current-workspace resolution and RPC `public.upsert_client_360(jsonb, timestamptz)`

- [ ] **Step 1: Write failing transaction-safe SQL assertions**

```sql
begin;
create or replace function pg_temp.assert_true(condition boolean, message text)
returns void language plpgsql as $$
begin if condition is not true then raise exception 'ASSERTION FAILED: %', message; end if; end;
$$;

select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='occupation_code'), 'existing occupation code remains available');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='client_financial_profiles' and column_name='household_totals_as_of'), 'household totals date exists');
select pg_temp.assert_true(to_regprocedure('public.upsert_client_360(jsonb,timestamp with time zone)') is not null, 'secure client write RPC exists');
select pg_temp.assert_true(has_function_privilege('authenticated','public.upsert_client_360(jsonb,timestamp with time zone)','EXECUTE'), 'authenticated can invoke guarded RPC');
select pg_temp.assert_true(not has_function_privilege('anon','public.upsert_client_360(jsonb,timestamp with time zone)','EXECUTE'), 'anon cannot invoke write RPC');
select pg_temp.assert_true(exists(select 1 from pg_policies where schemaname='public' and tablename='clients'), 'clients retains RLS policies');
select pg_temp.assert_true((select is_nullable='YES' from information_schema.columns where table_schema='public' and table_name='clients' and column_name='client_code'), 'client code may be null while numbering is deferred');
rollback;
```

In the same rolled-back file, add these fixed synthetic fixtures and runtime assertions. The owner call must create one client; the advisor call must raise `CRM_FORBIDDEN`; after switching to the advisor, a direct query for the captured owner client ID must return zero rows:

```sql
create or replace function pg_temp.become_authenticated(user_id uuid)
returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',json_build_object('sub',user_id,'role','authenticated')::text,true); end;
$$;

insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at) values
('f1100000-0000-4000-8000-000000000001','authenticated','authenticated','wave1-owner@example.invalid','',now(),now()),
('f1100000-0000-4000-8000-000000000002','authenticated','authenticated','wave1-advisor@example.invalid','',now(),now())
on conflict(id) do nothing;
insert into public.workspaces(id,name) values
('f1200000-0000-4000-8000-000000000001','Synthetic Wave1 Owner'),
('f1200000-0000-4000-8000-000000000002','Synthetic Wave1 Advisor')
on conflict(id) do nothing;
insert into public.workspace_members(workspace_id,user_id,role) values
('f1200000-0000-4000-8000-000000000001','f1100000-0000-4000-8000-000000000001','owner'),
('f1200000-0000-4000-8000-000000000002','f1100000-0000-4000-8000-000000000002','advisor')
on conflict(workspace_id,user_id) do nothing;

set local role authenticated;
select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000001');
create temporary table captured_client(id uuid) on commit drop;
insert into captured_client(id) select public.upsert_client_360(
  jsonb_build_object('client',jsonb_build_object('name','SYNTHETIC WAVE1 OWNER'),'financialProfile','{}'::jsonb,'addresses','[]'::jsonb,'assets','[]'::jsonb),
  null
);
select pg_temp.assert_true((select count(*) from public.clients where id=(select id from captured_client))=1,'owner creates one client');

select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000002');
do $$
declare rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(jsonb_build_object('client',jsonb_build_object('name','SYNTHETIC ADVISOR BLOCKED'),'addresses','[]'::jsonb,'assets','[]'::jsonb), null);
  exception when others then rejected := sqlerrm like '%CRM_FORBIDDEN%';
  end;
  perform pg_temp.assert_true(rejected, 'advisor write is blocked');
end;
$$;
select pg_temp.assert_true((select count(*) from public.clients where id=(select id from captured_client))=0,'cross-workspace client is hidden');
```

- [ ] **Step 2: Run schema validation and confirm the new test fails**

```powershell
npm.cmd run security:test:local
```

Expected: FAIL on the missing columns/function.

- [ ] **Step 3: Implement the migration**

```sql
begin;
alter table public.clients alter column client_code drop not null;
alter table public.client_financial_profiles add column household_totals_as_of date;

create or replace function public.upsert_client_360(
  p_payload jsonb,
  p_expected_updated_at timestamptz default null
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_workspace uuid := private.current_workspace_id();
  v_client uuid := nullif(p_payload->>'clientId', '')::uuid;
begin
  if not public.has_workspace_role(v_workspace, array['owner']::public.app_role[]) then
    raise exception using errcode = '42501', message = 'CRM_FORBIDDEN';
  end if;
  return v_client;
end;
$$;
revoke all on function public.upsert_client_360(jsonb, timestamptz) from public, anon;
grant execute on function public.upsert_client_360(jsonb, timestamptz) to authenticated;
commit;
```

The migration must also define `private.current_workspace_id()` as a security-invoker function that selects exactly one membership for `auth.uid()` and raises `CRM_WORKSPACE_SELECTION_REQUIRED` unless the count is one. Complete the RPC body with this exact sequence: reject plaintext keys `identityNumber`, `bankingSummary`, `address`, `institutionName`, `loanInstitution`, and asset `notes`; validate protected values against existing ciphertext/HMAC envelope checks; lock the existing client and compare `p_expected_updated_at`; insert or update only the documented client columns; upsert the financial profile while omitting `personal_total_assets`; close active address rows with `valid_to=current_date` and insert submitted addresses; upsert submitted assets by ID, archive active asset IDs omitted from the payload, and rely on `refresh_client_financial_asset_totals` to derive all totals. Every referenced row must match `v_workspace`, and any zero-row update must raise `CRM_NOT_FOUND`.

- [ ] **Step 4: Run local security and schema checks**

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
npx.cmd --yes supabase@latest db push --linked --dry-run
```

Expected: schema/security checks pass; dry run lists only `202608120001_client360_operational_fields.sql` unless staging has separately been updated.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/202608120001_client360_operational_fields.sql supabase/tests/0009_client360_operational_test.sql scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1 scripts/run-staging-security-matrix.test.ps1
git commit -m "feat: add secure client 360 transaction"
```

---

### Task 4: Implement demo and Supabase Client 360 repositories

**Files:**
- Create: `server/repositories/contracts/clientRepository.ts`
- Create: `server/repositories/contracts/interactionRepository.ts`
- Create: `server/repositories/demo/clientRepository.ts`
- Create: `server/repositories/demo/interactionRepository.ts`
- Create: `server/repositories/supabase/http.ts`
- Create: `server/repositories/supabase/clientRepository.ts`
- Create: `server/repositories/supabase/interactionRepository.ts`
- Create: `server/repositories/clientRepository.contract.test.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/_core/supabaseRest.ts`
- Modify: `server/db.ts`

**Interfaces:**
- Consumes: `CrmSession`, Client 360 contracts, `protectField` helpers
- Produces: `ClientRepository`, `InteractionRepository`, both provider implementations

- [ ] **Step 1: Write a shared adapter contract test**

```ts
export function clientRepositoryContract(name: string, create: () => ClientRepository) {
  describe(name, () => {
    it("returns string IDs and decimal-string money", async () => {
      const client = await create().get360("1");
      expect(typeof client.client.id).toBe("string");
      expect(client.financialProfile?.annualWorkIncome).toMatch(/^\d+(\.\d{1,2})?$/);
    });
    it("never accepts personalTotalAssets in writes", async () => {
      await expect(create().save360({ clientId: "1", payload: { personalTotalAssets: "1.00" } as never })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    });
  });
}
```

Instantiate the contract once with the demo repository and once with a fetch-mocked Supabase repository.

- [ ] **Step 2: Run the contract and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/clientRepository.contract.test.ts
```

Expected: FAIL because repositories are not implemented.

- [ ] **Step 3: Implement repository interfaces and adapters**

```ts
export interface ClientRepository {
  list(input: ClientListQuery): Promise<{ items: ClientSummary[]; nextCursor: string | null }>;
  get360(clientId: string): Promise<Client360>;
  save360(input: { clientId?: string; expectedUpdatedAt?: string; payload: Client360Update }): Promise<Client360>;
  archive(clientId: string, expectedUpdatedAt: string): Promise<void>;
}
```

```ts
// Supabase write path
const encrypted = protectClient360Fields(input.payload, encryptionKey);
const clientId = await http.rpc<string>("upsert_client_360", {
  p_payload: { ...encrypted, clientId: input.clientId ?? null },
  p_expected_updated_at: input.expectedUpdatedAt ?? null,
});
return repository.get360(clientId);
```

Extract generic HTTP/error mapping from `server/_core/supabaseRest.ts` into `supabase/http.ts`. Keep existing exported `SupabaseRestClient` temporarily delegating to the new repositories so staging scripts remain compatible.

- [ ] **Step 4: Run adapter, encryption and legacy regression tests**

```powershell
npm.cmd test -- --run server/repositories/clientRepository.contract.test.ts server/_core/supabaseRest.test.ts server/_core/client360.test.ts server/_core/fieldProtection.test.ts server/_core/demoStore.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/repositories server/_core/supabaseRest.ts server/db.ts
git commit -m "refactor: route client data through repositories"
```

---

### Task 5: Add Client 360 services, split routers and finish the UI

**Files:**
- Create: `server/services/clientService.ts`
- Create: `server/services/clientService.test.ts`
- Create: `server/routers/clientsRouter.ts`
- Create: `server/routers/client360Router.ts`
- Create: `server/routers/interactionsRouter.ts`
- Modify: `server/routers.ts`
- Create: `client/src/features/client360/ClientOverview.tsx`
- Create: `client/src/features/client360/ClientFinancialSection.tsx`
- Create: `client/src/features/client360/ClientAssetEditor.tsx`
- Create: `client/src/features/client360/client360ViewModel.ts`
- Create: `client/src/features/client360/client360ViewModel.test.ts`
- Modify: `client/src/components/Client360Form.tsx`
- Modify: `client/src/components/Client360Summary.tsx`
- Modify: `client/src/pages/ClientDetailPage.tsx`
- Modify: `client/src/pages/ClientsPage.tsx`

**Interfaces:**
- Consumes: `ClientRepository`, `InteractionRepository`, `ownerWriteProcedure`
- Produces: `clients.list/get/create/update/archive`, `client360.get/save`, `interactions.listByClient/create`

- [ ] **Step 1: Write failing service and view-model tests**

```ts
it("maps repository conflicts to CONFLICT without dropping the form", async () => {
  const service = createClientService({ save360: vi.fn().mockRejectedValue({ code: "VERSION_CONFLICT" }) } as never);
  const ownerSession = { userId: "demo-owner", workspaceId: "demo-workspace", role: "owner" } as const;
  const validInput = client360UpdateSchema.parse({ client: { name: "Synthetic Client", birthDate: "1990-01-02" }, addresses: [], assets: [] });
  await expect(service.save360(ownerSession, validInput)).rejects.toMatchObject({ code: "CONFLICT" });
});
```

```ts
it("shows ROC birth date but submits ISO", () => {
  expect(toClient360Form({ birthDate: "1990-01-02" }).birthDateRoc).toBe("079/01/02");
  expect(toClient360Payload({ birthDateRoc: "079/01/02" }).client.birthDate).toBe("1990-01-02");
});
```

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
npm.cmd test -- --run server/services/clientService.test.ts client/src/features/client360/client360ViewModel.test.ts
```

Expected: FAIL because service/view-model files do not exist.

- [ ] **Step 3: Implement service, routers and route-level composition**

```ts
export function createClientService(repositories: Pick<CrmRepositories, "clients" | "interactions">) {
  return {
    list: (session: CrmSession, input: ClientListQuery) => repositories.clients.list(input),
    get360: (session: CrmSession, id: string) => repositories.clients.get360(id),
    save360: async (session: CrmSession, input: Client360SaveInput) => {
      if (session.role !== "owner") throw crmError("FORBIDDEN");
      return repositories.clients.save360(input);
    },
  };
}
```

Compose the three routers in `server/routers.ts`; remove their former inline blocks. Update the Client 360 page to four stable tabs, with this wave implementing the first and fourth tabs while household/policy tabs render explicit “next wave” empty states rather than demo data.

The form order must be identity number, ROC birth date, mobile/email/home phone/company phone, addresses, occupation selector, employment/education/military, finance, assets/loans. Use the existing Taiwan occupation dataset and submit code/name/grade separately.

- [ ] **Step 4: Run service, form and type tests**

```powershell
npm.cmd test -- --run server/services/clientService.test.ts client/src/features/client360/client360ViewModel.test.ts client/src/components/Client360Form.test.tsx client/src/components/client360Date.test.ts client/src/data/occupationClassifications.test.ts
npm.cmd run check
```

Expected: PASS; SSR test confirms identity appears before ROC birthday and company phone is rendered.

- [ ] **Step 5: Commit**

```powershell
git add server/services/clientService.ts server/services/clientService.test.ts server/routers server/routers.ts client/src/features/client360 client/src/components/Client360Form.tsx client/src/components/Client360Summary.tsx client/src/pages/ClientDetailPage.tsx client/src/pages/ClientsPage.tsx
git commit -m "feat: complete formal client 360 workflow"
```

---

### Task 6: Deliver a repository-backed operational dashboard

**Files:**
- Create: `shared/crm/dashboard.ts`
- Modify: `shared/crm/index.ts`
- Create: `server/repositories/contracts/dashboardRepository.ts`
- Create: `server/repositories/demo/dashboardRepository.ts`
- Create: `server/repositories/supabase/dashboardRepository.ts`
- Create: `server/repositories/dashboardRepository.contract.test.ts`
- Create: `server/services/dashboardService.ts`
- Create: `server/routers/dashboardRouter.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/routers.ts`
- Create: `client/src/features/dashboard/DashboardSummary.tsx`
- Create: `client/src/features/dashboard/dashboardViewModel.test.ts`
- Modify: `client/src/pages/Home.tsx`

**Interfaces:**
- Consumes: authenticated workspace repository context
- Produces: `dashboard.summary(): DashboardSummaryDto`

- [ ] **Step 1: Write failing repository and view tests**

```ts
it("counts only active workspace rows and returns ISO timestamps", async () => {
  const result = await repository.summary({ now: "2026-08-12T00:00:00.000Z" });
  expect(result.counts).toEqual(expect.objectContaining({ clients: 1 }));
  expect(result.upcoming.every(item => item.dueAt.includes("T"))).toBe(true);
});
```

```ts
it("renders no-data guidance instead of zero-value fake metrics", () => {
  expect(toDashboardView({ counts: {}, upcoming: [] })).toMatchObject({ empty: true, primaryAction: "新增客戶" });
});
```

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/dashboardRepository.contract.test.ts client/src/features/dashboard/dashboardViewModel.test.ts
```

Expected: FAIL because dashboard contracts/repositories are absent.

- [ ] **Step 3: Implement dashboard summary and page**

```ts
export const dashboardSummarySchema = z.object({
  counts: z.object({ clients: z.number().int().nonnegative(), activePolicies: z.number().int().nonnegative(), pendingReminders: z.number().int().nonnegative(), openClaims: z.number().int().nonnegative() }),
  upcoming: z.array(z.object({ id: crmIdSchema, kind: z.enum(["policy_expiry", "birthday", "visit", "claim", "schedule"]), title: z.string(), dueAt: isoDateTimeSchema, clientId: crmIdSchema.nullable() })),
});
```

The Supabase repository issues workspace-filtered count/head queries through the authenticated JWT. `Home.tsx` becomes route composition and renders loading, empty, error and permission states plus quick links; remove hard-coded KPI values.

- [ ] **Step 4: Run dashboard and full Wave 1 gate**

```powershell
npm.cmd test -- --run server/repositories/dashboardRepository.contract.test.ts client/src/features/dashboard/dashboardViewModel.test.ts
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
```

Expected: all commands PASS.

- [ ] **Step 5: Commit**

```powershell
git add shared/crm server/repositories server/services/dashboardService.ts server/routers/dashboardRouter.ts server/routers.ts client/src/features/dashboard client/src/pages/Home.tsx
git commit -m "feat: add operational CRM dashboard"
```

## Wave 1 Acceptance

- Client list, Client 360 read/write and visit creation use the repository/service path for both demo and Supabase.
- Supabase writes use the owner-gated RPC; advisor/admin/read-only writes return 403.
- Identity number precedes ROC birthday, company phone exists, and occupation submits code/name/grade.
- Personal total assets are derived; no client-provided total is persisted.
- Dashboard contains no hard-coded operational metrics.
- Unauthenticated API calls return 401; cross-workspace IDs return 404.
- Full Wave 1 gate passes from a clean local worktree.
