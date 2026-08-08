# Staging Supabase CRM Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不修改 Notion、不匯入真實客戶資料、不正式部署的前提下，將 CRM 從本機 demo/Drizzle 路徑推進到可驗證的 staging Supabase 路徑。

**Architecture:** 以 `CRM_ENV=staging` 與 `CRM_DATA_PROVIDER=supabase` 作為環境閘門；所有 staging 變更都由明確的 PowerShell 腳本執行，腳本預設只做 preflight，任何 migration/apply 都需要 staging confirmation。網站使用既有 Supabase REST/RPC adapter；資料驗證先使用 synthetic seed，再進行瀏覽器/API smoke test，最後才產生 read-only mapping dry-run。

**Tech Stack:** React/Vite、tRPC/Express、Supabase CLI、PostgreSQL/RLS、PowerShell、Vitest、Playwright-compatible browser checks、SQLite/Notion read-only mapping。

## Global Constraints

- `CRM_ENV` 必須是 `staging` 才能執行遠端 Supabase 動作；`production` 與空值一律 fail-closed。
- 不在 shell output、log、測試報告或 Git 中輸出 `SUPABASE_ACCESS_TOKEN`、service-role key、`CRM_FIELD_ENCRYPTION_KEY` 或任何完整 API key。
- staging 只使用 synthetic seed；禁止匯入 `國泰CRM客戶資料.sqlite` 的真實資料。
- Notion 只允許 search/fetch/readback；禁止 create/update/append/delete。
- 不在本計畫中進行正式部署；部署後檢查只允許針對隔離 staging URL。
- 現有 `main` 工作副本有未提交變更；所有修改採 additive patch，不使用 reset、checkout 或覆寫既有檔案。
- Docker `tcp://127.0.0.1:2375` 只供本機 Vector 驗證；正式環境改用 TLS、受保護 socket 或隔離 CI/Linux runner。

---

### Task 1: 建立 staging 環境安全 preflight

**Files:**
- Create: `scripts/check-staging-supabase.ps1`
- Modify: `.env.example`
- Test: `scripts/check-staging-supabase.test.ps1`
- Docs: `docs/STAGING_SUPABASE_RUNBOOK_20260804.md`

**Interfaces:**
- Consumes: `CRM_ENV`, `CRM_DATA_PROVIDER`, `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, `CRM_FIELD_ENCRYPTION_KEY` from the process environment.
- Produces: sanitized JSON/status output with `environment`, `projectRef`, `urlHost`, `provider`, `secretPresence`, and `nextAction`; never outputs secret values.

- [ ] **Step 1: Write the failing preflight tests**

  `scripts/check-staging-supabase.test.ps1` must invoke the script in isolated PowerShell processes and assert:

  ```powershell
  # Missing CRM_ENV must exit non-zero and mention "CRM_ENV=staging".
  # CRM_ENV=production must exit non-zero and never call Supabase CLI.
  # CRM_ENV=staging with all required variables must exit zero and print only URL host/project ref.
  # Output must not contain the sentinel values "TEST_ACCESS_TOKEN" or "TEST_ENCRYPTION_KEY".
  ```

- [ ] **Step 2: Run the tests and verify they fail**

  Run: `powershell -ExecutionPolicy Bypass -File scripts/check-staging-supabase.test.ps1`

  Expected: FAIL because `scripts/check-staging-supabase.ps1` does not exist yet.

- [ ] **Step 3: Implement the minimal fail-closed preflight**

  `scripts/check-staging-supabase.ps1` must:

  1. Set `$ErrorActionPreference = "Stop"`.
  2. Require `$env:CRM_ENV -eq "staging"` and `$env:CRM_DATA_PROVIDER -eq "supabase"`.
  3. Require non-empty `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, and `CRM_FIELD_ENCRYPTION_KEY`.
  4. Reject URLs whose host is `localhost`, `127.0.0.1`, or `0.0.0.0` because this script is for remote staging.
  5. Validate `CRM_FIELD_ENCRYPTION_KEY` length as either 64 hex characters or a base64 value that decodes to 32 bytes, without printing it.
  6. Return sanitized JSON and exit `0`; on any failure, write a sanitized error and exit non-zero.

