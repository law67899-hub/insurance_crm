# CRM Wave 6 Release Quality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete responsive/accessibility hardening, automated browser coverage, formal staging verification and a truthful release-evidence index without deploying or importing real data.

**Architecture:** Shared UI state primitives remove page-by-page inconsistency, route-level lazy loading controls bundle size, and Playwright verifies critical user journeys in demo/synthetic mode. Guarded PowerShell scripts compose migration, RLS, adapter, Drive-mock, Vector and log-readback evidence while stopping before any unapproved mutation.

**Tech Stack:** React, TypeScript, Vitest, Playwright Chromium, Vite, Supabase CLI with transaction-safe SQL assertions, PowerShell.

## Global Constraints

- Waves 1-5 must be accepted and the worktree clean before starting.
- All automated browser fixtures are synthetic and run with `CRM_DATA_PROVIDER=demo` or a separately configured synthetic staging workspace.
- Do not push GitHub, deploy, import real data, write Notion, mutate existing Drive, or enable LINE outbound.
- A warning, file presence or single smoke test is not production evidence. Record each layer separately.
- Any staging migration/data mutation requires a preview, explicit project-ref display and a user-approved `-ConfirmStaging` invocation.
- Vector must be healthy and a synthetic event must be readable from Supabase Logs/Analytics before the deployment gate can be marked passed.

---

### Task 1: Standardize loading, empty, error, permission and unsaved-form states

**Files:**
- Create: `client/src/components/AsyncPageState.tsx`
- Create: `client/src/components/PermissionState.tsx`
- Create: `client/src/hooks/useUnsavedChanges.ts`
- Create: `client/src/hooks/useUnsavedChanges.test.ts`
- Modify: `client/src/pages/Home.tsx`
- Modify: `client/src/pages/ClientsPage.tsx`
- Modify: `client/src/pages/ClientDetailPage.tsx`
- Modify: `client/src/pages/HouseholdsPage.tsx`
- Modify: `client/src/pages/PoliciesPage.tsx`
- Modify: `client/src/pages/RemindersPage.tsx`
- Modify: `client/src/pages/SchedulesPage.tsx`
- Modify: `client/src/pages/ClaimRecordsPage.tsx`
- Modify: `client/src/pages/OrganizationsPage.tsx`
- Modify: `client/src/pages/EnterprisePoliciesPage.tsx`
- Modify: `client/src/pages/SettingsPage.tsx`

**Interfaces:**
- Consumes: tRPC query states and role capabilities
- Produces: consistent page states and `useUnsavedChanges(isDirty)`

- [ ] **Step 1: Write failing unsaved-state tests**

```ts
it("registers beforeunload only while dirty", () => {
  const target = { addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as Window;
  const cleanup = bindUnsavedChanges(target, true);
  expect(target.addEventListener).toHaveBeenCalledWith("beforeunload", expect.any(Function));
  cleanup();
  expect(target.removeEventListener).toHaveBeenCalledWith("beforeunload", expect.any(Function));
});
```

- [ ] **Step 2: Run and confirm failure**

```powershell
npm.cmd test -- --run client/src/hooks/useUnsavedChanges.test.ts
```

Expected: FAIL because the hook/binder does not exist.

- [ ] **Step 3: Implement shared states and migrate pages**

