# CRM Wave 4 Work Management and Claims Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver operational reminders, schedules and formal claim workflows, with claim attachments linked from Google Drive without moving or renaming existing Drive content.

**Architecture:** Shared state machines define permitted status changes. Repository/service layers enforce owner writes and use PostgreSQL RPCs for schedule completion, reminder dedup and claim transitions. A separate Drive adapter issues a short-lived Picker session, verifies selected metadata under an approved root and stores only Drive IDs/metadata in `documents`; development defaults to a no-write mock.

**Tech Stack:** TypeScript, Zod, tRPC, React, date-fns, Vitest, Supabase PostgreSQL/RPC with transaction-safe SQL assertions, Google Drive API/Picker.

## Global Constraints

- Waves 1 and 3 are required.
- Reminders and schedules are in-app only; do not send email or LINE and do not connect Google/Outlook Calendar.
- Drive development uses `DRIVE_PROVIDER=mock`. Existing personal Drive remains read-only; no live upload, rename, move, folder creation or sharing.
- No client-code, claim-code or automatic Drive-folder naming is introduced.
- Claim health/medical content and insurer acceptance numbers remain encrypted.
- Owner is the only current write role. Closed claims can be reopened only by owner with a non-empty reason.

---

### Task 1: Define work/claim contracts and state machines

**Files:**
- Create: `shared/crm/work.ts`
- Create: `shared/crm/claims.ts`
- Modify: `shared/crm/index.ts`
- Create: `server/domain/claimStateMachine.ts`
- Create: `server/domain/claimStateMachine.test.ts`
- Create: `server/domain/reminderDedup.ts`
- Create: `server/domain/reminderDedup.test.ts`

**Interfaces:**
- Consumes: common ID/date/money schemas
- Produces: reminder/schedule/claim DTOs, `canTransitionClaim`, `claimTransitionSchema`, `buildReminderDedupKey`

- [ ] **Step 1: Write failing state/dedup tests**

```ts
it.each([
  ["draft", "submitted", true],
  ["under_review", "supplement_required", true],
  ["approved", "paid", true],
  ["paid", "draft", false],
  ["closed", "under_review", true],
])("validates claim transition %s -> %s", (from, to, expected) => {
  expect(canTransitionClaim(from as ClaimStatus, to as ClaimStatus)).toBe(expected);
});

it("builds the same reminder key for the same workspace/source/date", () => {
  const input = { workspaceId: "workspace-1", sourceType: "policy_expiry", sourceId: "policy-1", dueAt: "2026-09-01T09:00:00+08:00", title: "續期提醒" };
  expect(buildReminderDedupKey(input)).toBe(buildReminderDedupKey({ ...input, title: "不同顯示文字" }));
});
```

- [ ] **Step 2: Run and confirm missing-module failure**

```powershell
npm.cmd test -- --run server/domain/claimStateMachine.test.ts server/domain/reminderDedup.test.ts
```

Expected: FAIL because modules are absent.

- [ ] **Step 3: Implement exact states and pure rules**