- [ ] **Step 4: Add staging variable documentation without real values**

  Add the staging-only variables and a warning to `.env.example`; update `docs/STAGING_SUPABASE_RUNBOOK_20260804.md` with the exact invocation:

  ```powershell
  $env:CRM_ENV = "staging"
  $env:CRM_DATA_PROVIDER = "supabase"
  powershell -ExecutionPolicy Bypass -File scripts/check-staging-supabase.ps1
  ```

- [ ] **Step 5: Run the tests and verify they pass**

  Run: `powershell -ExecutionPolicy Bypass -File scripts/check-staging-supabase.test.ps1`

  Expected: PASS with zero secret sentinel leakage.

### Task 2: Apply staging migrations with an explicit confirmation gate

**Files:**
- Create: `scripts/apply-staging-migrations.ps1`
- Test: `scripts/apply-staging-migrations.test.ps1`
- Modify: `docs/STAGING_SUPABASE_RUNBOOK_20260804.md`

**Interfaces:**
- Consumes: successful Task 1 environment and a literal `-ConfirmStaging` switch.
- Produces: migration version list and exit code; no seed/customer rows are imported by this script.

- [ ] **Step 1: Write the failing confirmation tests**

  Assert that the script exits non-zero when `CRM_ENV` is absent, when `CRM_ENV=production`, and when `-ConfirmStaging` is omitted. Assert that the generated CLI command includes only `db push --linked` and never includes a seed/import command.

- [ ] **Step 2: Run the tests and verify they fail**

  Run: `powershell -ExecutionPolicy Bypass -File scripts/apply-staging-migrations.test.ps1`

  Expected: FAIL because the script does not exist.

- [ ] **Step 3: Implement the guarded migration runner**

  The runner must call Task 1 preflight, require `-ConfirmStaging`, use the official Supabase CLI with the linked staging project, capture the migration output, sanitize keys, and abort on non-zero exit. It must not run `db reset`, `seed`, `import`, or any Notion command.

- [ ] **Step 4: Run tests and a dry command preview**

  Run: `powershell -ExecutionPolicy Bypass -File scripts/apply-staging-migrations.test.ps1` and then `powershell -ExecutionPolicy Bypass -File scripts/apply-staging-migrations.ps1 -Preview`.

  Expected: tests PASS; preview reports the intended migration command but performs no remote write.

- [ ] **Step 5: Apply only after the staging project is confirmed**

  Run: `powershell -ExecutionPolicy Bypass -File scripts/apply-staging-migrations.ps1 -ConfirmStaging`.

  Expected: migration versions `202607300001` through `202608030001` are applied to the staging project, with no customer import.

### Task 3: Execute staging security and adapter verification

**Files:**
- Create: `scripts/run-staging-security-matrix.ps1`
- Create: `supabase/tests/0007_staging_remote_security_test.sql`
- Test: `server/_core/supabaseRest.test.ts`
- Docs: `docs/STAGING_SECURITY_EVIDENCE_20260804.md`

**Interfaces:**
- Consumes: Task 2 migration result, synthetic staging identities for `owner`, `advisor`, `read_only`, and `ai_service`.
- Produces: role-by-role read/write matrix, secure RPC result, audit log append-only result, and redacted evidence file.

- [ ] **Step 1: Define the remote matrix assertions**

  Use the existing local test expectations from `supabase/tests/0003_security_hardening_test.sql` through `0006_client_360_secure_write_rpc_test.sql`; execute them against staging using synthetic identities and rollback-safe transactions where supported.

- [ ] **Step 2: Implement the staging runner**

  The runner must require Task 1 and Task 2 gates, reject production, use a staging-only database connection, and write only redacted pass/fail evidence. It must stop on the first failed role assertion.

