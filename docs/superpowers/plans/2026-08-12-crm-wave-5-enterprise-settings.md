# CRM Wave 5 Enterprise and Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver formal enterprise accounts, contacts and enterprise policy views, then consolidate permission, LINE, notification and import-review settings under one owner-safe navigation group.

**Architecture:** Organizations and contacts have their own repository/service boundary and reuse the Wave 3 policy aggregate with an organization proposer. Settings expose sanitized capability/integration state and owner in-app preferences; import preview remains a read-only adapter. No screen returns encrypted credentials or enables outbound LINE.

**Tech Stack:** TypeScript, Zod, tRPC, React, Vitest, Supabase PostgreSQL/RPC with transaction-safe SQL assertions.

## Global Constraints

- Waves 1 and 3 are required.
- Enterprise member rosters are outside this wave; `policy_members` remains a future boundary and receives no CRUD UI.
- Existing organization codes remain supported; this wave does not invent an automatic organization-code rule.
- Tax IDs and external contact names remain encrypted.
- Permission settings are informational; the current role matrix is not editable.
- LINE settings are owner-only status and fail-closed controls; outbound remains disabled.
- Import settings can preview/dry-run only. Notion is read-only and no source record is written to canonical tables.

---

### Task 1: Define organization and settings contracts

**Files:**
- Create: `shared/crm/organizations.ts`
- Create: `shared/crm/settings.ts`
- Modify: `shared/crm/policies.ts`
- Modify: `shared/crm/index.ts`
- Create: `server/contracts/enterprise.contract.test.ts`

**Interfaces:**
- Consumes: Wave 3 policy contracts
- Produces: `OrganizationDto`, `OrganizationContactDto`, `OrganizationSaveInput`, `SettingsSnapshotDto`; verifies the organization proposer union already defined in Wave 3

- [ ] **Step 1: Write failing contract tests**

```ts
it("accepts an organization as the policyholder without a client proposer", () => {
  const organizationId = "organization-1";
  const syntheticPolicy = {
    insurerId: "insurer-1", policyKind: "group_life", policyNumber: null, currency: "TWD",
    mainCoverage: { clientKey: "00000000-0000-4000-8000-000000000501", kind: "main", productCode: null, productName: "Synthetic Enterprise", insuredParty: { kind: "organization", organizationId: "organization-1" }, issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "1", paymentTermYears: "1", paymentFrequency: "annual", sumAssured: "1000000.00", planName: null, premium: "10000.00", overrideFields: [] },
    riders: [], beneficiaries: [],
  };
  const result = policyGroupSaveSchema.parse({
    ...syntheticPolicy,
    proposer: { kind: "organization", organizationId: organizationId },
  });
  expect(result.proposer.kind).toBe("organization");
});

it("settings snapshot never contains token or secret fields", () => {
  const syntheticSettings = { role: "owner", capabilities: { read: true, write: true }, line: { configured: true, outboundEnabled: false, lastVerifiedAt: null }, notifications: { inAppEnabled: true, birthdayDaysBefore: 14, renewalDaysBefore: 30 }, importReview: { sqlitePreviewAvailable: true, notionMode: "read_only", canonicalWriteEnabled: false } };
  const result = settingsSnapshotSchema.parse(syntheticSettings);
  expect(JSON.stringify(result)).not.toMatch(/token|secret|password|refresh/i);
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run server/contracts/enterprise.contract.test.ts
```

Expected: FAIL because contracts/union are absent.

- [ ] **Step 3: Implement contracts**

```ts
export const organizationContactInputSchema = z.object({
  id: crmIdSchema.optional(), clientId: crmIdSchema.nullable(), externalName: z.string().nullable(),
  role: z.enum(["owner","decision_maker","finance","hr","policy_contact","other"]),
  title: z.string().nullable(), department: z.string().nullable(), isPrimary: z.boolean(),
}).strict().superRefine((contact, context) => {
  if ([contact.clientId, contact.externalName].filter(Boolean).length !== 1) context.addIssue({ code: "custom", message: "CRM_ORGANIZATION_CONTACT_TARGET" });
});

export const organizationSaveSchema = z.object({
  id: crmIdSchema.optional(), expectedUpdatedAt: isoDateTimeSchema.optional(),
  organizationCode: z.string().trim().min(1), legalName: z.string().trim().min(1),
  displayName: z.string().nullable(), taxId: z.string().nullable(), industry: z.string().nullable(), notes: z.string().nullable(),
  contacts: z.array(organizationContactInputSchema),
}).strict();
export const organizationContactSchema = z.object({
  id: crmIdSchema, clientId: crmIdSchema.nullable(), displayName: z.string(), role: z.enum(["owner","decision_maker","finance","hr","policy_contact","other"]),
  title: z.string().nullable(), department: z.string().nullable(), isPrimary: z.boolean(),
}).strict();
export const organizationSchema = z.object({
  id: crmIdSchema, organizationCode: z.string(), status: z.enum(["prospect","active","paused","archived","pending_deletion"]),
  legalName: z.string(), displayName: z.string().nullable(), taxId: z.string().nullable(), industry: z.string().nullable(), notes: z.string().nullable(),
  contacts: z.array(organizationContactSchema), primaryContact: organizationContactSchema.nullable(), policyCount: z.number().int().nonnegative(), updatedAt: isoDateTimeSchema,
}).strict();
```