```ts
// shared/crm/work.ts
export const reminderStatusSchema = z.enum(["pending", "completed", "cancelled"]);
export const reminderSourceTypeSchema = z.enum(["manual", "policy_expiry", "birthday", "visit", "claim"]);
export const reminderSchema = z.object({
  id: crmIdSchema, clientId: crmIdSchema.nullable(), organizationId: crmIdSchema.nullable(), policyId: crmIdSchema.nullable(), caseId: crmIdSchema.nullable(),
  sourceType: reminderSourceTypeSchema, sourceId: crmIdSchema.nullable(), title: z.string().min(1), description: z.string().nullable(),
  dueAt: isoDateTimeSchema, status: reminderStatusSchema, postponedFrom: isoDateTimeSchema.nullable(), updatedAt: isoDateTimeSchema,
}).strict();
export const reminderSaveSchema = reminderSchema.omit({ id: true, status: true, postponedFrom: true, updatedAt: true }).extend({ id: crmIdSchema.optional(), expectedUpdatedAt: isoDateTimeSchema.optional() }).strict();
export const reminderStatusInputSchema = z.object({ id: crmIdSchema, action: z.enum(["complete", "postpone", "cancel"]), nextDueAt: isoDateTimeSchema.optional(), expectedUpdatedAt: isoDateTimeSchema }).strict();

export const scheduleStatusSchema = z.enum(["scheduled", "completed", "cancelled"]);
export const scheduleSchema = z.object({
  id: crmIdSchema, clientId: crmIdSchema.nullable(), householdId: crmIdSchema.nullable(), organizationId: crmIdSchema.nullable(),
  title: z.string().min(1), description: z.string().nullable(), location: z.string().nullable(), startAt: isoDateTimeSchema,
  endAt: isoDateTimeSchema.nullable(), status: scheduleStatusSchema, completedInteractionId: crmIdSchema.nullable(), updatedAt: isoDateTimeSchema,
}).strict();
export const scheduleSaveSchema = scheduleSchema.omit({ id: true, status: true, completedInteractionId: true, updatedAt: true }).extend({ id: crmIdSchema.optional(), expectedUpdatedAt: isoDateTimeSchema.optional() }).strict().superRefine((value, context) => {
  if ([value.clientId, value.householdId, value.organizationId].filter(Boolean).length > 1) context.addIssue({ code: "custom", message: "CRM_SCHEDULE_TARGET_COUNT" });
});
export const scheduleCompleteSchema = z.object({ id: crmIdSchema, expectedUpdatedAt: isoDateTimeSchema, interaction: interactionCreateSchema.omit({ clientId: true }).extend({ clientId: crmIdSchema.optional() }) }).strict();
```

```ts
// shared/crm/claims.ts
export const claimStatusSchema = z.enum(["draft", "submitted", "supplement_required", "under_review", "approved", "partially_approved", "rejected", "paid", "closed"]);
export type ClaimStatus = z.infer<typeof claimStatusSchema>;
export const claimSchema = z.object({
  id: crmIdSchema, clientId: crmIdSchema.nullable(), organizationId: crmIdSchema.nullable(), policyId: crmIdSchema.nullable(),
  acceptanceNumber: z.string().nullable(), currentStatus: claimStatusSchema, visitDate: isoDateSchema.nullable(),
  medicalSituation: z.string().nullable(), diseaseName: z.string().nullable(), surgeryName: z.string().nullable(), hospitalName: z.string().nullable(),
  medicalExpense: moneySchema.nullable(), requestedAmount: moneySchema.nullable(), approvedAmount: moneySchema.nullable(),
  submittedOn: isoDateSchema.nullable(), supplementedOn: isoDateSchema.nullable(), paidOn: isoDateSchema.nullable(), missingItems: z.array(z.string()), updatedAt: isoDateTimeSchema,
}).strict();
export const claimSaveSchema = claimSchema.omit({ id: true, currentStatus: true, paidOn: true, updatedAt: true }).extend({ id: crmIdSchema.optional(), expectedUpdatedAt: isoDateTimeSchema.optional() }).strict().superRefine((value, context) => {
  if ([value.clientId, value.organizationId].filter(Boolean).length !== 1) context.addIssue({ code: "custom", message: "CRM_CLAIM_TARGET_COUNT" });
});
export const claimTransitionSchema = z.object({ caseId: crmIdSchema, to: claimStatusSchema, reason: z.string().trim(), expectedUpdatedAt: isoDateTimeSchema }).strict();
export const driveDocumentSchema = z.object({ id: crmIdSchema, caseId: crmIdSchema, resourceId: z.string().min(1), resourceKind: z.enum(["file", "folder"]), displayName: z.string().min(1), mimeType: z.string().nullable(), sizeBytes: z.string().regex(/^\d+$/).nullable(), verifiedAt: isoDateTimeSchema }).strict();

const transitions: Record<ClaimStatus, readonly ClaimStatus[]> = {
  draft: ["submitted"],
  submitted: ["supplement_required", "under_review"],
  supplement_required: ["submitted", "under_review"],
  under_review: ["supplement_required", "approved", "partially_approved", "rejected"],
  approved: ["paid"],
  partially_approved: ["paid"],
  rejected: ["closed"],
  paid: ["closed"],
  closed: ["under_review"],
};
export const canTransitionClaim = (from: ClaimStatus, to: ClaimStatus) => transitions[from].includes(to);
```