- [ ] **Step 3: Verify the formal adapter**

  Set `CRM_DATA_PROVIDER=supabase` in a process-local environment, run the existing `supabaseRest` tests, and verify the server does not fall back to demo data when the Supabase provider is selected.

- [ ] **Step 4: Run the full verification**

  Run: `npm.cmd run check`, `npm.cmd test`, and `powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.ps1`.

  Expected: TypeScript exit `0`, Vitest zero failures, and every staging role matrix assertion PASS.

### Task 4: Staging website build and smoke test

**Files:**
- Create: `scripts/staging-smoke-test.ps1`
- Modify: `docs/STAGING_SUPABASE_RUNBOOK_20260804.md`
- Test: `client/src/App.tsx`, `client/src/components/DashboardLayout.tsx`, and the route pages through the staging URL

**Interfaces:**
- Consumes: Task 3 verified staging API and a staging website URL.
- Produces: redacted HTTP/browser smoke report covering dashboard, clients, client detail, households, policies, organizations, enterprise policies, claims, reminders, schedules, settings, and import review.

- [ ] **Step 1: Build the release artifact**

  Run: `npm.cmd run build`.

  Expected: Vite and server bundle exit `0`; analytics configuration warnings, if present, are recorded as deployment follow-up items rather than hidden.

- [ ] **Step 2: Implement the smoke runner**

  Check HTTP `200` for each route, API health, authenticated client list, client detail tabs, and a blocked unauthenticated request. Do not create or mutate CRM records during this test.

- [ ] **Step 3: Run the staging smoke test**

  Run: `powershell -ExecutionPolicy Bypass -File scripts/staging-smoke-test.ps1 -BaseUrl <staging-url>`.

  Expected: every route returns the intended status and no demo fallback is reported.

### Task 5: Read-only mapping dry-run and human approval package

**Files:**
- Modify: `scripts/legacy_crm_mapping_preview.py`
- Modify: `scripts/legacy_crm_mapping_preview_test.py`
- Create: `docs/STAGING_MAPPING_DRY_RUN_20260804.md`
- Preserve: `docs/NOTION_FIELD_ALIGNMENT_20260803.md`

**Interfaces:**
- Consumes: SQLite schema/rows and previously fetched Notion field metadata as read-only inputs.
- Produces: deterministic field mapping, invalid/duplicate counts, encrypted-field classification, and an import manifest with `importedRows=0`.

- [ ] **Step 1: Run existing mapping tests**

  Run: `python scripts/legacy_crm_mapping_preview_test.py`.

  Expected: existing mapping behavior remains unchanged.

- [ ] **Step 2: Generate a new dry-run receipt**

  Run the preview against a copy/read-only connection to the SQLite file; never open it in write mode. Do not call any Notion write operation.

- [ ] **Step 3: Review the approval package**

  The report must show source, target field, transform, validation status, duplicate count, and `importedRows=0`. Stop here until the user explicitly approves a later import task.

### Task 6: Final pre-deployment gate review

**Files:**
- Modify: `docs/PRODUCTION_DEPLOYMENT_GATES_20260803.md`
- Create: `docs/STAGING_GATE_EVIDENCE_20260804.md`

**Interfaces:**
- Consumes: evidence from Tasks 1–5.
- Produces: a checklist with pass/fail/blocked status and the exact remaining approvals; no deployment or import command.

- [ ] **Step 1: Re-run verification before claiming completion**

  Run the full relevant commands: `npm.cmd run check`, `npm.cmd test`, `npm.cmd run build`, staging preflight, staging security matrix, staging smoke test, and mapping dry-run.

- [ ] **Step 2: Record the gate decision**

  Mark the project `READY_FOR_HUMAN_REVIEW` only when all staging checks pass and `importedRows=0`; otherwise mark the exact blocker and stop.

- [ ] **Step 3: Keep formal deployment and real import out of scope**

  Do not run a production deploy, do not enable public traffic, and do not import real data in this plan.