```ts
export const settingsSnapshotSchema = z.object({
  role: crmRoleSchema,
  capabilities: z.record(z.string(), z.boolean()),
  line: z.object({ configured: z.boolean(), outboundEnabled: z.literal(false), lastVerifiedAt: isoDateTimeSchema.nullable() }).strict().nullable(),
  notifications: z.object({ inAppEnabled: z.boolean(), birthdayDaysBefore: z.number().int().min(0).max(365), renewalDaysBefore: z.number().int().min(0).max(365) }).strict(),
  importReview: z.object({ sqlitePreviewAvailable: z.boolean(), notionMode: z.literal("read_only"), canonicalWriteEnabled: z.literal(false) }).strict(),
}).strict();
```

- [ ] **Step 4: Run contract/types**

```powershell
npm.cmd test -- --run server/contracts/enterprise.contract.test.ts server/domain/policyGroup.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add shared/crm/organizations.ts shared/crm/settings.ts shared/crm/policies.ts shared/crm/index.ts server/contracts/enterprise.contract.test.ts
git commit -m "feat: define enterprise and settings contracts"
```

---

### Task 2: Add secure organization writes and in-app preferences

**Files:**
- Create: `supabase/migrations/202608120005_enterprise_settings.sql`
- Create: `supabase/tests/0013_enterprise_settings_test.sql`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`
- Modify: `scripts/run-staging-security-matrix.test.ps1`

**Interfaces:**
- Consumes: organizations, contacts, integration connections, workspace members
- Produces: `member_notification_preferences`, `save_organization`, `save_notification_preferences`, sanitized settings read function

- [ ] **Step 1: Write failing security assertions**

```sql
begin;
create or replace function pg_temp.assert_true(condition boolean,message text)
returns void language plpgsql as $$ begin if condition is not true then raise exception 'ASSERTION FAILED: %',message; end if; end; $$;
create or replace function pg_temp.become_authenticated(user_id uuid)
returns void language plpgsql as $$ begin perform set_config('request.jwt.claims',json_build_object('sub',user_id,'role','authenticated')::text,true); end; $$;
select pg_temp.assert_true(to_regclass('public.member_notification_preferences') is not null,'notification preferences exist');
select pg_temp.assert_true(to_regprocedure('public.save_organization(jsonb,timestamp with time zone)') is not null,'organization transaction exists');
select pg_temp.assert_true(to_regprocedure('public.save_notification_preferences(jsonb)') is not null,'preference RPC exists');
select pg_temp.assert_true(to_regprocedure('public.get_settings_snapshot()') is not null,'sanitized settings function exists');
select pg_temp.assert_true(not has_function_privilege('anon','public.save_organization(jsonb,timestamp with time zone)','EXECUTE'),'anon cannot execute writes');

insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at) values
('b1100000-0000-4000-8000-000000000001','authenticated','authenticated','wave5-owner@example.invalid','',now(),now()),
('b1100000-0000-4000-8000-000000000002','authenticated','authenticated','wave5-advisor@example.invalid','',now(),now())
on conflict(id) do nothing;
insert into public.workspaces(id,name) values('b1200000-0000-4000-8000-000000000001','Synthetic Wave5') on conflict(id) do nothing;
insert into public.workspace_members(workspace_id,user_id,role) values
('b1200000-0000-4000-8000-000000000001','b1100000-0000-4000-8000-000000000001','owner'),
('b1200000-0000-4000-8000-000000000001','b1100000-0000-4000-8000-000000000002','advisor')
on conflict(workspace_id,user_id) do nothing;
insert into public.integration_connections(workspace_id,provider,external_account_id,status,secret_reference,scopes,connected_by)
values('b1200000-0000-4000-8000-000000000001','line','synthetic-account','configured','SECRET-SENTINEL',array['status_only'],'b1100000-0000-4000-8000-000000000001');

