# CRM Core Operational Program Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the approved CRM core operational website through six independently testable vertical waves, without real-data import, deployment, GitHub push, or Google Drive mutation.

**Architecture:** React pages call provider-neutral tRPC DTOs. Domain services depend on repository interfaces selected server-side by `CRM_DATA_PROVIDER`; demo and Supabase adapters implement the same contracts, while PostgreSQL RLS/RPCs enforce workspace and role boundaries. This program file coordinates six self-contained wave plans and their release gates.

**Tech Stack:** React 19, TypeScript 5.9, Vite 7, tRPC 11, Zod 4, Vitest 2, Supabase PostgreSQL/PostgREST/Auth, PowerShell, Google Drive OAuth/Picker adapter.

## Global Constraints

- Work only in `C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\.worktrees\household-family-tree` on branch `codex/household-family-tree-implementation`.
- Use synthetic data only; do not import any real customer, policy, claim, asset, visit, Notion, SQLite, or Drive content.
- Notion remains read-only. Google Drive remains read-only and mocked until a separate live synthetic-upload approval is granted.
- Do not deploy, push GitHub, merge to the original branch, or enable LINE outbound messaging without separate user approval.
- Browser code may receive only the Supabase publishable key and authenticated user JWT. Never expose a service-role key, CLI PAT, database password, field-encryption key, or OAuth refresh token.
- `CRM_DATA_PROVIDER=supabase` must fail closed when configuration or authentication is missing; it must never silently fall back to demo or legacy MySQL.
- Workspace identity comes from an authenticated server session, never from arbitrary frontend input.
- Formal entity IDs are strings, PostgreSQL IDs are UUIDs, dates are ISO strings, and money crosses the API as decimal strings.
- Current write policy remains owner-only. `admin`, `advisor`, and `read_only` are read-only; `ai_service` uses only explicitly granted narrow RPCs.
- Use `npm.cmd` on Windows. Run tests sequentially if pnpm reports a non-interactive modules-directory error.
- Every implementation task follows red-green-refactor, ends with an independently reviewable local commit, and runs the specified focused tests before the full gate.

---

## Plan Set and Dependency Order

| Order | Plan | Independently testable result | Depends on |
| --- | --- | --- | --- |
| 1 | `2026-08-12-crm-wave-1-client360-dashboard.md` | Formal repository boundary, authenticated workspace context, Client 360 and dashboard | Approved design |
| 2 | `2026-08-12-crm-wave-2-household-family-tree.md` | Household CRUD and one traditional family tree per household | Wave 1 contracts |
| 3 | `2026-08-12-crm-wave-3-policy-coverage-groups.md` | Policy group, main coverage, riders and expandable UI | Wave 1 contracts |
| 4 | `2026-08-12-crm-wave-4-work-management-claims.md` | Reminders, schedules, claims and read-only Drive linking | Waves 1 and 3 |
| 5 | `2026-08-12-crm-wave-5-enterprise-settings.md` | Organizations, enterprise policies and consolidated settings | Waves 1 and 3 |
| 6 | `2026-08-12-crm-wave-6-release-quality.md` | Accessibility, responsive UI, browser regression and release evidence | Waves 1-5 |

Do not execute the older standalone `2026-08-12-household-family-tree-implementation.md`; Wave 2 supersedes it and uses the integrated provider/auth contracts from Wave 1.

## Locked File Structure

### Shared contracts

- `shared/crm/common.ts`: IDs, roles, ISO dates, decimal-money schemas, paged results and API error codes.
- `shared/crm/client360.ts`: client, address, finance, asset and interaction DTOs.
- `shared/crm/households.ts`: people, relation commands and tree DTOs.
- `shared/crm/policies.ts`: policy group, main/rider and party DTOs.
- `shared/crm/work.ts`: reminder and schedule DTOs.
- `shared/crm/claims.ts`: claim state machine and Drive document-link DTOs.
- `shared/crm/organizations.ts`: organization, contact and enterprise-policy DTOs.
- `shared/crm/settings.ts`: read-only capability, integration-state and preference DTOs.
- `shared/crm/index.ts`: public shared-contract entry point only.

### Server boundaries

- `server/auth/crmSession.ts`: validate Supabase bearer token and resolve one active workspace membership.
- `server/repositories/contracts/*.ts`: one repository interface per domain.
- `server/repositories/demo/*.ts`: demo implementations and numeric-ID conversion.
- `server/repositories/supabase/*.ts`: formal PostgREST/RPC implementations.
- `server/repositories/createRepositories.ts`: fail-closed provider selection.
- `server/services/*.ts`: domain rules and transaction orchestration.
- `server/routers/*.ts`: thin tRPC input/output adapters.
- `server/routers.ts`: router composition and `AppRouter` export only.

### Client boundaries

- `client/src/features/<domain>/`: domain components, forms, view models and focused tests.
- Existing `client/src/pages/*.tsx`: route-level composition only; move large domain-specific markup into feature folders as each wave touches it.
- `client/src/components/DashboardLayout.tsx`: navigation and consolidated settings group only.

### Database and verification