```tsx
function PageSkeleton(props: { "aria-label": string }) {
  return <div role="status" aria-label={props["aria-label"]} className="space-y-3"><Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /></div>;
}

export function PermissionState() {
  return <Empty><EmptyHeader><EmptyTitle>沒有操作權限</EmptyTitle><EmptyDescription>你的帳號可以繼續瀏覽已授權資料，但不能執行此操作。</EmptyDescription></EmptyHeader></Empty>;
}

function RetryableError({ error }: { error: unknown }) {
  return <Alert role="alert"><AlertTitle>資料載入失敗</AlertTitle><AlertDescription>{toSafeErrorMessage(error)}</AlertDescription></Alert>;
}

const getTrpcErrorCode = (error: unknown) => typeof error === "object" && error !== null && "data" in error && typeof (error as { data?: { code?: unknown } }).data?.code === "string" ? (error as { data: { code: string } }).data.code : null;
const toSafeErrorMessage = (error: unknown) => getTrpcErrorCode(error) === "SERVICE_UNAVAILABLE" ? "服務暫時無法使用，請稍後再試。" : "請重新整理後再試。";
const isForbidden = (error: unknown) => getTrpcErrorCode(error) === "FORBIDDEN";

export function AsyncPageState(props: { loading: boolean; error?: unknown; empty: boolean; emptyTitle: string; emptyAction?: React.ReactNode; children: React.ReactNode }) {
  if (props.loading) return <PageSkeleton aria-label="載入中" />;
  if (isForbidden(props.error)) return <PermissionState />;
  if (props.error) return <RetryableError error={props.error} />;
  if (props.empty) return <Empty title={props.emptyTitle}>{props.emptyAction}</Empty>;
  return <>{props.children}</>;
}
```

```ts
export function bindUnsavedChanges(target: Pick<Window, "addEventListener" | "removeEventListener">, dirty: boolean): () => void {
  if (!dirty) return () => undefined;
  const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
  target.addEventListener("beforeunload", handler);
  return () => target.removeEventListener("beforeunload", handler);
}
```

Every listed page must use this component and keep its primary action visible in empty state. Every create/edit dialog must bind unsaved changes and ask before close/navigation. Destructive actions use `AlertDialog` with entity name and impact summary.

- [ ] **Step 4: Run focused and full type tests**

```powershell
npm.cmd test -- --run client/src/hooks/useUnsavedChanges.test.ts
npm.cmd run check
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add client/src/components/AsyncPageState.tsx client/src/components/PermissionState.tsx client/src/hooks client/src/pages
git commit -m "feat: standardize CRM page states"
```

---

### Task 2: Add route code splitting and bundle budgets

**Files:**
- Modify: `client/src/App.tsx`
- Modify: `vite.config.ts`
- Create: `scripts/check-bundle-budget.mjs`
- Create: `scripts/check-bundle-budget.test.mjs`
- Modify: `package.json`

**Interfaces:**
- Consumes: existing routes
- Produces: lazy route chunks and `npm run check:bundle`

- [ ] **Step 1: Write failing budget test**

```js
import assert from "node:assert/strict";
import { evaluateManifest } from "./check-bundle-budget.mjs";

const result = evaluateManifest({ "main.js": 410_000, "policies.js": 120_000 });
assert.equal(result.ok, true);
assert.equal(evaluateManifest({ "main.js": 600_000 }).ok, false);
```

- [ ] **Step 2: Run and confirm failure**

```powershell
node scripts/check-bundle-budget.test.mjs
```

Expected: FAIL because the budget module is absent.

- [ ] **Step 3: Implement lazy routes and budget script**

```tsx
const Home = lazy(() => import("./pages/Home"));
const ClientsPage = lazy(() => import("./pages/ClientsPage"));
const ClientDetailPage = lazy(() => import("./pages/ClientDetailPage"));
const HouseholdsPage = lazy(() => import("./pages/HouseholdsPage"));
const PoliciesPage = lazy(() => import("./pages/PoliciesPage"));
const RemindersPage = lazy(() => import("./pages/RemindersPage"));
const SchedulesPage = lazy(() => import("./pages/SchedulesPage"));
const ClaimRecordsPage = lazy(() => import("./pages/ClaimRecordsPage"));
const OrganizationsPage = lazy(() => import("./pages/OrganizationsPage"));
const EnterprisePoliciesPage = lazy(() => import("./pages/EnterprisePoliciesPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ImportReviewPage = lazy(() => import("./pages/ImportReviewPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
```