set local role authenticated;
select pg_temp.become_authenticated('b1100000-0000-4000-8000-000000000001');
do $$ declare rejected boolean:=false; begin
  begin perform public.save_organization(jsonb_build_object('organizationCode','W5-SYN-BAD','legalName','Synthetic Invalid','taxId','PLAINTEXT-TAX','contacts','[]'::jsonb),null);
  exception when others then rejected:=sqlerrm like '%CRM_SENSITIVE_PLAINTEXT%'; end;
  perform pg_temp.assert_true(rejected,'plaintext tax id rejected');
end $$;
select public.save_organization(jsonb_build_object('organizationCode','W5-SYN-OK','legalName','Synthetic Organization','taxIdCiphertext','enc:v1:synthetic-tax','taxIdHash','hmac:v1:12345678901234567890123456789012','contacts','[]'::jsonb),null);
select pg_temp.assert_true((public.get_settings_snapshot()->'line'->>'outboundEnabled')::boolean is false,'LINE outbound is false');
select pg_temp.assert_true(public.get_settings_snapshot()::text not like '%SECRET-SENTINEL%','settings snapshot redacts connection secret');
select public.save_notification_preferences(jsonb_build_object('inAppEnabled',true,'birthdayDaysBefore',14,'renewalDaysBefore',30));

select pg_temp.become_authenticated('b1100000-0000-4000-8000-000000000002');
do $$ declare rejected boolean:=false; begin
  begin perform public.save_notification_preferences(jsonb_build_object('inAppEnabled',false,'birthdayDaysBefore',7,'renewalDaysBefore',7));
  exception when others then rejected:=sqlerrm like '%CRM_FORBIDDEN%'; end;
  perform pg_temp.assert_true(rejected,'advisor preference write rejected');
end $$;
rollback;
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd run security:test:local
```

Expected: FAIL because table/functions are absent.

- [ ] **Step 3: Implement preference table and guarded functions**

```sql
create table public.member_notification_preferences (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  in_app_enabled boolean not null default true,
  birthday_days_before integer not null default 14 check (birthday_days_before between 0 and 365),
  renewal_days_before integer not null default 30 check (renewal_days_before between 0 and 365),
  updated_at timestamptz not null default now(),
  primary key (workspace_id,user_id)
);
```

`save_organization` validates owner role and workspace, rejects plaintext `taxId`/`externalName` keys, writes protected `taxIdCiphertext/taxIdHash`, upserts the organization under an optimistic row lock, upserts contacts, archives omitted contacts and guarantees at most one active `is_primary` contact.

`save_notification_preferences` permits only the authenticated owner to upsert their own row. `get_settings_snapshot() returns jsonb` returns role/capabilities, booleans/timestamps from `integration_connections`, notification preferences and fixed safety values `outboundEnabled=false`, `notionMode='read_only'`, `canonicalWriteEnabled=false`; it never returns connection payloads or identifiers usable as credentials.

- [ ] **Step 4: Run schema/security/dry-run gates**

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
npx.cmd --yes supabase@latest db push --linked --dry-run
```

Expected: PASS; dry run lists `202608120005_enterprise_settings.sql` after prior waves.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/202608120005_enterprise_settings.sql supabase/tests/0013_enterprise_settings_test.sql scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1 scripts/run-staging-security-matrix.test.ps1
git commit -m "feat: add secure enterprise and settings operations"
```

---

### Task 3: Implement enterprise repositories, services and routers

**Files:**
- Create: `server/repositories/contracts/organizationRepository.ts`
- Create: `server/repositories/demo/organizationRepository.ts`
- Create: `server/repositories/supabase/organizationRepository.ts`
- Create: `server/repositories/organizationRepository.contract.test.ts`
- Create: `server/services/organizationService.ts`
- Create: `server/services/organizationService.test.ts`
- Create: `server/routers/organizationsRouter.ts`
- Create: `server/routers/enterprisePoliciesRouter.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/repositories/contracts/policyRepository.ts`
- Modify: `server/repositories/demo/policyRepository.ts`
- Modify: `server/repositories/supabase/policyRepository.ts`
- Modify: `server/routers.ts`
- Modify: `server/db.ts`

**Interfaces:**
- Consumes: organization contracts and Wave 3 policy repository
- Produces: organization CRUD/contacts and enterprise-policy list/save APIs

- [ ] **Step 1: Write failing repository/service tests**

```ts
it("returns organization, primary contact and policy count in one DTO", async () => {
  const organizationId = "organization-1";
  await expect(repository.get(organizationId)).resolves.toMatchObject({ primaryContact: { isPrimary: true }, policyCount: 1 });
});