- `supabase/migrations/202608120001_*.sql` through `202608120005_*.sql`: additive or explicitly safe formal-schema changes.
- `supabase/tests/0009_*.sql` through `0013_*.sql`: transaction-safe SQL/runtime security matrices paired to migrations.
- `scripts/run-staging-*.ps1`: guarded staging verification; every mutating path requires `CRM_ENV=staging` and `-ConfirmStaging`.
- `docs/verification/core-crm-release-evidence.md`: generated evidence index after Wave 6; contains no secrets or customer data.

## Agent Workflow

1. Root agent owns shared contracts, `server/routers.ts`, migration numbering, final integration, and checkpoints.
2. A worker receives exactly one task with explicit file ownership and acceptance tests. Workers are told others may edit the repository and must not revert unrelated changes.
3. After each task, run a spec-conformance review, then a code-quality/security review before accepting the commit.
4. Do not let two workers edit the same shared contract, router composition file, migration, or navigation component concurrently.
5. Run the wave gate after every accepted task sequence. Start the next wave only from a clean worktree.

## Spec Coverage Matrix

| Approved design requirement | Owning implementation task |
| --- | --- |
| Provider-neutral DTO/repository architecture, request JWT, fail-closed provider, error mapping | Wave 1 Tasks 1-2 |
| Client list, complete Client 360, ROC date conversion, company phone, occupation code/name/grade, finance/assets/loans, encrypted visits | Wave 1 Tasks 3-5 |
| Repository-backed operational dashboard | Wave 1 Task 6; automatic work-source reminders join in Wave 4 |
| One household/one traditional tree, direct/reverse pairs, derived relatives, cycle/scope protection | Wave 2 Tasks 1-4 |
| Policy group/main/rider normalized model, locked shared fields, exceptions, parties and beneficiaries | Wave 3 Tasks 1-5 |
| Reminder lifecycle/dedup and schedule list/day/week/month plus completion interaction | Wave 4 Tasks 1-4 |
| Formal claim state/history, protected health data and read-only Google Drive linking | Wave 4 Tasks 1-2 and 5-6 |
| Organizations, contacts and enterprise policies without roster CRUD | Wave 5 Tasks 1-4 |
| Permission, LINE, in-app notification and read-only import settings | Wave 5 Tasks 2 and 5 |
| Loading/empty/error/permission states, responsive/accessibility, unsaved forms and action confirmations | Wave 6 Tasks 1 and 6 |
| Bundle optimization and browser regression | Wave 6 Tasks 2-3 |
| Staging synthetic verification, RLS/runtime security, Vector/log evidence and truthful release gate | Wave 6 Tasks 4-6 |
| Deferred client/claim numbering and Drive auto-organization | Enforced as global exclusions in the program and Waves 1/4 |

## Program Baseline

### Task 0: Confirm execution baseline

**Files:**
- Read: `docs/superpowers/specs/2026-08-12-core-operational-crm-integration-design.md`
- Read: all six wave plans listed above
- Verify: repository status only; no file modification

**Interfaces:**
- Consumes: approved design commit `83332f4`
- Produces: a clean, verified starting point for Wave 1

- [ ] **Step 1: Verify branch and worktree cleanliness**

```powershell
git status --short --branch
```

Expected: branch `codex/household-family-tree-implementation` and no uncommitted files.

- [ ] **Step 2: Verify no secret file is tracked**

```powershell
git ls-files ".env*"
```

Expected: only `.env.example`; no `.env`, `.env.local`, tokens or generated credentials.

- [ ] **Step 3: Run the current baseline gate**

```powershell
npm.cmd test -- --run
npm.cmd run check
npm.cmd run build
```

Expected: all existing Vitest suites pass, TypeScript exits 0, and the production build exits 0. Record warnings separately; do not call warnings failures unless the exit code or behavior is affected.

## Wave Gates

After each wave, run these commands from the worktree:

```powershell
npm.cmd test -- --run
npm.cmd run check
npm.cmd run schema:validate
npm.cmd run build
```

For waves that add a migration, also run:

```powershell
npx.cmd --yes supabase@latest db push --linked --dry-run
npm.cmd run security:test:local
```

Expected: every command exits 0. The migration dry run lists only the migration from the current accepted wave when staging has not yet been updated, or reports the remote database up to date after a separately approved staging push.

## Checkpoint Convention

Use one local commit per independently reviewable task. Allowed prefixes:

- `test:` failing/contract test that is useful independently
- `refactor:` provider boundary with no behavior change
- `feat:` completed vertical capability
- `fix:` defect found by a gate
- `docs:` plan or evidence update

Before every commit:

```powershell
git diff --check
git status --short
git diff --name-only
```

Expected: no whitespace error, only task-owned files changed, and no secret/config file added.

## Program Completion Gate

The program is complete only when all six wave plans have every checkbox completed, the worktree is clean, and Wave 6 has created an evidence index that distinguishes:

- local unit/contract/build results;
- local Supabase/RLS results;
- staging synthetic results;
- Drive read-only or separately approved synthetic-upload results;
- Vector and Logs/Analytics readback;
- items still requiring user approval: GitHub push, deployment and real-data import.

Completion of this plan does not itself authorize any of those three external actions.
