# CRM Message Library Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import the verified 1,224 A1-A9 insurance messages and complete A10 guide into `insurance_crm`, then expose owner-only library, import-review, recommendation, favorite, recent-use, personalization, and copy workflows without enabling outbound LINE delivery.

**Architecture:** Keep the existing website and source bundle read-only. A Python preflight builds a deterministic, hash-bound manifest from SQLite/JSON/CSV plus A10 Markdown; owner-only tRPC procedures and an authenticated Supabase REST adapter persist preview receipts and call explicit owner-checked PostgreSQL RPCs for atomic apply. Import mutation RPCs use `SECURITY DEFINER` with `search_path=public, pg_temp`, explicit owner/workspace predicates, and no direct receipt-table INSERT/UPDATE grant; row-state RPCs remain policy-backed. The CRM UI consumes one workspace-scoped message API from the full library, client detail, reminders, and schedules; deterministic rules explain every recommendation and never infer missing sensitive attributes.

**Tech Stack:** TypeScript 5.9, React 19, Vite 7, tRPC 11, Vitest 2, Python 3 standard library, Supabase/PostgreSQL, PostgREST, PowerShell, Tailwind CSS 4, shadcn/Radix components.

**Spec:** `docs/superpowers/specs/2026-08-13-message-library-integration-design.md`

## Global Constraints

- Formal A1-A9 source: `C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫交付包\insurance_messages.sqlite3`.
- Cross-check copies: delivery `messages.json`, delivery `messages.csv`, and source-project `app/data/messages.json`.
- Delivery ZIP: `C:\Users\law67\OneDrive\文件\CRM客戶資料\insurance-message-database-package.zip`; required SHA-256 is `3D83DEB31F032CC47E916E80C967E9F916918C1AD657D6E91F968ED34A004445`.
- Expected data: exactly 1,224 rows, IDs `msg-0001` through `msg-1224`, and book counts A1 211, A2 152, A3 108, A4 129, A5 91, A6 124, A7 166, A8 121, A9 122.
- A10 is a separate 14-page guide; it never increments the 1,224 message count.
- Source SQLite, JSON, CSV, ZIP, PDFs, Markdown, and old website remain read-only.
- Every persisted row is workspace-scoped; current access is owner-only with forced RLS.
- Preview writes only an import receipt. Apply requires an approved receipt bound to the exact manifest SHA-256.
- Apply is idempotent and atomic; missing source rows never delete or archive existing CRM messages.
- Audit stores IDs, hashes, changed field names, and masked summaries, never full personalized drafts or customer-sensitive values.
- Version 1 recommendations are deterministic and explainable; no external LLM call is permitted.
- A5 appears only after an explicit manual-event selection.
- No `broadcast.send`, `pushMessage`, automatic reply, proactive delivery, batch delivery, or arbitrary recipient input is implemented.
- Direct LINE delivery stays disabled until the separate A15/A16 runtime gates and human-confirmation workflow pass.
- Use the bundled Python executable at `C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe` on this Windows workstation.

## File and Module Map

### Database and security

- `supabase/migrations/20260825010856_message_library.sql`: tables, indexes, RLS, immutable workspace triggers, audit triggers, preview/approve/apply RPCs, favorite/use RPCs, and grants.
- `supabase/migrations/20260825010905_message_library_rule_review.sql`: owner-only review/activation RPC added after the base import boundary is committed.
- `supabase/tests/0010_message_library_security_test.sql`: owner/non-owner/cross-workspace/anonymous matrix, import hash gate, rollback, idempotency, and redacted audit assertions.
- `scripts/validate-schema.mjs`: static migration assertions for all new tables, policies, RPC privilege boundaries, and indexes.
- `scripts/Run-LocalSecurityTests.ps1`: adds test 0009 to the local runtime matrix.
- `scripts/run-staging-security-matrix.ps1`: adds test 0009 and its PASS marker to staging verification.

### Source preflight and manifests

- `scripts/message_library_source.py`: read-only SQLite/JSON/CSV loading, normalization, row/content hashing, and fixed-count validation.
- `scripts/message_library_source_test.py`: corrupted-source, drift, duplicate, blank, count, and happy-path tests.
- `scripts/message_library_a10.py`: parses source-page markers from normalized A10 Markdown and produces stable guide sections.
- `scripts/message_library_a10_test.py`: verifies 14-page traceability, stable section IDs, footer removal, and non-empty bodies.
- `config/message-library/a10-rule-candidates.json`: non-sensitive deterministic candidates derived from A10; every row imports inactive.
- `scripts/build_message_library_manifest.py`: combines A1-A9 records and A10 guide sections into one canonical JSON manifest.
- `scripts/build_message_library_manifest_test.py`: verifies deterministic output, safe output location, and no source mutation.
- `tmp/message-library-import/manifest.json`: ignored local artifact produced by the preflight; never committed.

### Server domain and data access

- `server/_core/ownerGuard.ts`: one fail-closed application owner check.
- `server/_core/ownerGuard.test.ts`: owner identity unit tests.
- `server/_core/messageLibraryManifest.ts`: Zod schema, controlled-path loading, and SHA-256 revalidation for the local manifest.
- `server/_core/messageLibraryManifest.test.ts`: path, schema, hash, and mutation-after-read tests.
- `server/_core/messageLibraryRest.ts`: focused PostgREST/RPC client for message rows, states, guides, rules, and import receipts.
- `server/_core/messageLibraryRest.test.ts`: request scoping, upstream-error redaction, preview/approve/apply, favorites, and pagination tests.
- `server/messageLibraryRecommendation.ts`: deterministic recommendation engine and reasons.
- `server/messageLibraryRecommendation.test.ts`: A1-A9 routing, missing-data, A5 manual-event, and ordering tests.
- `server/messageLibrary.ts`: provider-facing functions used by tRPC; refuses non-Supabase formal writes.
- `server/routers.ts`: message library, guide, recommendation, and import procedures.
- `server/_core/env.ts`: controlled manifest path setting only; no source path is accepted from the browser.

### Client

- `client/src/pages/MessageLibraryPage.tsx`: full library route and query-state coordinator.
- `client/src/components/message-library/MessageLibraryFilters.tsx`: book -> chapter -> section cascade and search input.
- `client/src/components/message-library/MessageScriptCard.tsx`: message summary, favorite, open, and copy actions.
- `client/src/components/message-library/MessageEditorDialog.tsx`: transient customer/signature personalization and copy workflow.
- `client/src/components/message-library/MessageGuidePanel.tsx`: A10 guide navigation and content.
- `client/src/components/message-library/MessageRecommendations.tsx`: reusable 3-5 item recommendation panel.
- `client/src/components/message-library/messageLibraryUi.test.tsx`: server-rendered UI contract tests.
- `client/src/pages/MessageLibraryPage.test.tsx`: filter-state and empty-state pure helper tests.
- `client/src/pages/ClientDetailPage.tsx`: client recommendation entry.
- `client/src/pages/RemindersPage.tsx`: reminder recommendation action.
- `client/src/pages/SchedulesPage.tsx`: schedule recommendation action.
- `client/src/pages/ImportReviewPage.tsx`: message-library preview, approval, apply, and readback receipt panel.
- `client/src/App.tsx`: `/message-library` route.
- `client/src/components/DashboardLayout.tsx`: visible desktop/mobile navigation item.

### Verification and documentation

- `scripts/message-library-staging-readback.ts`: owner-authenticated count/hash/readback smoke test.
- `scripts/run-message-library-staging-readback.ps1`: preview/confirm gate and redacted evidence writer.
- `scripts/run-message-library-staging-readback.test.ps1`: guardrail tests.
- `docs/MESSAGE_LIBRARY_IMPORT_RUNBOOK.md`: exact local preview, human approval, staging apply, rollback, and evidence workflow.

---

## Phase 1 — Data and Security Foundation

### Task 1: Add message-library schema, owner-only RLS, and atomic RPC boundaries

**Files:**
- Create: `supabase/migrations/20260825010856_message_library.sql`
- Test: `supabase/tests/0010_message_library_security_test.sql`

**Interfaces:**
- Consumes: `public.workspaces`, `public.workspace_members`, `public.app_role`, `public.has_workspace_role(uuid, app_role[])`, `public.guard_workspace_id()`, `public.set_updated_at()`, and `public.write_row_audit()`.
- Produces: tables `message_scripts`, `message_script_user_state`, `message_script_import_runs`, `message_library_guides`, `message_script_recommendation_rules`; RPCs `create_message_script_import_preview`, `approve_message_script_import`, `apply_message_script_import`, `fail_message_script_import`, `set_message_script_favorite`, and `mark_message_script_used`.

- [ ] **Step 1: Write the failing SQL security matrix skeleton**

Create `supabase/tests/0010_message_library_security_test.sql` with synthetic workspaces and explicit assertions:

```sql
begin;

create or replace function pg_temp.message_assert(ok boolean, label text)
returns void language plpgsql as $$
begin
  if not ok then raise exception 'ASSERTION FAILED: %', label; end if;
end;
$$;

select pg_temp.message_assert(
  to_regclass('public.message_scripts') is not null,
  'message_scripts exists'
);

select pg_temp.message_assert(
  (select relrowsecurity and relforcerowsecurity
   from pg_class where oid = 'public.message_scripts'::regclass),
  'message_scripts forces RLS'
);

raise notice 'MESSAGE LIBRARY SECURITY MATRIX PASSED';
rollback;
```

- [ ] **Step 2: Run the SQL test and verify the expected failure**

Start/reset the local stack with the existing runner, then execute test 0009 directly because Task 2 has not registered it yet:

```powershell
npm.cmd run security:test:local
Get-Content -Raw -LiteralPath 'supabase\tests\0010_message_library_security_test.sql' | docker exec -i supabase_db_insurance-crm-local psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

Expected: FAIL because `public.message_scripts` and the new RPCs do not exist.

- [ ] **Step 3: Create the five tables, constraints, and indexes**

Implement `supabase/migrations/20260825010856_message_library.sql` with these exact core shapes:

```sql
begin;