it("saves an enterprise policy through the policy aggregate with organization proposer", async () => {
  const ownerSession = { userId: "demo-owner", workspaceId: "demo-workspace", role: "owner" } as const;
  const organizationId = "organization-1";
  const enterprisePolicyInput = policyGroupSaveSchema.parse({ insurerId: "insurer-1", proposer: { kind: "organization", organizationId }, policyKind: "group_life", policyNumber: null, currency: "TWD", mainCoverage: { clientKey: "00000000-0000-4000-8000-000000000601", kind: "main", productCode: null, productName: "Synthetic Enterprise", insuredParty: { kind: "organization", organizationId }, issueDate: "2026-08-12", effectiveDate: "2026-08-12", termYears: "1", paymentTermYears: "1", paymentFrequency: "annual", sumAssured: "1000000.00", planName: null, premium: "10000.00", overrideFields: [] }, riders: [], beneficiaries: [] });
  await service.saveEnterprisePolicy(ownerSession, organizationId, enterprisePolicyInput);
  expect(policyRepository.save).toHaveBeenCalledWith(expect.objectContaining({ proposer: { kind: "organization", organizationId } }));
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/organizationRepository.contract.test.ts server/services/organizationService.test.ts
```

Expected: FAIL because repository/service modules are absent.

- [ ] **Step 3: Implement repository, service and routers**

```ts
export interface OrganizationRepository {
  list(input: { search?: string; status?: string }): Promise<OrganizationSummaryDto[]>;
  get(id: string): Promise<OrganizationDto>;
  save(input: OrganizationSaveInput): Promise<OrganizationDto>;
  archive(id: string, expectedUpdatedAt: string, reason: string): Promise<void>;
}
```

The Supabase adapter protects tax IDs/external names, calls one organization RPC for writes and uses organization-scoped policy queries. `enterprisePoliciesRouter.save` injects the selected organization proposer server-side; it does not trust a proposer from browser input. Remove the old inline organization/enterprise-policy routers.

- [ ] **Step 4: Run enterprise and policy regressions**

```powershell
npm.cmd test -- --run server/repositories/organizationRepository.contract.test.ts server/services/organizationService.test.ts server/repositories/policyRepository.contract.test.ts server/domain/policyGroup.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/repositories server/services/organizationService.ts server/services/organizationService.test.ts server/routers/organizationsRouter.ts server/routers/enterprisePoliciesRouter.ts server/routers.ts server/db.ts
git commit -m "feat: add enterprise account services"
```

---

### Task 4: Build organization and enterprise-policy pages

**Files:**
- Create: `client/src/features/organizations/OrganizationList.tsx`
- Create: `client/src/features/organizations/OrganizationEditor.tsx`
- Create: `client/src/features/organizations/OrganizationContacts.tsx`
- Create: `client/src/features/organizations/OrganizationPolicies.tsx`
- Create: `client/src/features/organizations/organizationForm.test.ts`
- Modify: `client/src/pages/OrganizationsPage.tsx`
- Modify: `client/src/pages/EnterprisePoliciesPage.tsx`

**Interfaces:**
- Consumes: organization and enterprise-policy tRPC APIs
- Produces: list/detail/edit/contact/policy user flows

- [ ] **Step 1: Write failing form tests**

```ts
it("allows only one primary contact", () => {
  const organizationWithTwoContacts = { contacts: [{ id: "contact-1", isPrimary: true }, { id: "contact-2", isPrimary: false }] };
  const next = setPrimaryContact(organizationWithTwoContacts, "contact-2");
  expect(next.contacts.filter(contact => contact.isPrimary)).toEqual([expect.objectContaining({ id: "contact-2" })]);
});

it("does not create an enterprise member-roster field", () => {
  const validForm = { organizationCode: "SYN-ORG", legalName: "Synthetic Organization", displayName: null, taxId: null, industry: null, notes: null, contacts: [] };
  expect(Object.keys(toOrganizationPayload(validForm))).not.toContain("policyMembers");
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run client/src/features/organizations/organizationForm.test.ts
```

Expected: FAIL because organization features are absent.

- [ ] **Step 3: Implement responsive enterprise pages**

Organization detail uses summary, contacts and policies sections. Tax ID is masked outside edit mode. Contacts support existing clients or protected external names and enforce one primary. Enterprise policy creation reuses `PolicyGroupWizard` with organization proposer fixed and hidden. Do not render member roster CRUD.

```ts
export function setPrimaryContact<T extends { contacts: Array<{ id: string; isPrimary: boolean }> }>(organization: T, contactId: string): T {
  const contacts = organization.contacts.map(contact => ({ ...contact, isPrimary: contact.id === contactId })) as T["contacts"];
  return { ...organization, contacts };
}

export function toOrganizationPayload(form: OrganizationFormState): OrganizationSaveInput {
  return organizationSaveSchema.parse({ ...form, contacts: form.contacts.map(contact => ({ ...contact, externalName: contact.clientId ? null : contact.externalName })) });
}
```

- [ ] **Step 4: Run UI/type tests**

```powershell
npm.cmd test -- --run client/src/features/organizations/organizationForm.test.ts client/src/features/policies/policyGroupForm.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add client/src/features/organizations client/src/pages/OrganizationsPage.tsx client/src/pages/EnterprisePoliciesPage.tsx
git commit -m "feat: complete enterprise account pages"
```

---

### Task 5: Consolidate management settings and read-only import review

**Files:**
- Create: `server/repositories/contracts/settingsRepository.ts`
- Create: `server/repositories/demo/settingsRepository.ts`
- Create: `server/repositories/supabase/settingsRepository.ts`
- Create: `server/repositories/settingsRepository.contract.test.ts`
- Create: `server/services/settingsService.ts`
- Create: `server/services/settingsService.test.ts`
- Create: `server/routers/settingsRouter.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/routers.ts`
- Create: `client/src/features/settings/PermissionSettings.tsx`
- Create: `client/src/features/settings/LineSettings.tsx`
- Create: `client/src/features/settings/NotificationSettings.tsx`
- Create: `client/src/features/settings/ImportSettings.tsx`
- Create: `client/src/features/settings/SettingsTabs.test.tsx`
- Modify: `client/src/pages/SettingsPage.tsx`
- Modify: `client/src/pages/ImportReviewPage.tsx`
- Modify: `client/src/components/DashboardLayout.tsx`

**Interfaces:**
- Consumes: sanitized settings function and existing legacy mapping preview/dry-run
- Produces: `settings.snapshot/saveNotifications/importPreview/importDryRun`

- [ ] **Step 1: Write failing security/markup tests**

```ts
it("redacts integration credentials for every role", async () => {
  const snapshot = await repository.snapshot();
  expect(JSON.stringify(snapshot)).not.toMatch(/access_token|refresh_token|client_secret|service_role/i);
});
```

```tsx
it("groups management routes in one collapsible navigation item", () => {
  const markup = renderToStaticMarkup(<DashboardLayout><div /></DashboardLayout>);
  expect(markup).toContain("管理設定");
  expect(markup).toContain("權限");
  expect(markup).toContain("LINE");
  expect(markup).toContain("通知");
  expect(markup).toContain("匯入設定");
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/settingsRepository.contract.test.ts server/services/settingsService.test.ts client/src/features/settings/SettingsTabs.test.tsx
```

Expected: FAIL because settings slices are absent.

- [ ] **Step 3: Implement sanitized settings and consolidated UI**

`settings.snapshot` is owner-only for LINE details and role-readable for the caller's capability matrix. `saveNotifications` is owner-only. Import preview/dry-run calls the existing read-only mapping functions and returns `canonicalWriteEnabled=false`; no mutation endpoint is exposed.

The sidebar contains one collapsible `管理設定` group with permission, LINE, notification and import entries. The LINE page displays configured/last-verified/outbound-disabled only. The permission page shows the locked role matrix. The import page requires a synthetic/local source and clearly labels Notion read-only.

- [ ] **Step 4: Run settings and full Wave 5 gate**

```powershell
npm.cmd test -- --run server/repositories/settingsRepository.contract.test.ts server/services/settingsService.test.ts client/src/features/settings/SettingsTabs.test.tsx server/_core/legacyMapping.test.ts
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
```

Expected: PASS; no secret text appears in snapshots/test output.

- [ ] **Step 5: Commit**

```powershell
git add server/repositories server/services/settingsService.ts server/services/settingsService.test.ts server/routers/settingsRouter.ts server/routers.ts client/src/features/settings client/src/pages/SettingsPage.tsx client/src/pages/ImportReviewPage.tsx client/src/components/DashboardLayout.tsx
git commit -m "feat: consolidate secure management settings"
```

## Wave 5 Acceptance

- Organizations, contacts and enterprise policies use formal repositories and owner-gated writes.
- Enterprise policy proposer is fixed to the selected organization.
- No member-roster CRUD is present.
- Settings never return credentials; LINE outbound remains false.
- Current role matrix is visible but not editable.
- Import preview/dry-run is read-only and cannot write canonical data or Notion.
- Sidebar contains one expandable management-settings group.