```js
export function evaluateManifest(assetSizes) {
  const oversized = Object.entries(assetSizes).filter(([name, size]) => name.endsWith(".js") && size > (name.includes("main") ? 500_000 : 250_000));
  return { ok: oversized.length === 0, oversized };
}
```

Enable Vite manifest output, make the script read `dist/.vite/manifest.json` plus emitted asset sizes, and add `"check:bundle": "node scripts/check-bundle-budget.mjs dist"` to package scripts.

- [ ] **Step 4: Build and enforce budget**

```powershell
node scripts/check-bundle-budget.test.mjs
npm.cmd run build
npm.cmd run check:bundle
```

Expected: PASS; no initial route chunk exceeds the defined budget.

- [ ] **Step 5: Commit**

```powershell
git add client/src/App.tsx vite.config.ts scripts/check-bundle-budget.mjs scripts/check-bundle-budget.test.mjs package.json
git commit -m "perf: split CRM routes and enforce bundle budget"
```

---

### Task 3: Add Playwright critical-journey coverage

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Create: `playwright.config.ts`
- Create: `tests/e2e/fixtures/synthetic.ts`
- Create: `tests/e2e/navigation.spec.ts`
- Create: `tests/e2e/client360.spec.ts`
- Create: `tests/e2e/household-policy.spec.ts`
- Create: `tests/e2e/work-claims-enterprise-settings.spec.ts`

**Interfaces:**
- Consumes: demo provider and all route UIs
- Produces: `npm run test:e2e` Chromium suite with screenshots/traces on failure

- [ ] **Step 1: Add the test runner and a failing navigation test**

```powershell
corepack.cmd pnpm add -D @playwright/test
```

```ts
import { test, expect } from "@playwright/test";

test("loads every primary CRM route without a runtime error", async ({ page }) => {
  for (const path of ["/", "/clients", "/households", "/policies", "/reminders", "/schedules", "/claims", "/organizations", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByText("發生未預期錯誤")).toHaveCount(0);
  }
});
```

- [ ] **Step 2: Run and confirm the harness/selector failure**

```powershell
npx.cmd playwright install chromium
npm.cmd run test:e2e -- tests/e2e/navigation.spec.ts
```

Expected: FAIL until config, demo server variables and consistent `<main>` landmark are present.

- [ ] **Step 3: Implement config, fixtures and journeys**

```ts
export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: "http://127.0.0.1:3210", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: {
    command: "npx.cmd tsx server/_core/index.ts",
    url: "http://127.0.0.1:3210",
    env: { NODE_ENV: "development", CRM_DATA_PROVIDER: "demo", CRM_DEMO_MODE: "true", PORT: "3210", JWT_SECRET: "synthetic-test-only-secret" },
    reuseExistingServer: false,
  },
});
```

Add package script `"test:e2e": "playwright test"`. Tests must cover: client ROC/company phone/occupation save, household generation tree, policy main+rider disclosure, reminder postpone, schedule view switch, claim valid actions and mock Drive link, enterprise primary contact, settings outbound-disabled/read-only labels. Use role/label/test IDs, never CSS position selectors.

- [ ] **Step 4: Run Chromium suite**

```powershell
npm.cmd run test:e2e
```

Expected: PASS with synthetic demo data; failure artifacts contain no secrets or real customer data.

- [ ] **Step 5: Commit**

```powershell
git add package.json pnpm-lock.yaml playwright.config.ts tests/e2e
git commit -m "test: add CRM browser journeys"
```

---

### Task 4: Expand guarded staging adapter and API smoke tests

**Files:**
- Modify: `scripts/staging-adapter-smoke.ts`
- Modify: `scripts/run-staging-adapter-smoke.ps1`
- Modify: `scripts/run-staging-adapter-smoke.test.ps1`
- Create: `scripts/staging-core-crm-smoke.ts`
- Create: `scripts/staging-core-crm-smoke.test.ts`

**Interfaces:**
- Consumes: authenticated synthetic owner JWT and all formal repositories
- Produces: one rollback/cleanup-safe staging smoke covering all waves