create table public.message_scripts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  source_system text not null check (source_system = 'insurance_message_library_v1'),
  source_record_id text not null check (source_record_id ~ '^msg-[0-9]{4}$'),
  source_book_code text not null check (source_book_code in ('A1','A2','A3','A4','A5','A6','A7','A8','A9')),
  category text not null check (btrim(category) <> ''),
  display_icon text not null default '',
  chapter text not null check (btrim(chapter) <> ''),
  section text not null check (btrim(section) <> ''),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  source_page integer not null check (source_page > 0),
  sort_order integer not null check (sort_order > 0),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (workspace_id, source_system, source_record_id),
  unique (id, workspace_id)
);

create table public.message_script_user_state (
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  message_script_id uuid not null,
  is_favorite boolean not null default false,
  last_used_at timestamptz,
  use_count integer not null default 0 check (use_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id, message_script_id),
  foreign key (message_script_id, workspace_id)
    references public.message_scripts(id, workspace_id) on delete cascade
);

create table public.message_script_import_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  source_format text not null check (source_format = 'sqlite-json-csv-a10-markdown'),
  status text not null check (status in ('previewed','approved','applied','failed')),
  source_count integer not null,
  inserted_count integer not null default 0,
  updated_count integer not null default 0,
  unchanged_count integer not null default 0,
  rejected_count integer not null default 0,
  warning_count integer not null default 0,
  book_counts jsonb not null,
  guide_section_count integer not null default 0,
  validation_summary jsonb not null,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  applied_by uuid references auth.users(id),
  applied_at timestamptz,
  error_summary text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.message_library_guides (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  guide_code text not null check (guide_code = 'A10'),
  source_section_id text not null,
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  source_page integer not null check (source_page between 1 and 14),
  sort_order integer not null check (sort_order > 0),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, guide_code, source_section_id)
);

create table public.message_script_recommendation_rules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  source_reference text not null,
  rule_key text not null,
  trigger_type text not null check (trigger_type in ('client','reminder','schedule','claim','organization','manual_event')),
  conditions jsonb not null default '{"version":1}'::jsonb,
  book_code text not null check (book_code in ('A1','A2','A3','A4','A5','A6','A7','A8','A9')),
  chapter text,
  section text,
  priority integer not null default 100,
  reason_template text not null check (btrim(reason_template) <> ''),
  is_active boolean not null default false,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, source_reference, rule_key)
);

create index message_scripts_filter_idx
  on public.message_scripts(workspace_id, source_book_code, chapter, section, is_active, sort_order);
create index message_scripts_search_idx
  on public.message_scripts using gin
  (to_tsvector('simple', title || ' ' || body || ' ' || category || ' ' || chapter || ' ' || section));
create index message_user_recent_idx
  on public.message_script_user_state(workspace_id, user_id, last_used_at desc);
create index message_import_created_idx
  on public.message_script_import_runs(workspace_id, created_at desc);
create index message_guides_order_idx
  on public.message_library_guides(workspace_id, guide_code, sort_order);
create index message_rules_match_idx
  on public.message_script_recommendation_rules(workspace_id, trigger_type, is_active, priority);
```

- [ ] **Step 4: Add owner-only RLS, immutable workspace IDs, timestamps, and redacted row audit**

For all five tables, enable and force RLS. Create `SELECT`, `INSERT`, and `UPDATE` policies using only `array['owner']::public.app_role[]`; do not create DELETE policies. Attach existing triggers:

```sql
alter table public.message_scripts enable row level security;
alter table public.message_scripts force row level security;

create policy message_scripts_select_owner
on public.message_scripts for select to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_scripts_insert_owner
on public.message_scripts for insert to authenticated
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_scripts_update_owner
on public.message_scripts for update to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])))
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create trigger message_scripts_workspace_immutable
before update on public.message_scripts
for each row execute function public.guard_workspace_id();

create trigger message_scripts_set_updated_at
before update on public.message_scripts
for each row execute function public.set_updated_at();

create trigger message_scripts_write_audit
after insert or update or delete on public.message_scripts
for each row execute function public.write_row_audit();
```

Repeat the same owner-only policy pattern and applicable triggers for the other four tables. For `message_script_user_state`, every `USING` and `WITH CHECK` expression must additionally require `user_id = (select auth.uid())`. Grant only the verbs used by the policies to `authenticated`; revoke all from `anon` and revoke DELETE from `authenticated`.

- [ ] **Step 5: Add guarded import and user-state RPCs**

Use `SECURITY DEFINER` for the four import mutation RPCs (`preview`, `approve`, `apply`, `fail`) with `set search_path = public, pg_temp`, explicit `auth.uid()` owner checks, and workspace predicates on every read/write. Remove direct authenticated INSERT/UPDATE grants on the receipt table. Keep the two user-state RPCs `SECURITY INVOKER` with the same owner check and RLS. Use these exact signatures:

```sql
public.create_message_script_import_preview(uuid,text,text,integer,jsonb,integer,integer,integer,integer,integer,integer,jsonb)
public.approve_message_script_import(uuid,uuid,text)
public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb)
public.fail_message_script_import(uuid,uuid,text)
public.set_message_script_favorite(uuid,uuid,boolean)
public.mark_message_script_used(uuid,uuid)
```

`apply_message_script_import` accepts `p_messages jsonb`, `p_guides jsonb`, and `p_rule_candidates jsonb`, rechecks approved `manifest_sha256`, processes rows inside one PostgreSQL transaction, uses `ON CONFLICT`, and updates the receipt only after readback counts pass. `fail_message_script_import` is a separate owner-only call made after an apply transaction rolls back; it stores a fixed, sanitized error code such as `atomic_apply_failed`, never an upstream body or message text.

Core boundary:

```sql
create or replace function public.apply_message_script_import(
  p_workspace_id uuid,
  p_import_run_id uuid,
  p_manifest_sha256 text,
  p_messages jsonb,
  p_guides jsonb,
  p_rule_candidates jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  approved_run public.message_script_import_runs;
  inserted_before integer;
  updated_before integer;
  unchanged_before integer;
  active_after integer;
  guide_after integer;
  rule_after integer;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then raise exception 'not authorized'; end if;

  select * into approved_run
  from public.message_script_import_runs
  where id = p_import_run_id
    and workspace_id = p_workspace_id
    and status = 'approved'
    and manifest_sha256 = p_manifest_sha256
    and expires_at > now()
  for update;
  if not found then raise exception 'approved import receipt not found'; end if;

  if jsonb_array_length(p_messages) <> 1224 then
    raise exception 'message count mismatch';
  end if;

  select
    count(*) filter (where current.id is null),
    count(*) filter (
      where current.id is not null
        and (
          current.content_hash is distinct from source.content_hash
          or not current.is_active
          or current.archived_at is not null
        )
    ),
    count(*) filter (
      where current.id is not null
        and current.content_hash = source.content_hash
        and current.is_active
        and current.archived_at is null
    )
  into inserted_before, updated_before, unchanged_before
  from jsonb_to_recordset(p_messages) as source(
    source_record_id text, source_book_code text, category text,
    display_icon text, chapter text, section text, title text, body text,
    source_page integer, sort_order integer, content_hash text
  )
  left join public.message_scripts current
    on current.workspace_id = p_workspace_id
   and current.source_system = 'insurance_message_library_v1'
   and current.source_record_id = source.source_record_id;

  insert into public.message_scripts (
    workspace_id, source_system, source_record_id, source_book_code,
    category, display_icon, chapter, section, title, body,
    source_page, sort_order, content_hash, is_active
  )
  select p_workspace_id, 'insurance_message_library_v1',
    source_record_id, source_book_code, category, display_icon,
    chapter, section, title, body, source_page, sort_order, content_hash, true
  from jsonb_to_recordset(p_messages) as source(
    source_record_id text, source_book_code text, category text,
    display_icon text, chapter text, section text, title text, body text,
    source_page integer, sort_order integer, content_hash text
  )
  on conflict (workspace_id, source_system, source_record_id) do update set
    source_book_code = excluded.source_book_code,
    category = excluded.category,
    display_icon = excluded.display_icon,
    chapter = excluded.chapter,
    section = excluded.section,
    title = excluded.title,
    body = excluded.body,
    source_page = excluded.source_page,
    sort_order = excluded.sort_order,
    content_hash = excluded.content_hash,
    is_active = true,
    archived_at = null
  where public.message_scripts.content_hash is distinct from excluded.content_hash
     or not public.message_scripts.is_active
     or public.message_scripts.archived_at is not null;

  update public.message_library_guides existing
  set is_active = false, updated_at = now()
  where existing.workspace_id = p_workspace_id
    and existing.guide_code = 'A10'
    and not exists (
      select 1
      from jsonb_to_recordset(p_guides) as incoming(source_section_id text)
      where incoming.source_section_id = existing.source_section_id
    );

  insert into public.message_library_guides (
    workspace_id, guide_code, source_section_id, title, body,
    source_page, sort_order, content_hash, is_active
  )
  select p_workspace_id, 'A10', source_section_id, title, body,
    source_page, sort_order, content_hash, true
  from jsonb_to_recordset(p_guides) as guide(
    source_section_id text, title text, body text,
    source_page integer, sort_order integer, content_hash text
  )
  on conflict (workspace_id, guide_code, source_section_id) do update set
    title = excluded.title, body = excluded.body,
    source_page = excluded.source_page, sort_order = excluded.sort_order,
    content_hash = excluded.content_hash, is_active = true
  where public.message_library_guides.content_hash is distinct from excluded.content_hash
     or not public.message_library_guides.is_active;

  update public.message_script_recommendation_rules existing
  set is_active = false,
      reviewed_by = null,
      reviewed_at = null,
      updated_at = now()
  where existing.workspace_id = p_workspace_id
    and existing.source_reference = 'A10'
    and not exists (
      select 1
      from jsonb_to_recordset(p_rule_candidates) as incoming(rule_key text)
      where incoming.rule_key = existing.rule_key
    );

  insert into public.message_script_recommendation_rules (
    workspace_id, source_reference, rule_key, trigger_type, conditions,
    book_code, chapter, section, priority, reason_template, is_active
  )
  select p_workspace_id, 'A10', rule_key, trigger_type, conditions,
    book_code, chapter, section, priority, reason_template, false
  from jsonb_to_recordset(p_rule_candidates) as rule(
    rule_key text, trigger_type text, conditions jsonb, book_code text,
    chapter text, section text, priority integer, reason_template text
  )
  on conflict (workspace_id, source_reference, rule_key) do update set
    trigger_type = excluded.trigger_type,
    conditions = excluded.conditions,
    book_code = excluded.book_code,
    chapter = excluded.chapter,
    section = excluded.section,
    priority = excluded.priority,
    reason_template = excluded.reason_template,
    is_active = false,
    reviewed_by = null,
    reviewed_at = null
  where public.message_script_recommendation_rules.trigger_type is distinct from excluded.trigger_type
     or public.message_script_recommendation_rules.conditions is distinct from excluded.conditions
     or public.message_script_recommendation_rules.book_code is distinct from excluded.book_code
     or public.message_script_recommendation_rules.chapter is distinct from excluded.chapter
     or public.message_script_recommendation_rules.section is distinct from excluded.section
     or public.message_script_recommendation_rules.priority is distinct from excluded.priority
     or public.message_script_recommendation_rules.reason_template is distinct from excluded.reason_template;

  select count(*) into active_after
  from public.message_scripts
  where workspace_id = p_workspace_id
    and source_system = 'insurance_message_library_v1'
    and is_active and archived_at is null;
  if active_after <> 1224 then raise exception 'message readback mismatch'; end if;

  select count(*) into guide_after
  from public.message_library_guides
  where workspace_id = p_workspace_id and guide_code = 'A10' and is_active;
  if guide_after <> approved_run.guide_section_count then
    raise exception 'guide readback mismatch';
  end if;

  select count(*) into rule_after
  from public.message_script_recommendation_rules existing
  where existing.workspace_id = p_workspace_id
    and existing.source_reference = 'A10'
    and exists (
      select 1
      from jsonb_to_recordset(p_rule_candidates) as incoming(rule_key text)
      where incoming.rule_key = existing.rule_key
    );
  if rule_after <> jsonb_array_length(p_rule_candidates) then
    raise exception 'rule readback mismatch';
  end if;

  update public.message_script_import_runs
  set status = 'applied', applied_by = current_user_id,
      applied_at = now(),
      inserted_count = inserted_before,
      updated_count = updated_before,
      unchanged_count = unchanged_before,
      updated_at = now()
  where id = p_import_run_id and workspace_id = p_workspace_id;

  return jsonb_build_object(
    'status','applied',
    'messageCount',1224,
    'guideCount',guide_after,
    'ruleCandidateCount',rule_after
  );
end;
$$;

revoke all on function public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb)
from public, anon;
grant execute on function public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb)
to authenticated;
```

Implement the preview, approval, and failure RPCs with the same owner check. Preview parameters after `guide_section_count` are `inserted_count`, `updated_count`, `unchanged_count`, `rejected_count`, `warning_count`, and `validation_summary`; set `expires_at = now() + interval '24 hours'`. Approval requires `rejected_count=0`, `validation_summary->>'passed'='true'`, a matching manifest hash, and an unexpired receipt. The apply function must also compare a grouped `jsonb_object_agg(source_book_code, count)` result to `approved_run.book_counts` before marking the receipt applied. Compute inserted/updated/unchanged counts by joining the manifest recordset to the pre-upsert table state and persist them on the receipt. `set_message_script_favorite` and `mark_message_script_used` always derive `user_id` from `auth.uid()` and never accept it as an argument.

- [ ] **Step 6: Complete the SQL matrix with runtime assertions**

Use synthetic owner, advisor, read-only, and other-workspace JWT claims. Include this concrete non-owner assertion:

```sql
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '92000000-0000-4000-8000-000000000002',
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;
select pg_temp.message_assert(
  (select count(*) from public.message_scripts
   where workspace_id = '92000000-0000-4000-8000-000000000001') = 0,
  'advisor cannot read owner message rows'
);
reset role;
```

Build the owner payload inside the test with `generate_series(1,1224)` and a CASE expression matching the fixed A1-A9 ranges. Assert owner preview/approve/apply/read/favorite/use succeeds; forged workspace, changed-hash, and expired-receipt calls raise; a new preview/approval receipt for the same manifest returns 0 inserts, 0 updates, and 1,224 unchanged; a second source payload missing one item does not remove its existing CRM row; an invalid guide row rolls apply back; a subsequent `fail_message_script_import(...,'atomic_apply_failed')` persists the failure; and no audit `masked_summary` contains the known synthetic body sentinel.

End the test with `raise notice 'MESSAGE LIBRARY SECURITY MATRIX PASSED'; rollback;`.

- [ ] **Step 7: Run the local security matrix**

Run:

```powershell
npm.cmd run security:test:local
Get-Content -Raw -LiteralPath 'supabase\tests\0010_message_library_security_test.sql' | docker exec -i supabase_db_insurance-crm-local psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