```ts
export function buildReminderDedupKey(input: ReminderSourceIdentity): string {
  return [input.workspaceId, input.sourceType, input.sourceId, input.dueAt.slice(0, 10)].join(":");
}
```

Reminder status is `pending|completed|cancelled`; postponing changes `dueAt` and writes `postponedFrom`. Schedule status is `scheduled|completed|cancelled`; rescheduling writes original start/end to audit metadata.

- [ ] **Step 4: Run focused/type tests**

```powershell
npm.cmd test -- --run server/domain/claimStateMachine.test.ts server/domain/reminderDedup.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add shared/crm/work.ts shared/crm/claims.ts shared/crm/index.ts server/domain/claimStateMachine.ts server/domain/claimStateMachine.test.ts server/domain/reminderDedup.ts server/domain/reminderDedup.test.ts
git commit -m "feat: define work and claim state machines"
```

---

### Task 2: Add work/claim transaction RPCs and document metadata

**Files:**
- Create: `supabase/migrations/202608120004_work_management_claims.sql`
- Create: `supabase/tests/0012_work_management_claims_test.sql`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`
- Modify: `scripts/run-staging-security-matrix.test.ps1`

**Interfaces:**
- Consumes: reminders, schedules, interactions, service cases, claim details, documents
- Produces: status constraints, source/dedup fields, `complete_schedule_with_interaction`, `transition_claim_status`, `link_claim_drive_document`

- [ ] **Step 1: Write failing transactional security/state assertions**

```sql
begin;
create or replace function pg_temp.assert_true(condition boolean,message text)
returns void language plpgsql as $$ begin if condition is not true then raise exception 'ASSERTION FAILED: %',message; end if; end; $$;
create or replace function pg_temp.become_authenticated(user_id uuid)
returns void language plpgsql as $$ begin perform set_config('request.jwt.claims',json_build_object('sub',user_id,'role','authenticated')::text,true); end; $$;
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='reminders' and column_name='source_type'),'reminder source type exists');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='reminders' and column_name='dedup_key'),'reminder dedup key exists');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='schedules' and column_name='organization_id'),'existing enterprise schedule target remains available');
select pg_temp.assert_true(exists(select 1 from information_schema.columns where table_schema='public' and table_name='documents' and column_name='drive_link_verified_at'),'Drive verification timestamp exists');
select pg_temp.assert_true(to_regprocedure('public.complete_schedule_with_interaction(uuid,jsonb,timestamp with time zone)') is not null,'schedule completion RPC exists');
select pg_temp.assert_true(to_regprocedure('public.transition_claim_status(uuid,text,text,timestamp with time zone)') is not null,'claim transition RPC exists');
select pg_temp.assert_true(to_regprocedure('public.link_claim_drive_document(uuid,jsonb)') is not null,'Drive link RPC exists');

insert into auth.users(id,aud,role,email,encrypted_password,created_at,updated_at) values
('a1100000-0000-4000-8000-000000000001','authenticated','authenticated','wave4-owner@example.invalid','',now(),now()),
('a1100000-0000-4000-8000-000000000002','authenticated','authenticated','wave4-advisor@example.invalid','',now(),now())
on conflict(id) do nothing;
insert into public.workspaces(id,name) values
('a1200000-0000-4000-8000-000000000001','Synthetic Wave4'),
('a1200000-0000-4000-8000-000000000002','Synthetic Other Workspace')
on conflict(id) do nothing;
insert into public.workspace_members(workspace_id,user_id,role) values
('a1200000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000001','owner'),
('a1200000-0000-4000-8000-000000000001','a1100000-0000-4000-8000-000000000002','advisor')
on conflict(workspace_id,user_id) do nothing;
insert into public.clients(id,workspace_id,client_code,status,full_name) values
('a1300000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','W4-SYN-1','active','Synthetic Claim Client'),
('a1300000-0000-4000-8000-000000000002','a1200000-0000-4000-8000-000000000002','W4-SYN-2','active','Synthetic Other Client');
insert into public.service_cases(id,workspace_id,client_id,case_kind,current_status,updated_at) values
('a1400000-0000-4000-8000-000000000001','a1200000-0000-4000-8000-000000000001','a1300000-0000-4000-8000-000000000001','claim','paid',statement_timestamp()),
('a1400000-0000-4000-8000-000000000002','a1200000-0000-4000-8000-000000000002','a1300000-0000-4000-8000-000000000002','claim','paid',statement_timestamp());