- [ ] **Step 1: Write failing script-contract test**

```ts
it("enumerates every core repository and never enables real-data or Drive writes", () => {
  expect(buildSmokeManifest()).toMatchObject({
    modules: ["clients","households","policies","reminders","schedules","claims","organizations","settings"],
    syntheticOnly: true,
    driveWrite: false,
    notionWrite: false,
  });
});
```

- [ ] **Step 2: Run and confirm missing manifest failure**

```powershell
npm.cmd test -- --run scripts/staging-core-crm-smoke.test.ts
```

Expected: FAIL because the script does not exist.

- [ ] **Step 3: Implement preview/confirm smoke**

The PowerShell wrapper must require `CRM_ENV=staging`, `CRM_DATA_PROVIDER=supabase`, project ref, URL, publishable key, access token, field encryption key and authenticated owner JWT. `-Preview` prints project identity, modules, `syntheticOnly=true`, `driveWrite=false`, `notionWrite=false`, and `mutating=true`; it performs no write. `-ConfirmStaging` creates uniquely prefixed synthetic rows, exercises each repository/route, verifies unauthorized client blocking, then archives/cleans only rows carrying that synthetic run ID.

```ts
export const buildSmokeManifest = () => ({ modules: ["clients","households","policies","reminders","schedules","claims","organizations","settings"], syntheticOnly: true, driveWrite: false, notionWrite: false });
```

- [ ] **Step 4: Run local script tests and preview only**

```powershell
npm.cmd test -- --run scripts/staging-core-crm-smoke.test.ts
powershell -ExecutionPolicy Bypass -File .\scripts\run-staging-adapter-smoke.ps1 -Preview
```

Expected: tests PASS and preview prints the confirmed staging project identity without mutation. Stop here until the user separately approves `-ConfirmStaging` for the new wave migrations/data.

- [ ] **Step 5: Commit**

```powershell
git add scripts/staging-adapter-smoke.ts scripts/run-staging-adapter-smoke.ps1 scripts/run-staging-adapter-smoke.test.ps1 scripts/staging-core-crm-smoke.ts scripts/staging-core-crm-smoke.test.ts
git commit -m "test: expand guarded staging CRM smoke"
```

---

### Task 5: Compose the local release gate and evidence index

**Files:**
- Create: `scripts/run-core-crm-release-gate.ps1`
- Create: `scripts/run-core-crm-release-gate.test.ps1`
- Modify: `scripts/check-vector-runtime.ps1`
- Create: `docs/verification/core-crm-release-evidence.md`

**Interfaces:**
- Consumes: all local/staging/security/build/e2e scripts
- Produces: fail-closed gate summary with evidence categories and remaining approvals

- [ ] **Step 1: Write failing release-script tests**

```powershell
$env:CRM_TEST_VECTOR_STATUS = "unhealthy"
$failed = $false
try { & $script -Preview } catch { $failed = $_.Exception.Message -match "VECTOR_UNHEALTHY" }
if (-not $failed) { throw "RELEASE GATE TEST FAILED: unhealthy Vector was accepted" }

$env:CRM_TEST_VECTOR_STATUS = "healthy"
$result = (& $script -Preview | ConvertFrom-Json)
if ($result.staging.status -ne "not_run") { throw "RELEASE GATE TEST FAILED: preview was recorded as staging evidence" }
```