Expected: PASS with `MESSAGE LIBRARY SECURITY MATRIX PASSED` and all earlier matrix markers.

- [ ] **Step 8: Commit the database boundary**

```powershell
git add supabase/migrations/20260825010856_message_library.sql supabase/tests/0010_message_library_security_test.sql
git commit -m "feat: add owner-only message library schema"
```

### Task 2: Wire schema validation and security runners

**Files:**
- Modify: `scripts/validate-schema.mjs`
- Modify: `scripts/Run-LocalSecurityTests.ps1`
- Modify: `scripts/run-staging-security-matrix.ps1`
- Modify: `scripts/run-staging-security-matrix.test.ps1`

**Interfaces:**
- Consumes: migration and PASS marker from Task 1.
- Produces: static schema coverage and local/staging execution of test `0010_message_library_security_test.sql`.

- [ ] **Step 1: Add failing runner assertions**

Extend `scripts/run-staging-security-matrix.test.ps1` to require the filename and marker:

```powershell
$content = Get-Content -Raw -LiteralPath $runnerPath
if ($content -notmatch '0010_message_library_security_test\.sql') {
    throw 'message library staging test is not registered'
}
if ($content -notmatch 'MESSAGE LIBRARY SECURITY MATRIX PASSED') {
    throw 'message library PASS marker is not registered'
}
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.test.ps1
```

Expected: FAIL because test 0009 is not registered.

- [ ] **Step 3: Register migration/test patterns and runtime test file**

Add the migration file to `validate-schema.mjs`, and assert all five tables, forced RLS, owner-only policies, the six RPCs, explicit function revokes/grants, six indexes, workspace guard triggers, audit triggers, and absence of broad grants. Add test 0009 to `$testFiles` in the local runner and `$testCases` in the staging runner.

```js
for (const requiredPattern of [
  /create table public\.message_scripts/,
  /alter table public\.message_scripts force row level security/,
  /array\['owner'\]::public\.app_role\[\]/,
  /create or replace function public\.apply_message_script_import/,
  /revoke all on function public\.apply_message_script_import/,
  /message_scripts_write_audit/,
]) {
  if (!requiredPattern.test(messageLibraryMigration)) {
    failures.push(`message library migration missing ${requiredPattern}`);
  }
}
```

- [ ] **Step 4: Run all static and runner tests**

Run:

```powershell
npm.cmd run schema:validate
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.test.ps1
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.ps1 -Preview
```

Expected: all PASS; preview reports test 0009 and `mutating=false`.

- [ ] **Step 5: Commit runner coverage**

```powershell
git add scripts/validate-schema.mjs scripts/Run-LocalSecurityTests.ps1 scripts/run-staging-security-matrix.ps1 scripts/run-staging-security-matrix.test.ps1
git commit -m "test: register message library security gates"
```

## Phase 2 — Verified Import Workflow

### Task 3: Build the read-only A1-A9 source validator

**Files:**
- Create: `scripts/message_library_source.py`
- Create: `scripts/message_library_source_test.py`

**Interfaces:**
- Consumes: delivery ZIP plus SQLite/JSON/CSV paths supplied by trusted CLI arguments.
- Produces: `VerifiedMessageSource(source_sha256: str, source_file_sha256: dict[str, str], rows: tuple[MessageRecord, ...], book_counts: dict[str, int])` and `canonical_message_dict(record)`. `source_sha256` is the SHA-256 of the sorted canonical file-hash map; emitted hashes are lowercase even though the human reference hash above is uppercase.

- [ ] **Step 1: Write failing source-validation tests**

Define tests for the fixed delivery-ZIP hash, `PRAGMA integrity_check`, `mode=ro`, fixed fields, exact IDs, book counts, duplicate IDs/bodies, blank values, CSV/JSON equality, and post-read source rehash:

```python
class MessageLibrarySourceTests(unittest.TestCase):
    def test_rejects_duplicate_source_id(self):
        paths = self.make_bundle([self.row("msg-0001"), self.row("msg-0001")])
        with self.assertRaisesRegex(ValueError, "duplicate source_record_id"):
            load_verified_source(*paths, expected_total=2, expected_book_counts={"A1": 2})

    def test_opens_sqlite_read_only(self):
        paths = self.make_bundle([self.row("msg-0001")])
        result = load_verified_source(*paths, expected_total=1, expected_book_counts={"A1": 1})
        self.assertEqual(result.rows[0].source_record_id, "msg-0001")
        self.assertEqual(sqlite3.connect(paths[0]).execute("select count(*) from messages").fetchone()[0], 1)
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```powershell
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\message_library_source_test.py
```

Expected: FAIL because `message_library_source` does not exist.

- [ ] **Step 3: Implement immutable source loading and canonical hashes**

Use only Python standard-library modules. Open SQLite with a URI such as `file:///.../insurance_messages.sqlite3?mode=ro&immutable=1`, verify `PRAGMA integrity_check = ok`, select only the nine whitelisted columns, normalize line endings to `\n`, and hash canonical UTF-8 JSON:

