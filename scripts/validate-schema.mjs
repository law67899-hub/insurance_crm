#!/usr/bin/env node

import { readFile, readdir } from "node:fs/promises";

const initial = await readFile(
  "supabase/migrations/202607300001_initial_schema.sql",
  "utf8"
);
const rls = await readFile(
  "supabase/migrations/202607300002_rls_and_audit.sql",
  "utf8"
);
const hardening = await readFile(
  "supabase/migrations/202607300003_security_hardening.sql",
  "utf8"
);
const enterprise = await readFile(
  "supabase/migrations/202608020001_organizations_and_source_completeness.sql",
  "utf8"
);
const enterpriseTest = await readFile(
  "supabase/tests/0004_organization_source_completeness_test.sql",
  "utf8"
);
const constraintValidation = await readFile(
  "supabase/migrations/202608020002_validate_organization_source_constraints.sql",
  "utf8"
);
const client360 = await readFile(
  "supabase/migrations/202608020003_client_360_profile_assets_interactions.sql",
  "utf8"
);
const client360Test = await readFile(
  "supabase/tests/0005_client_360_security_test.sql",
  "utf8"
);
const secureWrite = await readFile(
  "supabase/migrations/202608030001_client_360_secure_write_rpcs.sql",
  "utf8"
);
const secureWriteTest = await readFile(
  "supabase/tests/0006_client_360_secure_write_rpc_test.sql",
  "utf8"
);
const advisorHardening = await readFile(
  "supabase/migrations/20260808093712_advisor_security_hardening.sql",
  "utf8"
);
const advisorHardeningTest = await readFile(
  "supabase/tests/0007_advisor_security_hardening_test.sql",
  "utf8"
);
const advisorPrivateBoundaries = await readFile(
  "supabase/migrations/20260808094628_advisor_private_rpc_boundaries.sql",
  "utf8"
);
const advisorPrivateBoundariesTest = await readFile(
  "supabase/tests/0008_advisor_private_rpc_boundaries_test.sql",
  "utf8"
);
const client360Operational = await readFile(
  "supabase/migrations/202608120001_client360_operational_fields.sql",
  "utf8"
);
const client360OperationalTest = await readFile(
  "supabase/tests/0009_client360_operational_test.sql",
  "utf8"
);
const messageLibrary = await readFile(
  "supabase/migrations/20260825010856_message_library.sql",
  "utf8"
);
const messageLibraryRuleReview = await readFile(
  "supabase/migrations/20260825010905_message_library_rule_review.sql",
  "utf8"
);
const messageLibraryTest = await readFile(
  "supabase/tests/0010_message_library_security_test.sql",
  "utf8"
);
const demo = await readFile("supabase/demo-seed.sql", "utf8");

const failures = [];
const migrationFiles = (await readdir("supabase/migrations"))
  .filter(fileName => fileName.endsWith(".sql"))
  .sort();
const expectedMigrationOrder = [
  "202607300001_initial_schema.sql",
  "202607300002_rls_and_audit.sql",
  "202607300003_security_hardening.sql",
  "202608020001_organizations_and_source_completeness.sql",
  "202608020002_validate_organization_source_constraints.sql",
  "202608020003_client_360_profile_assets_interactions.sql",
  "202608030001_client_360_secure_write_rpcs.sql",
  "20260808093712_advisor_security_hardening.sql",
  "20260808094628_advisor_private_rpc_boundaries.sql",
  "202608120001_client360_operational_fields.sql",
  "20260825010856_message_library.sql",
  "20260825010905_message_library_rule_review.sql",
];