- [ ] **Step 2: Run and confirm missing-script failure**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-core-crm-release-gate.test.ps1
```

Expected: non-zero exit because the release script is absent.

- [ ] **Step 3: Implement a non-secret evidence runner**

The runner executes local unit, type, schema, security, build, bundle and Playwright gates; calls `check-vector-runtime.ps1`; and records command, timestamp, exit code and sanitized summary. Staging, Logs/Analytics readback and Drive live synthetic tests are marked `not_run` until separately executed. It must throw when a required local gate fails and must never write environment values.

```json
{
  "layer": "local",
  "checks": { "unit": "passed", "type": "passed", "schema": "passed", "security": "passed", "build": "passed", "e2e": "passed" },
  "staging": "not_run",
  "deployment": "not_authorized",
  "realImport": "not_authorized"
}
```

Write `core-crm-release-evidence.md` as an index with links/commands and explicit `passed|failed|not_run|not_authorized` states; do not paste logs containing IDs, names, JWTs or keys.

- [ ] **Step 4: Run the complete local Wave 6 gate**

```powershell
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
npm.cmd run check:bundle
npm.cmd run test:e2e
npm.cmd run security:test:local
powershell -ExecutionPolicy Bypass -File .\scripts\run-core-crm-release-gate.ps1 -Preview
```

Expected: local gates PASS. Staging, Drive live upload, Logs/Analytics readback, deployment and real import remain clearly not run/not authorized unless separate evidence exists.

- [ ] **Step 5: Commit**

```powershell
git add scripts/run-core-crm-release-gate.ps1 scripts/run-core-crm-release-gate.test.ps1 scripts/check-vector-runtime.ps1 docs/verification/core-crm-release-evidence.md
git commit -m "test: add CRM release evidence gate"
```

---

### Task 6: Perform final visual, accessibility and security review

**Files:**
- Modify only files with verified defects found by this review
- Update: `docs/verification/core-crm-release-evidence.md`

**Interfaces:**
- Consumes: built app and all evidence
- Produces: defect-free local release candidate and an honest handoff

- [ ] **Step 1: Audit critical pages at desktop and mobile widths**

Use Chromium widths 1440x900, 1024x768 and 390x844. Verify navigation order, collapsible settings, no horizontal page overflow, family-tree fallback, policy rider disclosure, dialogs, empty states, focus visibility and labels.

- [ ] **Step 2: Run keyboard and automated accessibility checks**

Tab through each critical route without a mouse; verify skip/main landmark, logical focus order, visible focus, Escape behavior, dialog focus return and tree/list alternatives. Record each page as passed or failed in the evidence index.

- [ ] **Step 3: Run a final secret and unsafe-feature scan**

```powershell
git grep -n -E "service_role|SUPABASE_ACCESS_TOKEN=|CRM_FIELD_ENCRYPTION_KEY=|GOOGLE_DRIVE_REFRESH_TOKEN|pushMessage|broadcast.send" -- ':!pnpm-lock.yaml' ':!.env.example'
```

Expected: no committed credential values and no enabled outbound call. Environment-variable names may appear only in guarded server/scripts/docs contexts.

- [ ] **Step 4: Fix and checkpoint only defects proven by Steps 1-3**

For each defect, first add a focused failing test, apply the smallest fix, rerun the focused test and relevant wave gate, then commit only that defect's files with `fix: <verified behavior>`. If no defect is found, make no code commit.

- [ ] **Step 5: Run final regression from a clean tree**

```powershell
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
npm.cmd run check:bundle
npm.cmd run test:e2e
npm.cmd run security:test:local
git status --short
```

Expected: every command PASS and `git status --short` empty after any review fixes are committed.

- [ ] **Step 6: Create the local release-candidate evidence checkpoint**

```powershell
git add docs/verification/core-crm-release-evidence.md
git commit -m "docs: finalize CRM release candidate evidence"
```

If there is no evidence change, do not create an empty commit. Stop and ask the user whether to review locally, authorize staging confirmation, push GitHub, or prepare deployment; none is implied by completing Wave 6.

## Wave 6 Acceptance

- All critical pages have consistent state/error/permission behavior and unsaved-form protection.
- Initial and route chunks meet the explicit bundle budget.
- Chromium synthetic journeys pass across all six waves.
- Local security, schema, type, unit and build gates pass.
- Vector and Logs/Analytics are either proven with separate evidence or explicitly remain blocking.
- Evidence clearly separates local, staging, Drive, deployment and import status.
- No external mutation occurs without its own approval.