```python
EXPECTED_BOOK_COUNTS = {
    "A1": 211, "A2": 152, "A3": 108, "A4": 129, "A5": 91,
    "A6": 124, "A7": 166, "A8": 121, "A9": 122,
}

def content_hash(payload: dict[str, object]) -> str:
    encoded = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()

def open_read_only(path: Path) -> sqlite3.Connection:
    uri = path.resolve().as_uri() + "?mode=ro&immutable=1"
    return sqlite3.connect(uri, uri=True)
```

Never emit a manifest if any of the four representations differ.

- [ ] **Step 4: Run source tests and the real source preflight**

Run:

```powershell
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\message_library_source_test.py
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\message_library_source.py --zip 'C:\Users\law67\OneDrive\文件\CRM客戶資料\insurance-message-database-package.zip' --sqlite 'C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫交付包\insurance_messages.sqlite3' --json 'C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫交付包\messages.json' --csv 'C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫交付包\messages.csv' --source-json 'C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫原始碼\app\data\messages.json' --summary-only
```

Expected: PASS and a value-free summary showing 1,224 rows and the fixed A1-A9 counts.

- [ ] **Step 5: Commit the source validator**

```powershell
git add scripts/message_library_source.py scripts/message_library_source_test.py
git commit -m "feat: validate message library source bundle"
```

### Task 4: Build the A10 guide parser and canonical manifest

**Files:**
- Create: `scripts/message_library_a10.py`
- Create: `scripts/message_library_a10_test.py`
- Create: `config/message-library/a10-rule-candidates.json`
- Create: `scripts/build_message_library_manifest.py`
- Create: `scripts/build_message_library_manifest_test.py`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: `VerifiedMessageSource` from Task 3 and normalized A10 Markdown containing `source_page_count: 14` plus page markers.
- Produces: canonical manifest version `insurance-message-library-import.v1` with `messages`, `guides`, `ruleCandidates`, `source`, `bookCounts`, value-free `validation`, and `manifestSha256`.

- [ ] **Step 1: Write failing A10 and manifest tests**

```python
class A10GuideTests(unittest.TestCase):
    def test_sections_keep_source_pages_and_remove_footer_noise(self):
        markdown = "source_page_count: 14\n--- PAGE 1 ---\n# 開始使用\n正文\n1 / 12 A10"
        sections = parse_a10_markdown(markdown)
        self.assertEqual(sections[0].source_page, 1)
        self.assertEqual(sections[0].title, "開始使用")
        self.assertNotIn("1 / 12 A10", sections[0].body)

class ManifestTests(unittest.TestCase):
    def test_manifest_is_deterministic(self):
        first = build_manifest(
            self.verified_source, self.guide_sections,
            self.rule_candidates, self.a10_markdown_sha256,
        )
        second = build_manifest(
            self.verified_source, self.guide_sections,
            self.rule_candidates, self.a10_markdown_sha256,
        )
        self.assertEqual(first["manifestSha256"], second["manifestSha256"])
        self.assertEqual(len(first["messages"]), 1224)
        self.assertTrue(all(rule["is_active"] is False for rule in first["ruleCandidates"]))
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\message_library_a10_test.py
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\build_message_library_manifest_test.py
```

Expected: FAIL because both modules are absent.

- [ ] **Step 3: Implement stable A10 sections**

Parse metadata and explicit page boundaries. Generate section IDs from page number plus ordinal, not title text, so corrected titles do not change identities:

```python
@dataclass(frozen=True)
class GuideSection:
    source_section_id: str
    title: str
    body: str
    source_page: int
    sort_order: int
    content_hash: str

section_id = f"a10-p{source_page:02d}-s{page_ordinal:02d}"
```

Reject a source-page count other than 14, missing page provenance, duplicate section IDs, empty bodies, or a document with no sections. Strip only recognized footer/page-number noise.

- [ ] **Step 4: Implement manifest generation and safe output**

The CLI accepts trusted source arguments and writes only to the explicit output. Refuse if output resolves to any source file. The canonical hash excludes `generatedAt` and `manifestSha256` itself:

```python
def build_manifest(source, guide_sections, rule_candidates, a10_markdown_sha256):
    payload = {
        "manifestVersion": "insurance-message-library-import.v1",
        "source": {
            "compositeSha256": source.source_sha256,
            "fileSha256": source.source_file_sha256,
            "a10MarkdownSha256": a10_markdown_sha256,
        },
        "bookCounts": source.book_counts,
        "messages": [canonical_message_dict(row) for row in source.rows],
        "guides": [asdict(section) for section in guide_sections],
        "ruleCandidates": rule_candidates,
        "validation": build_validation_summary(
            source=source,
            guide_sections=guide_sections,
            rule_candidates=rule_candidates,
        ),
    }
    payload["manifestSha256"] = sha256_json(payload)
    return payload
```

Create `config/message-library/a10-rule-candidates.json` as a JSON array whose rows contain only `rule_key`, `trigger_type`, `conditions`, `book_code`, `chapter`, `section`, `priority`, `reason_template`, and `is_active:false`. Reject unknown keys, duplicate rule keys, active input rows, customer values, or a target outside A1-A9. Keep these keys in database-ready snake_case because the manifest is passed directly to `jsonb_to_recordset`; UI adapters may map them to camelCase at their boundary.

The CLI loads that file with `load_rule_candidates(rule_candidate_path)`, hashes the A10 Markdown before and after parsing, and passes the validated candidate array plus the stable Markdown hash into `build_manifest`; tests pass in-memory fixtures to keep hash checks deterministic.

Seed exactly these database-ready candidates, all with `source_reference=A10`, `chapter=null`, `section=null`, and `is_active=false`; keep the full A10 calendar and bundle advice in guide rows rather than silently turning it into automation:

| `rule_key` | `trigger_type` | `conditions` | `book_code` | `priority` | `reason_template` |
|---|---|---|---|---:|---|
| `a10-birthday-soon` | `client` | `{"version":1,"all":[{"field":"birthdayWithinDays","op":"lte","value":7}]}` | `A2` | 10 | `客戶生日接近，建議使用生日祝福話術。` |
| `a10-policy-expiry` | `reminder` | `{"version":1,"all":[{"field":"reminderType","op":"eq","value":"policy_expiry"}]}` | `A4` | 20 | `保單期限提醒，建議使用保單服務話術。` |
| `a10-premium-payment` | `reminder` | `{"version":1,"all":[{"field":"reminderType","op":"eq","value":"premium_payment"}]}` | `A4` | 21 | `保費繳交提醒，建議使用保單服務話術。` |
| `a10-claim-stage` | `claim` | `{"version":1,"all":[{"field":"claimStage","op":"present"}]}` | `A3` | 10 | `客戶有理賠流程紀錄，建議使用理賠關懷話術。` |
| `a10-manual-disaster` | `manual_event` | `{"version":1,"all":[{"field":"manualEventType","op":"in","value":["earthquake","typhoon","flood","other"]}]}` | `A5` | 10 | `已由使用者明確選擇天災事件，建議使用時事關懷話術。` |
| `a10-active-referral` | `client` | `{"version":1,"all":[{"field":"clientStatus","op":"eq","value":"active"}]}` | `A6` | 80 | `既有客戶關係可評估轉介紹經營話術。` |
| `a10-prospect-outreach` | `client` | `{"version":1,"all":[{"field":"clientStatus","op":"eq","value":"prospect"}]}` | `A7` | 30 | `客戶目前為潛在客戶，建議使用陌生開發話術。` |
| `a10-organization-b2b` | `organization` | `{"version":1,"all":[{"field":"organizationContext","op":"eq","value":true}]}` | `A8` | 10 | `目前為企業客戶情境，建議使用企業團險話術。` |
| `a10-confirmed-female` | `client` | `{"version":1,"all":[{"field":"genderConfirmed","op":"eq","value":"female"}]}` | `A9` | 40 | `客戶資料已明確標示為女性，可評估女性客戶專屬話術。` |

Add `tmp/message-library-import/` to `.gitignore`.

- [ ] **Step 5: Run tests and build the real local manifest**

Run:

```powershell
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\message_library_a10_test.py
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\build_message_library_manifest_test.py
& 'C:\Users\law67\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts\build_message_library_manifest.py --source-dir 'C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫交付包' --source-json 'C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫原始碼\app\data\messages.json' --a10-markdown 'C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\tmp\sales-script-preflight\A10_保險業務訊息庫超級組合包_使用手冊.md' --rule-candidates 'C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\config\message-library\a10-rule-candidates.json' --output 'C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\tmp\message-library-import\manifest.json'
```

Expected: PASS; manifest reports 1,224 messages, fixed book counts, non-zero A10 guide sections, and no source file hash changes.

- [ ] **Step 6: Commit the manifest builder**

```powershell
git add .gitignore config/message-library/a10-rule-candidates.json scripts/message_library_a10.py scripts/message_library_a10_test.py scripts/build_message_library_manifest.py scripts/build_message_library_manifest_test.py
git commit -m "feat: build verified message import manifest"
```

### Task 5: Add controlled manifest loading and fail-closed owner guard

**Files:**
- Create: `server/_core/ownerGuard.ts`
- Create: `server/_core/ownerGuard.test.ts`
- Create: `server/_core/messageLibraryManifest.ts`
- Create: `server/_core/messageLibraryManifest.test.ts`
- Modify: `server/_core/env.ts`
- Modify: `server/_core/trpc.ts`

**Interfaces:**
- Consumes: canonical manifest from Task 4, `TrpcContext.user`, `ENV.ownerOpenId`.
- Produces: `ownerProcedure`; `loadMessageLibraryManifest(): Promise<MessageLibraryManifest>`; Zod types `MessageLibraryManifest`, `MessageImportRow`, `MessageGuideRow`, and `MessageRuleCandidate`.

- [ ] **Step 1: Write failing owner and manifest tests**