if (
  migrationFiles.length !== expectedMigrationOrder.length ||
  migrationFiles.some(
    (fileName, index) => fileName !== expectedMigrationOrder[index]
  )
) {
  failures.push(`unexpected migration order: ${migrationFiles.join(", ")}`);
}
const tableNames = [...initial.matchAll(/^create table ([a-z_]+) \(/gm)].map(
  match => match[1]
);

if (new Set(tableNames).size !== tableNames.length) {
  failures.push("duplicate table names");
}

if (tableNames.length !== 27) {
  failures.push(`expected 27 tables, found ${tableNames.length}`);
}

for (const required of [
  "workspace_members",
  "clients",
  "households",
  "policies",
  "policy_coverages",
  "policy_parties",
  "documents",
  "audit_logs",
]) {
  if (!tableNames.includes(required)) {
    failures.push(`missing required table: ${required}`);
  }
}

const memberTableBlock = rls.match(
  /member_tables text\[\] := array\[([\s\S]*?)\n  \];/
);
if (!memberTableBlock) {
  failures.push("RLS member table list not found");
} else {
  const memberTables = [...memberTableBlock[1].matchAll(/'([a-z_]+)'/g)].map(
    match => match[1]
  );

  for (const tableName of memberTables) {
    const tableBlock = initial.match(
      new RegExp(`create table ${tableName} \\(([\\s\\S]*?)\\n\\);`)
    );
    if (!tableBlock) {
      failures.push(`RLS references missing table: ${tableName}`);
    } else if (!/workspace_id uuid not null/.test(tableBlock[1])) {
      failures.push(`workspace_id missing from RLS table: ${tableName}`);
    }
  }
}

for (const unsafePattern of [
  /sk-[A-Za-z0-9_-]{10,}/,
  /AIza[A-Za-z0-9_-]+/,
  /Channel Access Token\s*[:=]/i,
  /Channel Secret\s*[:=]/i,
]) {
  if (
    unsafePattern.test(
      `${initial}\n${rls}\n${hardening}\n${enterprise}\n${client360}\n${demo}`
    )
  ) {
    failures.push(`secret-like value matched ${unsafePattern}`);
  }
}

for (const protectedTable of ["clients", "policies", "documents"]) {
  if (!rls.includes(`'${protectedTable}'`)) {
    failures.push(`RLS member table list missing ${protectedTable}`);
  }
}

if (!/alter table public\.audit_logs enable row level security/.test(rls)) {
  failures.push("RLS missing for audit_logs");
}

for (const requiredPattern of [
  /create or replace function public\.write_row_audit\(\)/,
  /create or replace function public\.set_updated_at\(\)/,
  /create or replace function public\.guard_workspace_id\(\)/,
  /create or replace function public\.prevent_protected_hard_delete\(\)/,
  /create or replace function public\.ai_identify_client\(/,
  /revoke all on all tables in schema public from anon, authenticated/,
  /claim_health_plaintext_forbidden/,
  /integration_secret_reference_only/,
  /audit_logs_append_only/,
  /workspace_members_one_owner_idx/,
  /create or replace function public\.guard_line_owner_event\(\)/,
  /line_events_owner_only/,
  /grant insert, update on public\.line_events to service_role/,
]) {
  if (!requiredPattern.test(hardening)) {
    failures.push(`security hardening missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /alter table public\.clients[\s\S]*alter column client_code drop not null/,
  /add column household_totals_as_of date/,
  /add column address_ciphertext text/,
  /add column address_hash text/,
  /client_addresses_plaintext_address_line_forbidden/,
  /CRM_ADDRESS_PLAINTEXT_MIGRATION_REQUIRED/,
  /addressLine/,
  /create or replace function private\.current_workspace_id\(\)/,
  /revoke all on function private\.current_workspace_id\(\) from public, anon, authenticated/,
  /CRM_WORKSPACE_SELECTION_REQUIRED/,
  /create or replace function public\.upsert_client_360\(/,
  /security invoker/,
  /CRM_PLAINTEXT_PROTECTED_FIELD/,
  /CRM_INVALID_ENVELOPE/,
  /CRM_INVALID_HMAC/,
  /CRM_CONFLICT/,
  /CRM_NOT_FOUND/,
  /personal_total_assets/,
  /revoke all on function public\.upsert_client_360\(jsonb, timestamptz\) from public, anon/,
  /grant execute on function public\.upsert_client_360\(jsonb, timestamptz\) to authenticated/,
]) {
  if (!requiredPattern.test(client360Operational)) {
    failures.push(
      `Client 360 operational migration missing ${requiredPattern}`
    );
  }
}

if (
  /grant execute on function private\.current_workspace_id\(\) to authenticated/.test(
    client360Operational
  )
) {
  failures.push(
    "Client 360 operational migration must not grant authenticated direct access to private.current_workspace_id()"
  );
}

for (const requiredPattern of [
  /pg_temp\.assert_true/,
  /set local role authenticated/,
  /CRM_FORBIDDEN/,
  /authenticated cannot invoke private workspace resolver directly/,
  /workspace resolvers use one aggregate snapshot statement/,
  /encrypted address is persisted without plaintext/,
  /camelCase plaintext address alias is rejected/,
  /snake_case plaintext address alias is rejected/,
  /plain address alias is rejected/,
  /client address plaintext constraint is validated/,
  /authenticated direct workspace resolver call is permission denied/,
  /zero memberships fail closed/,
  /multiple memberships fail closed/,
  /optimistic timestamp conflict is rejected/,
  /cross-workspace address ID is rejected/,
  /cross-workspace asset ID is rejected/,
  /cross-workspace client is hidden/,
  /CLIENT 360 OPERATIONAL MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(client360OperationalTest)) {
    failures.push(`Client 360 operational test missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /alter table public\.clients[\s\S]*add column job_title text/,
  /create table public\.client_financial_assets/,
  /create type public\.client_asset_kind/,
  /create table public\.interaction_visit_details/,
  /create type public\.visit_location_kind/,
  /refresh_client_financial_asset_totals/,
  /client_financial_assets_client_same_workspace/,
  /interaction_visit_details_interaction_same_workspace/,
  /client_financial_assets_select_human_member/,
  /interaction_visit_details_select_human_member/,
]) {
  if (!requiredPattern.test(client360)) {
    failures.push(`client 360 migration missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /create or replace function public\.create_visit_interaction\(/,
  /security invoker/,
  /owner role required for protected visit write/,
  /p_location_ciphertext/,
  /revoke all on function public\.create_visit_interaction/,
]) {
  if (!requiredPattern.test(secureWrite)) {
    failures.push(
      `secure client 360 write migration missing ${requiredPattern}`
    );
  }
}

for (const requiredPattern of [
  /advisor secure RPC write succeeded/,
  /invalid ciphertext envelope accepted/,
  /CLIENT 360 SECURE WRITE RPC MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(secureWriteTest)) {
    failures.push(`secure client 360 write test missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /alter extension citext set schema extensions/,
  /to_regprocedure\('public\.rls_auto_enable\(\)'\)/,
  /revoke all on function public\.rls_auto_enable\(\) from public, anon, authenticated/,
  /anonymous identities cannot create workspaces/,
  /revoke all on function public\.create_owned_workspace\(text\) from public, anon/,
]) {
  if (!requiredPattern.test(advisorHardening)) {
    failures.push(`Advisor hardening migration missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /anon must not execute the RLS event trigger function/,
  /coalesce\(\s*not has_function_privilege/,
  /authenticated must not execute the RLS event trigger function/,
  /citext must not remain in the exposed public schema/,
  /anonymous identity created a workspace/,
  /ADVISOR SECURITY HARDENING MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(advisorHardeningTest)) {
    failures.push(`Advisor hardening test missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /create schema if not exists private/,
  /security invoker/,
  /private\.has_workspace_role/,
  /private\.create_owned_workspace/,
  /revoke all on schema private from public, anon/,
]) {
  if (!requiredPattern.test(advisorPrivateBoundaries)) {
    failures.push(
      `Advisor private boundary migration missing ${requiredPattern}`
    );
  }
}

for (const requiredPattern of [
  /public\.is_workspace_member must be SECURITY INVOKER/,
  /public\.has_workspace_role must be SECURITY INVOKER/,
  /public\.create_owned_workspace must be SECURITY INVOKER/,
  /public\.ai_identify_client must be SECURITY INVOKER/,
  /private security-definer implementations must exist/,
  /ADVISOR PRIVATE RPC BOUNDARIES MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(advisorPrivateBoundariesTest)) {
    failures.push(`Advisor private boundary test missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /asset trigger refreshes personal total assets/,
  /non-visit interaction accepted visit details/,
  /advisor inserted client asset/,
  /protected asset hard delete succeeded/,
  /CLIENT 360 SECURITY MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(client360Test)) {
    failures.push(`client 360 RLS test missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /create table public\.message_scripts/,
  /create table public\.message_script_user_state/,
  /create table public\.message_script_import_runs/,
  /create table public\.message_library_guides/,
  /create table public\.message_script_recommendation_rules/,
  /alter table public\.message_scripts force row level security/,
  /create or replace function public\.apply_message_script_import\(/,
  /create or replace function public\.create_message_script_import_preview\(/,
  /revoke all on function public\.apply_message_script_import/,
  /message_scripts_write_audit/,
]) {
  if (!requiredPattern.test(messageLibrary)) {
    failures.push(`message library migration missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /create or replace function public\.review_message_script_rule\(/,
  /revoke all on function public\.review_message_script_rule/,
]) {
  if (!requiredPattern.test(messageLibraryRuleReview)) {
    failures.push(`message library rule review migration missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /set local role authenticated/,
  /other-workspace/,
  /MESSAGE LIBRARY SECURITY MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(messageLibraryTest)) {
    failures.push(`message library security test missing ${requiredPattern}`);
  }
}

for (const protectedRelation of [
  "client_addresses_client_same_workspace",
  "household_members_client_same_workspace",
  "policies_insurer_same_workspace",
  "policy_coverages_policy_same_workspace",
  "policy_parties_client_same_workspace",
  "documents_client_same_workspace",
  "reminders_schedule_same_workspace",
]) {
  if (!hardening.includes(protectedRelation)) {
    failures.push(`same-workspace constraint missing: ${protectedRelation}`);
  }
}

for (const requiredIndex of [
  "clients_workspace_referrer_idx",
  "client_financial_profiles_workspace_client_idx",
  "households_workspace_head_idx",
  "consent_records_workspace_evidence_idx",
  "policies_workspace_insurer_idx",
  "policy_coverages_workspace_parent_idx",
  "policy_parties_workspace_coverage_idx",
  "schedules_workspace_interaction_idx",
  "service_cases_workspace_policy_idx",
  "claim_details_workspace_case_idx",
  "documents_workspace_case_idx",
  "reminders_workspace_schedule_idx",
]) {
  if (!hardening.includes(requiredIndex)) {
    failures.push(`security hardening missing FK index: ${requiredIndex}`);
  }
}

if (/grant\s+select,\s*insert,\s*update\s+on\s+all\s+tables/i.test(hardening)) {
  failures.push("hardening reintroduces broad authenticated table grants");
}

for (const requiredPattern of [
  /create table public\.organizations/,
  /create table public\.organization_contacts/,
  /create table public\.policy_members/,
  /create table public\.client_contacts/,
  /create table public\.legacy_source_records/,
  /create table public\.source_access_events/,
  /policy_parties_organization_same_workspace/,
  /service_cases_target_required/,
  /alter table public\.legacy_source_records enable row level security/,
  /grant select, insert, update on public\.legacy_source_records to service_role/,
  /client_contacts_value_ciphertext_envelope/,
  /policy_parties_external_name_ciphertext_envelope/,
  /organizations_tax_id_hash_keyed/,
]) {
  if (!requiredPattern.test(enterprise)) {
    failures.push(`enterprise/source completeness missing ${requiredPattern}`);
  }
}

if (/grant\s+all\s+on\s+all\s+tables/i.test(enterprise)) {
  failures.push("enterprise/source migration reintroduces broad table grants");
}

for (const requiredPattern of [
  /set local role authenticated/,
  /ai_service cannot read organizations/,
  /cross-workspace organization FK was accepted/,
  /plaintext contact was accepted/,
  /ORGANIZATION SOURCE COMPLETENESS MATRIX PASSED/,
  /rollback;/i,
]) {
  if (!requiredPattern.test(enterpriseTest)) {
    failures.push(`enterprise/source RLS test missing ${requiredPattern}`);
  }
}

for (const requiredPattern of [
  /validate constraint policy_parties_organization_same_workspace/,
  /validate constraint organization_contacts_client_same_workspace/,
  /validate constraint policy_members_policy_same_workspace/,
  /validate constraint policy_members_coverage_same_workspace/,
  /validate constraint policy_members_client_same_workspace/,
  /validate constraint client_contacts_client_same_workspace/,
]) {
  if (!requiredPattern.test(constraintValidation)) {
    failures.push(
      `enterprise/source constraint validation missing ${requiredPattern}`
    );
  }
}

const demoClients = (demo.match(/generated_demo/g) ?? []).length;
if (demoClients !== 2000) {
  failures.push(
    `expected 2,000 synthetic client markers, found ${demoClients}`
  );
}

if (!demo.includes("-- clients = 2000")) {
  failures.push("demo seed expected-count marker missing");
}

if (failures.length > 0) {
  process.stderr.write(
    `Schema validation failed:\n- ${failures.join("\n- ")}\n`
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Schema validation passed: ${tableNames.length} tables, RLS baseline present, demo seed is synthetic.\n`
  );
}