set local role authenticated;
select pg_temp.become_authenticated('a1100000-0000-4000-8000-000000000001');
do $$ declare rejected boolean:=false; begin
  begin perform public.transition_claim_status('a1400000-0000-4000-8000-000000000001','draft','invalid',(select updated_at from public.service_cases where id='a1400000-0000-4000-8000-000000000001'));
  exception when others then rejected:=sqlerrm like '%CRM_CLAIM_TRANSITION%'; end;
  perform pg_temp.assert_true(rejected,'invalid transition rejected');
end $$;
select public.transition_claim_status('a1400000-0000-4000-8000-000000000001','closed','synthetic close',(select updated_at from public.service_cases where id='a1400000-0000-4000-8000-000000000001'));
select pg_temp.assert_true((select count(*) from public.case_status_history where case_id='a1400000-0000-4000-8000-000000000001' and status='closed')=1,'status and history committed together');
do $$ declare rejected boolean:=false; begin
  begin perform public.transition_claim_status('a1400000-0000-4000-8000-000000000002','closed','cross workspace',(select updated_at from public.service_cases where id='a1400000-0000-4000-8000-000000000002'));
  exception when others then rejected:=sqlerrm like '%CRM_NOT_FOUND%' or sqlerrm like '%CRM_CLAIM_SCOPE%'; end;
  perform pg_temp.assert_true(rejected,'cross-workspace claim rejected');
end $$;
select pg_temp.become_authenticated('a1100000-0000-4000-8000-000000000002');
do $$ declare rejected boolean:=false; begin
  begin perform public.transition_claim_status('a1400000-0000-4000-8000-000000000001','under_review','advisor reopen',(select updated_at from public.service_cases where id='a1400000-0000-4000-8000-000000000001'));
  exception when others then rejected:=sqlerrm like '%CRM_FORBIDDEN%'; end;
  perform pg_temp.assert_true(rejected,'advisor claim write rejected');
end $$;
rollback;
```

- [ ] **Step 2: Run security tests and confirm failure**

```powershell
npm.cmd run security:test:local
```

Expected: FAIL because new fields/functions are absent.

- [ ] **Step 3: Implement migration and guarded operations**

```sql
alter table public.reminders
  add column source_type text,
  add column source_id uuid,
  add column dedup_key text,
  add column postponed_from timestamptz,
  add column cancelled_at timestamptz,
  add column updated_at timestamptz not null default now(),
  add constraint reminder_status_valid check (status in ('pending','completed','cancelled'));
create unique index reminders_active_dedup_unique on public.reminders(workspace_id,dedup_key) where status='pending' and dedup_key is not null;

alter table public.schedules
  add constraint schedules_status_valid check (status in ('scheduled','completed','cancelled'));

alter table public.documents
  add column external_provider text not null default 'google_drive',
  add column drive_resource_kind text check (drive_resource_kind in ('file','folder')),
  add column drive_link_verified_at timestamptz;

alter table public.service_cases add constraint claim_case_status_valid check (
  case_kind <> 'claim' or current_status in ('draft','submitted','supplement_required','under_review','approved','partially_approved','rejected','paid','closed')
);
```

`complete_schedule_with_interaction` locks the schedule, verifies owner/workspace/version and `scheduled` status, inserts one interaction with the schedule's client/household target, updates the schedule to `completed` and sets `completed_interaction_id` in one transaction.

`transition_claim_status` locks the case, checks the exact transition table from Task 1, requires a reason when reopening `closed -> under_review`, updates `current_status`, inserts `case_status_history`, updates `paid_on` only for `paid`, and checks `expectedUpdatedAt`.

`link_claim_drive_document` accepts only server-verified metadata keys `driveFileId|driveFolderId|resourceKind|displayName|mimeType|sizeBytes|verifiedAt`, verifies the case/workspace/owner and inserts one `documents` row. It rejects URLs, public-sharing flags and plaintext claim content.

- [ ] **Step 4: Run schema/security/dry-run gates**

```powershell
npm.cmd run schema:validate
npm.cmd run security:test:local
npx.cmd --yes supabase@latest db push --linked --dry-run
```

Expected: PASS; dry run lists `202608120004_work_management_claims.sql` after prior waves.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/202608120004_work_management_claims.sql supabase/tests/0012_work_management_claims_test.sql scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1 scripts/run-staging-security-matrix.test.ps1
git commit -m "feat: add transactional work and claim workflows"
```