```ts
describe("owner guard", () => {
  it("rejects a non-owner even when the app role says admin", () => {
    expect(() => assertOwnerIdentity(
      { openId: "not-owner", role: "admin" },
      "owner-open-id",
    )).toThrowError("Owner access required");
  });
});

describe("message manifest loader", () => {
  it("rejects a hash that does not match canonical payload", async () => {
    await expect(loadManifestFile(fixturePath("wrong-hash.json")))
      .rejects.toThrow("manifest SHA-256 mismatch");
  });
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run server/_core/ownerGuard.test.ts server/_core/messageLibraryManifest.test.ts
```

Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement the application owner guard**

```ts
export function assertOwnerIdentity(
  user: { openId: string; role: string } | null,
  ownerOpenId: string,
) {
  if (!user || !ownerOpenId || user.openId !== ownerOpenId || user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Owner access required" });
  }
  return user;
}
```

Export `ownerProcedure` from `server/_core/trpc.ts` by applying this guard after authentication. This is defense in depth; Supabase owner-only RLS remains authoritative.

- [ ] **Step 4: Add a single controlled manifest setting**

Add to `ENV`:

```ts
messageLibraryManifestPath:
  process.env.MESSAGE_LIBRARY_IMPORT_MANIFEST_PATH?.trim() || "",
```

Do not expose this variable with `VITE_`, and do not accept a path in any tRPC input.

- [ ] **Step 5: Implement Zod schema and double-hash manifest loading**

Define strict schemas for every row. Require version `insurance-message-library-import.v1`, 1,224 messages, fixed `bookCounts`, source IDs, 64-character lowercase hashes, A1-A9 codes, guide pages 1-14, all nine inactive rule candidates, `validation.passed=true`, and the source keys `compositeSha256`, `fileSha256`, and `a10MarkdownSha256`. Read the file, hash it, parse it, verify canonical `manifestSha256`, then stat/hash the same file again to detect a concurrent change.

```ts
export async function loadMessageLibraryManifest(): Promise<MessageLibraryManifest> {
  const configured = ENV.messageLibraryManifestPath;
  if (!configured) throw new Error("Message library manifest is not configured");
  return loadManifestFile(resolve(configured));
}
```

Return only parsed data; never log message bodies or guide bodies.

- [ ] **Step 6: Run the focused tests**

Run:

```powershell
npm.cmd test -- --run server/_core/ownerGuard.test.ts server/_core/messageLibraryManifest.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit the server-side gate**

```powershell
git add server/_core/ownerGuard.ts server/_core/ownerGuard.test.ts server/_core/messageLibraryManifest.ts server/_core/messageLibraryManifest.test.ts server/_core/env.ts server/_core/trpc.ts
git commit -m "feat: guard message imports with owner manifest gate"
```

### Task 6: Implement focused Supabase message-library REST/RPC adapter

**Files:**
- Create: `server/_core/messageLibraryRest.ts`
- Create: `server/_core/messageLibraryRest.test.ts`

**Interfaces:**
- Consumes: `SupabaseRestConfig` and `getSupabaseRestConfig()` from `server/_core/supabaseRest.ts`; manifest types from Task 5.
- Produces: `SupabaseMessageLibraryClient` methods `list`, `get`, `setFavorite`, `markUsed`, `listGuides`, `getGuide`, `listRules`, `listImportComparisonRows`, `createPreview`, `approveImport`, `applyImport`, `markImportFailed`, and `getImportRun`.

- [ ] **Step 1: Write failing adapter contract tests**

```ts
it("always scopes list requests to configured workspace", async () => {
  const calls: string[] = [];
  const client = new SupabaseMessageLibraryClient(config, async input => {
    calls.push(String(input));
    return response([]);
  });
  await client.list({ book: "A4", limit: 24, offset: 0 });
  expect(calls[0]).toContain("workspace_id=eq.");
  expect(calls[0]).toContain("source_book_code=eq.A4");
});

it("sends the approved hash and server-loaded rows to apply RPC", async () => {
  const calls: Array<{ url: string; body: unknown }> = [];
  const client = makeRecordingClient(calls);
  await client.applyImport(importRunId, manifest);
  expect(calls[0]?.url).toContain("/rpc/apply_message_script_import");
  expect(calls[0]?.body).toMatchObject({
    p_import_run_id: importRunId,
    p_manifest_sha256: manifest.manifestSha256,
  });
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run server/_core/messageLibraryRest.test.ts
```

Expected: FAIL because the adapter is missing.

- [ ] **Step 3: Implement typed rows and redacted transport errors**

Implement a private `request<T>()` equivalent to the existing Supabase adapter, but keep this file focused on message-library tables. Headers contain the configured publishable/anon key and authenticated user JWT; errors expose only HTTP status.

```ts
export type MessageScriptListInput = {
  query?: string;
  book?: MessageBookCode;
  chapter?: string;
  section?: string;
  view?: "all" | "favorites" | "recent";
  limit: number;
  offset: number;
};

export type MessageScriptListResult = {
  items: MessageScript[];
  total: number;
  facets: { books: string[]; chapters: string[]; sections: string[] };
};
```

Use a count query with `Prefer: count=exact` or an RPC returning rows plus total; do not fetch all 1,224 bodies for the first page.

- [ ] **Step 4: Implement user-state and import RPC calls**

`setFavorite` and `markUsed` call their RPCs without a user ID. `listImportComparisonRows` selects only `source_record_id,content_hash,is_active,archived_at` for `source_system=insurance_message_library_v1`; it never downloads message bodies and paginates in deterministic 500-row ranges until a short page, avoiding PostgREST's common 1,000-row cap. `createPreview` sends only hashes, counts, and validation summaries. `applyImport` receives a server-loaded manifest object and sends its rows to the database RPC.

```ts
async applyImport(runId: string, manifest: MessageLibraryManifest) {
  return this.request<ApplyImportResult>("rpc/apply_message_script_import", {}, {
    method: "POST",
    body: {
      p_workspace_id: this.config.workspaceId,
      p_import_run_id: runId,
      p_manifest_sha256: manifest.manifestSha256,
      p_messages: manifest.messages,
      p_guides: manifest.guides,
      p_rule_candidates: manifest.ruleCandidates,
    },
  });
}
```

`markImportFailed(runId, "atomic_apply_failed")` calls `rpc/fail_message_script_import`. Its error code input is a closed union (`atomic_apply_failed`, `readback_failed`, `manifest_changed`) so arbitrary exception text cannot enter the receipt.

- [ ] **Step 5: Run adapter tests**

Run:

```powershell
npm.cmd test -- --run server/_core/messageLibraryRest.test.ts
```

Expected: PASS, including upstream-response redaction and absence of client-supplied workspace/user IDs.

- [ ] **Step 6: Commit the adapter**

```powershell
git add server/_core/messageLibraryRest.ts server/_core/messageLibraryRest.test.ts
git commit -m "feat: add message library Supabase adapter"
```

### Task 7: Add import preview, approval, apply, and readback tRPC workflow

**Files:**
- Create: `server/messageLibrary.ts`
- Create: `server/messageLibrary.test.ts`
- Modify: `server/routers.ts`

**Interfaces:**
- Consumes: `ownerProcedure`, `loadMessageLibraryManifest`, and `SupabaseMessageLibraryClient`.
- Produces: tRPC procedures `messageScriptImports.preview`, `.get`, `.approve`, `.apply`; query procedures under `messageScripts` and `messageLibraryGuides` used by subsequent UI tasks.

- [ ] **Step 1: Write failing provider and workflow tests**

```ts
it("refuses import writes outside formal Supabase provider", async () => {
  await expect(createMessageImportService({ provider: "demo" }).preview())
    .rejects.toThrow("Message import requires the formal Supabase provider");
});

it("reloads and rehashes the manifest before apply", async () => {
  const service = createServiceWithManifestSequence([approvedManifest, changedManifest]);
  await expect(service.apply(importRunId)).rejects.toThrow("manifest changed after approval");
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run server/messageLibrary.test.ts
```

Expected: FAIL because the service is absent.

- [ ] **Step 3: Implement provider-facing service methods**

The service constructs one `SupabaseMessageLibraryClient` per operation, refuses `demo` and `legacy_mysql` for import mutation, and never receives a filesystem path from caller input.

```ts
export async function previewMessageLibraryImport() {
  assertFormalProvider();
  const manifest = await loadMessageLibraryManifest();
  const client = messageClient();
  const current = await client.listImportComparisonRows();
  const comparison = compareImportRows(manifest.messages, current);
  return client.createPreview({
    sourceSha256: manifest.source.compositeSha256,
    manifestSha256: manifest.manifestSha256,
    sourceCount: manifest.messages.length,
    bookCounts: manifest.bookCounts,
    guideSectionCount: manifest.guides.length,
    insertedCount: comparison.insertedCount,
    updatedCount: comparison.updatedCount,
    unchangedCount: comparison.unchangedCount,
    rejectedCount: 0,
    warningCount: comparison.missingFromSourceCount,
    validationSummary: manifest.validation,
  });
}
```

`compareImportRows` uses the source ID and content hash only: absent IDs are inserts; different hashes, inactive rows, or archived rows are updates; identical active rows are unchanged; existing source-system IDs absent from the manifest increment `missingFromSourceCount` but are never mutated. Before apply, reload the manifest and compare it to the approved run, including expiry. After apply, query exact active counts and per-book counts; reject the operation result if they differ from the manifest. Wrap apply/readback in `try/catch`; on failure call `markImportFailed` in a separate request and then throw a fixed `TRPCError` message.

- [ ] **Step 4: Add owner-only import procedures and protected read procedures**

Add to `server/routers.ts`:

```ts
messageScriptImports: router({
  preview: ownerProcedure.mutation(() => previewMessageLibraryImport()),
  get: ownerProcedure.input(z.object({ importRunId: z.string().uuid() }))
    .query(({ input }) => getMessageLibraryImport(input.importRunId)),
  approve: ownerProcedure.input(z.object({ importRunId: z.string().uuid(), manifestSha256: z.string().regex(/^[0-9a-f]{64}$/) }))
    .mutation(({ input }) => approveMessageLibraryImport(input)),
  apply: ownerProcedure.input(z.object({ importRunId: z.string().uuid() }))
    .mutation(({ input }) => applyMessageLibraryImport(input.importRunId)),
}),
```

Use `ownerProcedure` for all message and guide reads in v1. Inputs expose filters and entity IDs only, never `workspaceId`, `userId`, or source path.

- [ ] **Step 5: Run service/router type tests**

Run:

```powershell
npm.cmd test -- --run server/messageLibrary.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 6: Commit the import API**

```powershell
git add server/messageLibrary.ts server/messageLibrary.test.ts server/routers.ts
git commit -m "feat: add reviewed message import workflow"
```

### Task 8: Extend the existing import review page

**Files:**
- Create: `client/src/components/message-library/MessageImportReview.tsx`
- Create: `client/src/components/message-library/MessageImportReview.test.tsx`
- Modify: `client/src/pages/ImportReviewPage.tsx`

**Interfaces:**
- Consumes: `trpc.messageScriptImports.preview/get/approve/apply`.
- Produces: owner-facing receipt flow with separate A1-A9 and A10 counts, explicit approval, apply, and readback states.

- [ ] **Step 1: Write the failing rendering contract test**

```tsx
it("separates messages, A10 guide, and the apply confirmation", () => {
  const html = renderToStaticMarkup(<MessageImportReview receipt={fixtureReceipt} />);
  expect(html).toContain("1,224 則話術");
  expect(html).toContain("A10 使用指南");
  expect(html).toContain("來源雜湊");
  expect(html).toContain("核准後才可正式匯入");
  expect(html).not.toContain("自動傳送");
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run client/src/components/message-library/MessageImportReview.test.tsx
```

Expected: FAIL because the component is missing.

- [ ] **Step 3: Implement four explicit UI states**

Render `尚未預覽`, `等待核准`, `已核准待套用`, and `已完成／失敗`. Show source/manifest hash prefixes, expiry time, total and per-book counts, guide section count, inserted/updated/unchanged/rejected/warning counts, and sanitized error summary. Disable approval or apply when validation failed or the receipt expired. Require `window.confirm("確認以此來源雜湊核准 1,224 則話術與 A10 指南？")` before approval and another confirmation before apply.

- [ ] **Step 4: Integrate into import review page**

Keep the existing legacy CRM dry-run panel intact. Add a separate card headed `保險話術庫匯入`, with invalidation after each mutation:

```ts
await preview.mutateAsync();
await utils.messageScriptImports.get.invalidate();
```

No browser path picker or free-text path field is rendered.

- [ ] **Step 5: Run UI test and type check**

Run:

```powershell
npm.cmd test -- --run client/src/components/message-library/MessageImportReview.test.tsx
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 6: Commit the review UI**

```powershell
git add client/src/components/message-library/MessageImportReview.tsx client/src/components/message-library/MessageImportReview.test.tsx client/src/pages/ImportReviewPage.tsx
git commit -m "feat: add message import approval UI"
```

## Phase 3 — Full Message Library

### Task 9: Implement message list/search/favorite/recent API and deterministic personalization helper

**Files:**
- Create: `shared/messageLibrary.ts`
- Create: `shared/messageLibrary.test.ts`
- Modify: `server/messageLibrary.ts`
- Modify: `server/routers.ts`

**Interfaces:**
- Consumes: message adapter from Task 6.
- Produces: shared `MessageBookCode`, `MessageScript`, `MessageLibraryFilters`, `personalizeMessage(body, customerName, signature)`; tRPC `messageScripts.list`, `.get`, `.setFavorite`, and `.markUsed`.

- [ ] **Step 1: Write failing shared-domain tests**

```ts
it("personalizes only supported generic tokens and leaves source untouched", () => {
  const source = "親愛的客戶您好，我是您的保險顧問。";
  expect(personalizeMessage(source, "王小姐", "林顧問")).toBe(
    "親愛的王小姐您好，我是林顧問。",
  );
  expect(source).toBe("親愛的客戶您好，我是您的保險顧問。");
});

it("resets child filters when book changes", () => {
  expect(changeBook({ book: "A4", chapter: "保全", section: "地址" }, "A2"))
    .toEqual({ book: "A2", chapter: undefined, section: undefined });
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run shared/messageLibrary.test.ts
```

Expected: FAIL because the module is absent.

- [ ] **Step 3: Implement shared types and pure helpers**

Use explicit A1-A9 union types. Personalization replaces only documented generic tokens (`客戶`, `您的保險顧問`) and never mutates or persists source text. Blank customer/signature values preserve original phrases.

- [ ] **Step 4: Implement tRPC procedures with bounded pagination**

```ts
const listInput = z.object({
  query: z.string().trim().max(80).optional(),
  book: z.enum(["A1","A2","A3","A4","A5","A6","A7","A8","A9"]).optional(),
  chapter: z.string().trim().max(120).optional(),
  section: z.string().trim().max(120).optional(),
  view: z.enum(["all","favorites","recent"]).default("all"),
  limit: z.number().int().min(1).max(60).default(24),
  offset: z.number().int().min(0).default(0),
});
```

`get` requires UUID; `setFavorite` requires `{ messageScriptId, isFavorite }`; `markUsed` requires only `{ messageScriptId }`. All use `ownerProcedure`.

- [ ] **Step 5: Run tests and check**

Run:

```powershell
npm.cmd test -- --run shared/messageLibrary.test.ts server/messageLibrary.test.ts server/_core/messageLibraryRest.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 6: Commit the query API**

```powershell
git add shared/messageLibrary.ts shared/messageLibrary.test.ts server/messageLibrary.ts server/routers.ts
git commit -m "feat: expose message library query API"
```

### Task 10: Build the full `/message-library` page and navigation

**Files:**
- Create: `client/src/pages/MessageLibraryPage.tsx`
- Create: `client/src/pages/MessageLibraryPage.test.tsx`
- Create: `client/src/components/message-library/MessageLibraryFilters.tsx`
- Create: `client/src/components/message-library/MessageScriptCard.tsx`
- Create: `client/src/components/message-library/MessageEditorDialog.tsx`
- Create: `client/src/components/message-library/messageLibraryUi.test.tsx`
- Modify: `client/src/App.tsx`
- Modify: `client/src/components/DashboardLayout.tsx`

**Interfaces:**
- Consumes: Task 9 tRPC procedures and shared helpers.
- Produces: visible route `/message-library`, cascade filters, all/favorites/recent views, card grid, transient editor, and copy-only primary action.

- [ ] **Step 1: Write failing static UI tests**

```tsx
it("renders a mobile-visible library entry and copy-first actions", () => {
  const card = renderToStaticMarkup(<MessageScriptCard script={fixture} isFavorite={false} />);
  expect(card).toContain("複製話術");
  expect(card).toContain("加入收藏");
  expect(card).not.toContain("傳送 LINE");
  expect(card).not.toContain("群發");
});

it("renders filters in book chapter section order", () => {
  const html = renderToStaticMarkup(<MessageLibraryFilters value={filters} facets={facets} />);
  expect(html.indexOf("話術方案")).toBeLessThan(html.indexOf("章節"));
  expect(html.indexOf("章節")).toBeLessThan(html.indexOf("小節"));
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run client/src/pages/MessageLibraryPage.test.tsx client/src/components/message-library/messageLibraryUi.test.tsx
```

Expected: FAIL because the page/components are absent.

- [ ] **Step 3: Implement the route coordinator and cascade state**

Use query state `{ query, book, chapter, section, view, offset }`. Changing book clears chapter/section; changing chapter clears section; any filter change resets offset to zero. Fetch at most 24 rows per page. Render clear loading, error, empty, and result-count states.

- [ ] **Step 4: Implement cards, favorites, recent use, and editor**

Card actions:

1. Favorite mutation toggles state and invalidates list.
2. Open editor creates an in-memory draft.
3. Copy uses `navigator.clipboard.writeText(draft)`.
4. Only after clipboard success call `markUsed`.
5. Clipboard failure shows an error and does not mark used.

The dialog contains optional customer name and signature fields. It never calls an update-message endpoint.

- [ ] **Step 5: Add route and primary navigation**

Add `MessageLibraryPage` to `client/src/App.tsx` at `/message-library`. Add `{ icon: MessageSquareText, label: "話術庫", path: "/message-library" }` to the main workbench section of `DashboardLayout.tsx`, not the collapsed settings submenu, so it stays discoverable on mobile.

- [ ] **Step 6: Run focused UI tests and build**

Run:

```powershell
npm.cmd test -- --run client/src/pages/MessageLibraryPage.test.tsx client/src/components/message-library/messageLibraryUi.test.tsx
npm.cmd run check
npm.cmd run build
```

Expected: PASS; production bundle builds and contains no LINE send/broadcast UI.

- [ ] **Step 7: Commit the full library page**

```powershell
git add client/src/pages/MessageLibraryPage.tsx client/src/pages/MessageLibraryPage.test.tsx client/src/components/message-library/MessageLibraryFilters.tsx client/src/components/message-library/MessageScriptCard.tsx client/src/components/message-library/MessageEditorDialog.tsx client/src/components/message-library/messageLibraryUi.test.tsx client/src/App.tsx client/src/components/DashboardLayout.tsx
git commit -m "feat: add integrated CRM message library"
```

## Phase 4 — Explainable Recommendations, A10, and Release Evidence

### Task 11: Implement deterministic recommendation rules and client-detail entry

**Files:**
- Create: `server/messageLibraryRecommendation.ts`
- Create: `server/messageLibraryRecommendation.test.ts`
- Create: `client/src/components/message-library/MessageRecommendations.tsx`
- Create: `client/src/components/message-library/MessageRecommendations.test.tsx`
- Modify: `server/messageLibrary.ts`
- Modify: `server/routers.ts`
- Modify: `client/src/pages/ClientDetailPage.tsx`

**Interfaces:**
- Consumes: authorized client context already loaded by CRM and message-list filters from Task 9.
- Produces: `recommendMessages(context): RecommendationMatch[]`; tRPC `messageScripts.recommend`; reusable recommendation panel with `messageScriptId`, `reason`, `bookCode`, and copy/open actions.

- [ ] **Step 1: Write failing rule-engine tests**

```ts
describe("message recommendations", () => {
  it("routes a birthday context to A2 with an explicit reason", () => {
    expect(recommendMessages({ triggerType: "client", birthdayWithinDays: 7 }))
      .toContainEqual(expect.objectContaining({ bookCode: "A2", reasonCode: "birthday_soon" }));
  });

  it("does not infer gender, age, health, marriage, or finances", () => {
    const result = recommendMessages({ triggerType: "client" });
    expect(result.some(item => ["A2", "A3", "A9"].includes(item.bookCode))).toBe(false);
  });

  it("never recommends A5 without explicit manual event", () => {
    expect(recommendMessages({ triggerType: "client", notes: "颱風" })
      .some(item => item.bookCode === "A5")).toBe(false);
  });
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run server/messageLibraryRecommendation.test.ts
```

Expected: FAIL because the engine is absent.

- [ ] **Step 3: Implement versioned, ordered rules**

```ts
export type RecommendationContext = {
  triggerType: "client" | "reminder" | "schedule" | "claim" | "organization" | "manual_event";
  birthdayWithinDays?: number;
  clientStatus?: "prospect" | "active" | "inactive" | "archived";
  genderConfirmed?: "female" | "male" | "other";
  reminderType?: "policy_expiry" | "premium_payment" | "schedule";
  scheduleType?: "meeting" | "call" | "visit" | "review" | "other";
  claimStage?: string;
  organizationContext?: true;
  manualEventType?: "earthquake" | "typhoon" | "flood" | "other";
};

export const RECOMMENDATION_RULE_VERSION = 1;
```

Rules return a book/filter target and reason, not message bodies. Sort by priority then stable rule ID, cap to five final message rows, and deduplicate message IDs. Use A1 for calendar/relationship touch, A2 only with confirmed birthday/age inputs, A3 only with claim context, A4 for policy/reminder/review, A5 only with `manualEventType`, A6 for referral/active relationship context, A7 for prospect, A8 for organization, and A9 only with `genderConfirmed === "female"`.

- [ ] **Step 4: Add owner-only recommendation API**

The tRPC input accepts one of three entity references or a manual event:

```ts
const recommendationInput = z.discriminatedUnion("triggerType", [
  z.object({ triggerType: z.literal("client"), clientId: clientIdSchema }),
  z.object({ triggerType: z.literal("reminder"), reminderId: z.number().int().positive() }),
  z.object({ triggerType: z.literal("schedule"), scheduleId: z.number().int().positive() }),
  z.object({ triggerType: z.literal("claim"), recordId: z.number().int().positive() }),
  z.object({ triggerType: z.literal("organization"), organizationId: z.number().int().positive() }),
  z.object({ triggerType: z.literal("manual_event"), manualEventType: z.enum(["earthquake","typhoon","flood","other"]) }),
]);
```

The server loads each referenced entity through existing workspace-scoped access and converts it to the minimal `RecommendationContext`; raw IDs do not enter rule conditions. The client never submits gender, birth date, claim details, organization status, or policy state directly.

- [ ] **Step 5: Implement reusable recommendations and client-detail panel**

`MessageRecommendations` renders 3-5 rows with the exact reason, category/source badge, preview, open editor, and copy. It has loading/error/no-match states and a `查看完整話術庫` link carrying only safe filter/query parameters. Add it to client detail after the summary and before interaction history.

- [ ] **Step 6: Run focused tests and check**

Run:

```powershell
npm.cmd test -- --run server/messageLibraryRecommendation.test.ts client/src/components/message-library/MessageRecommendations.test.tsx
npm.cmd run check
```

Expected: PASS; no test result infers missing sensitive attributes.

- [ ] **Step 7: Commit client recommendations**

```powershell
git add server/messageLibraryRecommendation.ts server/messageLibraryRecommendation.test.ts server/messageLibrary.ts server/routers.ts client/src/components/message-library/MessageRecommendations.tsx client/src/components/message-library/MessageRecommendations.test.tsx client/src/pages/ClientDetailPage.tsx
git commit -m "feat: add explainable client message recommendations"
```

### Task 12: Add reminder and schedule recommendation actions with manual A5 gate

**Files:**
- Create: `client/src/components/message-library/RecommendationDialog.tsx`
- Create: `client/src/components/message-library/RecommendationDialog.test.tsx`
- Modify: `client/src/pages/RemindersPage.tsx`
- Modify: `client/src/pages/SchedulesPage.tsx`
- Modify: `server/messageLibraryRecommendation.test.ts`

**Interfaces:**
- Consumes: Task 11 recommendation API/component.
- Produces: per-row `建議話術` actions and an explicit manual-event selector for A5.

- [ ] **Step 1: Write failing integration rendering tests**

```tsx
it("labels A5 as a manual event choice", () => {
  const html = renderToStaticMarkup(<RecommendationDialog trigger={{ triggerType: "manual_event" }} />);
  expect(html).toContain("請先選擇實際事件");
  expect(html).toContain("地震");
  expect(html).toContain("颱風");
  expect(html).not.toContain("自動判斷災情");
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run client/src/components/message-library/RecommendationDialog.test.tsx
```

Expected: FAIL because the dialog does not exist.

- [ ] **Step 3: Implement the lazy-loading dialog**

The dialog does not query until opened. Reminder/schedule triggers query by entity ID. Manual event mode requires an explicit selector value before query. Reuse `MessageRecommendations` and `MessageEditorDialog`; no delivery button is added.

- [ ] **Step 4: Add actions to reminder and schedule rows**

Add a secondary `建議話術` button beside status actions. Store only the selected entity ID in component state. Keep existing create/update/delete/status behavior unchanged.

```tsx
<Button variant="outline" size="sm" onClick={() => setRecommendationTarget({
  triggerType: "schedule",
  scheduleId: String(schedule.id),
})}>
  建議話術
</Button>
```

If the formal adapter returns numeric demo IDs, disable the action with `僅正式 Supabase 資料可用` rather than coercing a number into a UUID.

- [ ] **Step 5: Add rule tests for reminder/schedule contexts**

Assert premium payment and policy expiry route to A4, review schedule routes to A4, prospect call may include A7, organization schedule may include A8, and free-text titles containing disaster words still do not enable A5.

- [ ] **Step 6: Run tests and build**

Run:

```powershell
npm.cmd test -- --run server/messageLibraryRecommendation.test.ts client/src/components/message-library/RecommendationDialog.test.tsx
npm.cmd run check
npm.cmd run build
```

Expected: PASS.

- [ ] **Step 7: Commit reminder/schedule entries**

```powershell
git add client/src/components/message-library/RecommendationDialog.tsx client/src/components/message-library/RecommendationDialog.test.tsx client/src/pages/RemindersPage.tsx client/src/pages/SchedulesPage.tsx server/messageLibraryRecommendation.test.ts
git commit -m "feat: add reminder and schedule message suggestions"
```

### Task 13: Expose the complete A10 guide and review-gated recommendation rules

**Files:**
- Create: `supabase/migrations/20260825010905_message_library_rule_review.sql`
- Create: `client/src/components/message-library/MessageGuidePanel.tsx`
- Create: `client/src/components/message-library/MessageGuidePanel.test.tsx`
- Create: `client/src/components/message-library/RecommendationRuleReview.tsx`
- Create: `client/src/components/message-library/RecommendationRuleReview.test.tsx`
- Modify: `supabase/tests/0010_message_library_security_test.sql`
- Modify: `scripts/validate-schema.mjs`
- Modify: `server/_core/messageLibraryRest.ts`
- Modify: `server/_core/messageLibraryRest.test.ts`
- Modify: `server/messageLibraryRecommendation.ts`
- Modify: `server/messageLibraryRecommendation.test.ts`
- Modify: `server/messageLibrary.ts`
- Modify: `server/routers.ts`
- Modify: `client/src/pages/MessageLibraryPage.tsx`
- Modify: `client/src/pages/ImportReviewPage.tsx`

**Interfaces:**
- Consumes: `messageLibraryGuides.list/get`, stored `message_script_recommendation_rules`, and owner-only review RPC.
- Produces: complete A10 guide navigation plus candidate-rule review/activation without mixing guide rows into message counts.

- [ ] **Step 1: Write failing guide/rule UI contracts**

```tsx
it("shows guide provenance without changing message totals", () => {
  const html = renderToStaticMarkup(<MessageGuidePanel sections={guideFixture} selectedId="a10-p01-s01" />);
  expect(html).toContain("A10 使用指南");
  expect(html).toContain("來源頁 1");
  expect(html).not.toContain("則話術");
});

it("keeps unreviewed rules disabled", () => {
  const html = renderToStaticMarkup(<RecommendationRuleReview rules={[unreviewedRule]} />);
  expect(html).toContain("尚未核准");
  expect(html).not.toContain("已啟用");
});

it("ignores stored rules until they are reviewed and active", () => {
  expect(mergeRecommendationRules(builtInRules, [unreviewedRule]))
    .toEqual(builtInRules);
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
npm.cmd test -- --run client/src/components/message-library/MessageGuidePanel.test.tsx client/src/components/message-library/RecommendationRuleReview.test.tsx server/messageLibraryRecommendation.test.ts
```

Expected: FAIL because the components are absent.

- [ ] **Step 3: Implement guide list/get and UI navigation**

Query active A10 sections ordered by `sort_order`. Render a table of contents, section title/body, and `來源頁 N`. Add a `使用指南` tab to `/message-library`. The existing result count always refers only to `message_scripts`.

- [ ] **Step 4: Implement candidate-rule review boundary**

Add a second migration rather than editing the already-committed base migration:

```sql
begin;

create or replace function public.review_message_script_rule(
  p_workspace_id uuid,
  p_rule_id uuid,
  p_activate boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  reviewed_rule public.message_script_recommendation_rules;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  update public.message_script_recommendation_rules
  set reviewed_by = current_user_id,
      reviewed_at = now(),
      is_active = p_activate,
      updated_at = now()
  where id = p_rule_id
    and workspace_id = p_workspace_id
  returning * into reviewed_rule;

  if not found then raise exception 'rule not found'; end if;
  return to_jsonb(reviewed_rule);
end;
$$;

revoke all on function public.review_message_script_rule(uuid,uuid,boolean) from public;
revoke all on function public.review_message_script_rule(uuid,uuid,boolean) from anon;
grant execute on function public.review_message_script_rule(uuid,uuid,boolean) to authenticated;

commit;
```

Extend `scripts/validate-schema.mjs` and test 0009 to assert the import RPCs' `SECURITY DEFINER` declarations, fixed search paths, explicit public/anon revokes, direct receipt-DML rejection, owner success, non-owner rejection, cross-workspace rejection, and reviewed fields. The adapter exposes `listRules()` and `reviewRule(ruleId, activate)`; tRPC uses `ownerProcedure` and accepts UUID plus boolean only.

Update `messageLibraryRecommendation.ts` so stored candidates are merged with built-in version-1 rules only when both `is_active=true` and `reviewed_at` is non-null. An unreviewed, disabled, or changed-and-reset row must never affect recommendations. Validate `conditions` with a closed version-1 DSL before evaluation: root keys are exactly `version:1` and `all`; predicates allow only fields `birthdayWithinDays`, `clientStatus`, `genderConfirmed`, `reminderType`, `scheduleType`, `claimStage`, `organizationContext`, and `manualEventType`, operators `eq`, `lte`, `in`, or `present`, and type-compatible scalar/array values. Reject invalid rows from activation and ignore any invalid stored row fail-closed.

- [ ] **Step 5: Add rule-review UI to import review page**

Show source reference, trigger, conditions summary, target book/chapter/section, reason, priority, and current review state. Confirmation text is `確認核准並啟用此推薦規則？`; reject/disable sets `is_active=false` but preserves the candidate for audit.

- [ ] **Step 6: Run focused tests and security validation**

Run:

```powershell
npm.cmd test -- --run client/src/components/message-library/MessageGuidePanel.test.tsx client/src/components/message-library/RecommendationRuleReview.test.tsx server/_core/messageLibraryRest.test.ts server/messageLibraryRecommendation.test.ts
npm.cmd run schema:validate
npm.cmd run security:test:local
npm.cmd run check
```

Expected: PASS; A10 guide is complete and inactive rules never affect recommendations.

- [ ] **Step 7: Commit A10 guide and rule review**

```powershell
git add supabase/migrations/20260825010905_message_library_rule_review.sql supabase/tests/0010_message_library_security_test.sql scripts/validate-schema.mjs client/src/components/message-library/MessageGuidePanel.tsx client/src/components/message-library/MessageGuidePanel.test.tsx client/src/components/message-library/RecommendationRuleReview.tsx client/src/components/message-library/RecommendationRuleReview.test.tsx server/_core/messageLibraryRest.ts server/_core/messageLibraryRest.test.ts server/messageLibraryRecommendation.ts server/messageLibraryRecommendation.test.ts server/messageLibrary.ts server/routers.ts client/src/pages/MessageLibraryPage.tsx client/src/pages/ImportReviewPage.tsx
git commit -m "feat: add A10 guide and reviewed recommendation rules"
```

### Task 14: Add guarded staging readback, runbook, and final regression gate

**Files:**
- Create: `scripts/message-library-staging-readback.ts`
- Create: `scripts/run-message-library-staging-readback.ps1`
- Create: `scripts/run-message-library-staging-readback.test.ps1`
- Create: `docs/MESSAGE_LIBRARY_IMPORT_RUNBOOK.md`
- Modify: `scripts/staging-adapter-smoke.ts`
- Modify: `scripts/run-staging-adapter-smoke.ps1`
- Modify: `docs/STAGING_SUPABASE_RUNBOOK_20260804.md`

**Interfaces:**
- Consumes: staging preflight, applied receipt ID, formal Supabase JWT, expected manifest hash, and all prior tasks.
- Produces: redacted runtime evidence proving exact counts/readback and preserving the separate LINE deployment gate.

- [ ] **Step 1: Write failing PowerShell guard tests**

```powershell
$withoutConfirm = & powershell -NoProfile -ExecutionPolicy Bypass -File $runner 2>&1
if ($LASTEXITCODE -eq 0) { throw 'runner must reject calls without -Preview or -ConfirmStaging' }

$preview = & powershell -NoProfile -ExecutionPolicy Bypass -File $runner -Preview | ConvertFrom-Json
if ($preview.mutating -ne $false) { throw 'preview must be non-mutating' }
if ($preview.expectedMessageCount -ne 1224) { throw 'preview count mismatch' }
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-message-library-staging-readback.test.ps1
```

Expected: FAIL because the runner is absent.

- [ ] **Step 3: Implement owner-authenticated readback**

The TypeScript script queries only aggregate/ID/hash fields and verifies:

```ts
const expectedBookCounts = {
  A1: 211, A2: 152, A3: 108, A4: 129, A5: 91,
  A6: 124, A7: 166, A8: 121, A9: 122,
};

assert.equal(totalActiveMessages, 1224);
assert.deepEqual(actualBookCounts, expectedBookCounts);
assert.equal(appliedRun.manifestSha256, expectedManifestSha256);
assert.equal(appliedRun.status, "applied");
assert.ok(guideSectionCount > 0);
```

Also query with a synthetic non-owner JWT and require zero rows or HTTP 403. Never print JWTs, keys, full message bodies, guide bodies, or raw PostgREST error bodies.

- [ ] **Step 4: Implement preview/confirm PowerShell wrapper**

Reuse `check-staging-supabase.ps1`. `-Preview` prints project identity, expected counts, manifest-hash prefix, receipt ID, commands, and `mutating=false`. `-ConfirmStaging` runs readback and writes `docs/MESSAGE_LIBRARY_STAGING_EVIDENCE.md` containing only timestamp, project ref, count/hash results, RLS result, import receipt ID, and PASS/FAIL.

- [ ] **Step 5: Write the operator runbook**

Document exact sequence:

1. Build manifest locally and record source/manifest hashes.
2. Run unit/static/local Supabase tests.
3. Apply migration to staging using the existing guarded migration workflow.
4. Configure only `MESSAGE_LIBRARY_IMPORT_MANIFEST_PATH` server-side.
5. Open `/imports`, run preview, inspect 1,224 and A1-A9/A10 counts, then explicitly approve.
6. Apply and capture the receipt ID.
7. Run staging security matrix and message readback.
8. Verify `/message-library`, client, reminder, schedule, favorite, recent, guide, personalization, and copy workflows.
9. Confirm there is no LINE send/broadcast action.
10. Keep A15/A16 marked incomplete until their separate runtime work is implemented and tested.

- [ ] **Step 6: Run complete local regression**

Run sequentially:

```powershell
npm.cmd run schema:validate
npm.cmd run check
npm.cmd test -- --run
npm.cmd run security:test:local
npm.cmd run build
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.test.ps1
powershell -ExecutionPolicy Bypass -File scripts/run-message-library-staging-readback.test.ps1
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.ps1 -Preview
powershell -ExecutionPolicy Bypass -File scripts/run-message-library-staging-readback.ps1 -Preview
```

Expected: every local test/build passes; both staging commands remain preview-only and report no mutation.

- [ ] **Step 7: Perform the human-gated staging workflow**

After the user explicitly authorizes staging mutation, run the existing migration confirmation, manually approve the import in `/imports`, apply it, and then run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.ps1 -ConfirmStaging
powershell -ExecutionPolicy Bypass -File scripts/run-message-library-staging-readback.ps1 -ConfirmStaging
```

Expected: security and message-library evidence both report PASS. This proves staging behavior only; it does not enable LINE outbound messaging or establish full production readiness.

- [ ] **Step 8: Commit verification and runbook**

```powershell
git add scripts/message-library-staging-readback.ts scripts/run-message-library-staging-readback.ps1 scripts/run-message-library-staging-readback.test.ps1 scripts/staging-adapter-smoke.ts scripts/run-staging-adapter-smoke.ps1 docs/MESSAGE_LIBRARY_IMPORT_RUNBOOK.md docs/STAGING_SUPABASE_RUNBOOK_20260804.md
git commit -m "test: verify message library staging readback"
```

## Final Acceptance Checklist

- [ ] Exactly 1,224 active `insurance_message_library_v1` messages exist in the target workspace.
- [ ] A1-A9 counts equal 211/152/108/129/91/124/166/121/122.
- [ ] A10 guide sections cover all 14 source pages and remain separate from message totals.
- [ ] Source SQLite/JSON/CSV/source JSON/ZIP/PDF/Markdown hashes are unchanged.
- [ ] Re-running the same manifest produces zero inserts, zero updates, and 1,224 unchanged rows.
- [ ] Owner can search, filter, favorite, use recent history, personalize, copy, read A10, review rules, and use contextual recommendations.
- [ ] Non-owner, other-workspace, and anonymous access fail at both API and RLS layers.
- [ ] Import apply requires a matching approved manifest hash and writes a readback receipt.
- [ ] Any apply error rolls back the entire batch.
- [ ] Missing source rows never delete or archive CRM messages.
- [ ] Recommendation reasons are displayed and missing sensitive attributes are never inferred.
- [ ] A5 requires explicit manual-event selection.
- [ ] No automatic LINE send, broadcast, arbitrary recipient, or proactive outbound path exists.
- [ ] Schema validation, type check, unit tests, local Supabase matrix, build, staging security matrix, and staging readback pass independently.
- [ ] A15/A16 remain a separate deployment block until implemented and proven at runtime.