---

### Task 3: Implement reminder and schedule vertical slices

**Files:**
- Create: `server/repositories/contracts/workRepository.ts`
- Create: `server/repositories/demo/workRepository.ts`
- Create: `server/repositories/supabase/workRepository.ts`
- Create: `server/repositories/workRepository.contract.test.ts`
- Create: `server/services/workService.ts`
- Create: `server/services/workService.test.ts`
- Create: `server/routers/remindersRouter.ts`
- Create: `server/routers/schedulesRouter.ts`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/routers.ts`
- Modify: `server/db.ts`

**Interfaces:**
- Consumes: work contracts and reminder dedup helper
- Produces: reminder CRUD/status/postpone and schedule CRUD/status/complete APIs

- [ ] **Step 1: Write failing adapter/service tests**

```ts
it("deduplicates an automatic reminder without hiding a manual reminder", async () => {
  const ownerSession = { userId: "demo-owner", workspaceId: "demo-workspace", role: "owner" } as const;
  const sourceReminder = { sourceType: "policy_expiry" as const, sourceId: "policy-1", title: "Synthetic Renewal", description: null, clientId: "client-1", organizationId: null, policyId: "policy-1", caseId: null, dueAt: "2026-09-01T09:00:00+08:00" };
  await service.ensureAutomaticReminder(ownerSession, sourceReminder);
  await service.ensureAutomaticReminder(ownerSession, sourceReminder);
  expect(repository.create).toHaveBeenCalledTimes(1);
});

it("completes a schedule through one RPC and returns its interaction", async () => {
  const result = await formal.completeSchedule({ id: "schedule-1", expectedUpdatedAt: "2026-08-12T00:00:00.000Z", interaction: { channel: "visit", occurredAt: "2026-08-12T10:00:00+08:00", subject: "Synthetic Visit" } });
  expect(result.completedInteractionId).toMatch(/[0-9a-f-]{36}/);
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run server/repositories/workRepository.contract.test.ts server/services/workService.test.ts
```

Expected: FAIL because work modules are absent.

- [ ] **Step 3: Implement repository/service/router slices**

```ts
export interface WorkRepository {
  listReminders(input: ReminderListInput): Promise<ReminderDto[]>;
  saveReminder(input: ReminderSaveInput): Promise<ReminderDto>;
  changeReminder(input: ReminderStatusInput): Promise<ReminderDto>;
  listSchedules(input: ScheduleListInput): Promise<ScheduleDto[]>;
  saveSchedule(input: ScheduleSaveInput): Promise<ScheduleDto>;
  completeSchedule(input: ScheduleCompleteInput): Promise<ScheduleDto>;
}
```

Use owner procedures for every mutation and read procedures for list/get. Formal status changes use RPCs where a second record/audit is involved. Replace old inline reminder/schedule routers and leave calendar-authorization routes disabled with `CRM_EXTERNAL_CALENDAR_DISABLED`.

- [ ] **Step 4: Run work tests and types**

```powershell
npm.cmd test -- --run server/repositories/workRepository.contract.test.ts server/services/workService.test.ts server/_core/demoStore.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/repositories server/services/workService.ts server/services/workService.test.ts server/routers/remindersRouter.ts server/routers/schedulesRouter.ts server/routers.ts server/db.ts
git commit -m "feat: add reminder and schedule services"
```

---

### Task 4: Build reminder dashboard and schedule views

**Files:**
- Create: `client/src/features/reminders/ReminderList.tsx`
- Create: `client/src/features/reminders/ReminderDialog.tsx`
- Create: `client/src/features/reminders/reminderViewModel.test.ts`
- Create: `client/src/features/schedules/ScheduleCalendar.tsx`
- Create: `client/src/features/schedules/ScheduleDialog.tsx`
- Create: `client/src/features/schedules/scheduleCalendar.ts`
- Create: `client/src/features/schedules/scheduleCalendar.test.ts`
- Modify: `client/src/pages/RemindersPage.tsx`
- Modify: `client/src/pages/SchedulesPage.tsx`

**Interfaces:**
- Consumes: reminder/schedule tRPC APIs
- Produces: reminder lifecycle UI and list/day/week/month schedule UI

- [ ] **Step 1: Write failing calendar/reminder tests**

```ts
it("places an overnight item in both affected day columns", () => {
  const schedule = { id: "schedule-1", clientId: "client-1", householdId: null, organizationId: null, title: "Synthetic Overnight", description: null, location: null, startAt: "2026-08-12T23:00:00+08:00", endAt: "2026-08-13T01:00:00+08:00", status: "scheduled" as const, completedInteractionId: null, updatedAt: "2026-08-12T00:00:00.000Z" };
  const days = layoutScheduleDays(schedule, "Asia/Taipei");
  expect(days).toEqual(["2026-08-12", "2026-08-13"]);
});

it("postpone keeps status pending and records the previous due time", () => {
  const reminder = { id: "reminder-1", clientId: "client-1", organizationId: null, policyId: null, caseId: null, sourceType: "manual" as const, sourceId: null, title: "Synthetic Reminder", description: null, dueAt: "2026-08-12T09:00:00+08:00", status: "pending" as const, postponedFrom: null, updatedAt: "2026-08-12T00:00:00.000Z" };
  const nextDue = "2026-08-13T09:00:00+08:00";
  expect(postponeReminder(reminder, nextDue)).toMatchObject({ status: "pending", postponedFrom: reminder.dueAt, dueAt: nextDue });
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run client/src/features/reminders/reminderViewModel.test.ts client/src/features/schedules/scheduleCalendar.test.ts
```

Expected: FAIL because features are absent.

- [ ] **Step 3: Implement pages and states**

Reminders provide filters, create/edit, complete, postpone and cancel actions. Source reminders show a source badge and cannot be duplicated manually with the same source identity/date.

Schedules provide list/day/week/month tabs using `date-fns`, local timezone labels, client/organization linking and complete/cancel/reschedule actions. No external calendar button is rendered. Both pages retain entered form values on API errors and show loading/empty/permission states.

```ts
export function postponeReminder(reminder: ReminderDto, nextDue: string): ReminderDto {
  return { ...reminder, status: "pending", postponedFrom: reminder.dueAt, dueAt: nextDue };
}

export function layoutScheduleDays(schedule: ScheduleDto, timezone: string): string[] {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  const start = formatter.format(new Date(schedule.startAt));
  const end = formatter.format(new Date(schedule.endAt ?? schedule.startAt));
  const result: string[] = [];
  for (let cursor = new Date(`${start}T00:00:00Z`); cursor <= new Date(`${end}T00:00:00Z`); cursor.setUTCDate(cursor.getUTCDate() + 1)) result.push(cursor.toISOString().slice(0, 10));
  return result;
}
```

- [ ] **Step 4: Run UI and type tests**

```powershell
npm.cmd test -- --run client/src/features/reminders/reminderViewModel.test.ts client/src/features/schedules/scheduleCalendar.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add client/src/features/reminders client/src/features/schedules client/src/pages/RemindersPage.tsx client/src/pages/SchedulesPage.tsx
git commit -m "feat: complete reminder and schedule pages"
```

---

### Task 5: Add the safe Google Drive adapter and claim API

**Files:**
- Create: `server/integrations/drive/driveAdapter.ts`
- Create: `server/integrations/drive/mockDriveAdapter.ts`
- Create: `server/integrations/drive/googleDriveAdapter.ts`
- Create: `server/integrations/drive/driveAdapter.test.ts`
- Create: `server/repositories/contracts/claimRepository.ts`
- Create: `server/repositories/demo/claimRepository.ts`
- Create: `server/repositories/supabase/claimRepository.ts`
- Create: `server/repositories/claimRepository.contract.test.ts`
- Create: `server/services/claimService.ts`
- Create: `server/services/claimService.test.ts`
- Create: `server/routers/claimsRouter.ts`
- Modify: `server/_core/env.ts`
- Modify: `.env.example`
- Modify: `server/repositories/createRepositories.ts`
- Modify: `server/routers.ts`

**Interfaces:**
- Consumes: claim contracts, field protection, Drive root configuration
- Produces: claim list/get/save/transition, `createPickerSession`, `linkDriveResource`, `listDocuments`

- [ ] **Step 1: Write failing Drive and claim tests**

```ts
it("mock Drive verifies a synthetic file without writing", async () => {
  const mockDrive = createMockDriveAdapter([{ id: "mock-file-1", name: "synthetic.pdf", mimeType: "application/pdf", parents: ["mock-root"], size: "100" }]);
  const result = await mockDrive.verifySelection({ resourceId: "mock-file-1", rootFolderId: "mock-root" });
  expect(result).toMatchObject({ resourceKind: "file", writePerformed: false });
});

it("rejects a selected item outside the configured claim root", async () => {
  const googleDrive = createGoogleDriveAdapter({
    fetch: async (input) => new Response(JSON.stringify(String(input).includes("outside")
      ? { id: "outside", name: "outside.pdf", mimeType: "application/pdf", parents: ["other-root"], trashed: false }
      : { id: "other-root", name: "Other", mimeType: "application/vnd.google-apps.folder", parents: [], trashed: false }), { status: 200 }),
    getAccessToken: async () => ({ accessToken: "synthetic-short-lived", expiresAt: "2026-08-12T01:00:00.000Z" }),
  });
  await expect(googleDrive.verifySelection({ resourceId: "outside", rootFolderId: "approved-root" })).rejects.toMatchObject({ code: "DRIVE_OUTSIDE_ROOT" });
});

it("never logs health details on an upstream error", async () => {
  const logger = { error: vi.fn() };
  const service = createClaimService({ claims: { save: vi.fn().mockRejectedValue({ code: "UPSTREAM_UNAVAILABLE" }) } as never, drive: createMockDriveAdapter([]), logger });
  const ownerSession = { userId: "demo-owner", workspaceId: "demo-workspace", role: "owner" } as const;
  const syntheticHealthInput = claimSaveSchema.parse({ clientId: "client-1", organizationId: null, policyId: null, acceptanceNumber: null, visitDate: "2026-08-12", medicalSituation: "合成病況", diseaseName: null, surgeryName: null, hospitalName: null, medicalExpense: null, requestedAmount: null, approvedAmount: null, submittedOn: null, supplementedOn: null, missingItems: [] });
  await service.saveClaim(ownerSession, syntheticHealthInput).catch(() => undefined);
  expect(logger.error).not.toHaveBeenCalledWith(expect.stringContaining("合成病況"));
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run server/integrations/drive/driveAdapter.test.ts server/repositories/claimRepository.contract.test.ts server/services/claimService.test.ts
```

Expected: FAIL because Drive/claim modules are absent.

- [ ] **Step 3: Implement adapters and claim router**

```ts
export interface DriveAdapter {
  createPickerSession(input: { rootFolderId: string }): Promise<{ accessToken: string; expiresAt: string; rootFolderId: string; appId: string; developerKey: string }>;
  verifySelection(input: { resourceId: string; rootFolderId: string }): Promise<VerifiedDriveResource>;
}
```

Export `createMockDriveAdapter(seed)` and `createGoogleDriveAdapter(dependencies)` with the signatures used in the test. The mock returns only IDs beginning `mock-` and never calls network. The Google adapter uses the minimal `drive.file` Picker scope, exchanges the encrypted server-side refresh token for a short-lived access token, calls Drive `files.get(fields=id,name,mimeType,size,parents,trashed)`, traverses parents until the configured root is found, rejects trashed/outside-root resources, and returns metadata without web/share links. If parent verification is not possible under the granted scope, fail with `DRIVE_SCOPE_INSUFFICIENT`; do not silently request a broader scope. It exposes no refresh/client secret.

Add only variable names and non-secret descriptions to `.env.example`: `DRIVE_PROVIDER=mock`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_DEVELOPER_KEY`, `GOOGLE_DRIVE_PERSONAL_CLAIMS_ROOT_ID`, and `GOOGLE_DRIVE_ENTERPRISE_CLAIMS_ROOT_ID`. The OAuth client secret and refresh token are secret-manager references stored server-side, never `.env.example` values.

`ClaimRepository` reads `service_cases + claim_details + history + documents`; saves encrypted medical details; transitions through the RPC; and links only metadata returned by `verifySelection` through `link_claim_drive_document`. `claimsRouter` uses owner procedures for save/transition/picker/link and read procedures for list/get/documents.

`ClaimService` chooses `GOOGLE_DRIVE_PERSONAL_CLAIMS_ROOT_ID` for a client-targeted case and `GOOGLE_DRIVE_ENTERPRISE_CLAIMS_ROOT_ID` for an organization-targeted case. It never offers or searches the sibling folders `同業協助代送案件` or `學團理賠` in this wave.

- [ ] **Step 4: Run Drive/claim/security tests**

```powershell
npm.cmd test -- --run server/integrations/drive/driveAdapter.test.ts server/repositories/claimRepository.contract.test.ts server/services/claimService.test.ts server/_core/fieldProtection.test.ts
npm.cmd run check
```

Expected: PASS with `DRIVE_PROVIDER=mock`; no network or Drive write occurs.

- [ ] **Step 5: Commit**

```powershell
git add server/integrations/drive server/repositories server/services/claimService.ts server/services/claimService.test.ts server/routers/claimsRouter.ts server/_core/env.ts .env.example server/routers.ts
git commit -m "feat: add safe claim and Drive linking APIs"
```

---

### Task 6: Build formal claim workflow and Drive Picker UI

**Files:**
- Create: `client/src/features/claims/ClaimList.tsx`
- Create: `client/src/features/claims/ClaimEditor.tsx`
- Create: `client/src/features/claims/ClaimStatusTimeline.tsx`
- Create: `client/src/features/claims/ClaimDocuments.tsx`
- Create: `client/src/features/claims/drivePicker.ts`
- Create: `client/src/features/claims/claimViewModel.test.ts`
- Modify: `client/src/pages/ClaimRecordsPage.tsx`

**Interfaces:**
- Consumes: claim tRPC API and Picker session
- Produces: claim list/detail/edit/status/document-link experience

- [ ] **Step 1: Write failing view-model tests**

```ts
it("offers only valid next states", () => {
  expect(nextClaimActions("under_review").map(action => action.to)).toEqual(["supplement_required", "approved", "partially_approved", "rejected"]);
});

it("requires a reason to reopen a closed claim", () => {
  expect(validateTransition({ from: "closed", to: "under_review", reason: "" })).toEqual({ reason: "請填寫重新開啟原因" });
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run client/src/features/claims/claimViewModel.test.ts
```

Expected: FAIL because claim feature modules are absent.

- [ ] **Step 3: Implement claim page and read-only Picker linking**

The page shows filters, case summary, approved/requested amounts, current state, history timeline and document links. Status actions come only from the state machine. Picker loads only after an owner clicks “連結 Drive 檔案”, receives a short-lived session, restricts navigation to the configured root where supported, then submits the selected ID to server verification. Do not render upload, move, rename, delete, create-folder or public-share actions.

Map legacy demo `pending` to `under_review`; preserve `approved`, `rejected` and `paid` meanings.

- [ ] **Step 4: Run UI and full Wave 4 gate**

```powershell
npm.cmd test -- --run client/src/features/claims/claimViewModel.test.ts
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
```

Expected: PASS; tests confirm `DRIVE_PROVIDER=mock` and zero Drive write calls.

- [ ] **Step 5: Commit**

```powershell
git add client/src/features/claims client/src/pages/ClaimRecordsPage.tsx
git commit -m "feat: complete formal claim workflow"
```

## Wave 4 Acceptance

- Reminders deduplicate source events and support complete/postpone/cancel.
- Schedules support list/day/week/month and transactionally create interaction summaries on completion.
- Claim status/history changes are atomic and follow the exact state table.
- Medical and acceptance data remain protected.
- Development Drive behavior is read-only/mock; no existing file/folder is changed.
- CRM stores only verified Drive IDs and metadata, never a public link.
- No external notification or calendar integration is enabled.
