-- Formal organization, corporate-policy, source-lineage, and complete legacy-field model.
-- This migration is additive. It never imports the legacy SQLite rows.

begin;

-- ---------------------------------------------------------------------------
-- 1. Domain types for enterprise accounts and staged source review.
-- ---------------------------------------------------------------------------

create type public.organization_status as enum (
  'prospect', 'active', 'paused', 'archived', 'pending_deletion'
);

create type public.organization_contact_role as enum (
  'owner', 'decision_maker', 'finance', 'hr', 'policy_contact', 'other'
);

create type public.source_record_status as enum (
  'staged', 'needs_review', 'approved', 'imported', 'rejected'
);

-- ---------------------------------------------------------------------------
-- 2. Preserve every legacy field without putting plaintext sensitive values
--    into the canonical tables.
-- ---------------------------------------------------------------------------

alter table public.clients
  add column source_age smallint,
  add column occupation_code text,
  add column occupation_name text,
  add column referrer_name_ciphertext text,
  add column referrer_name_hash text,
  add column source_created_at timestamptz,
  add column source_updated_at timestamptz,
  add constraint clients_source_age_valid check (
    source_age is null or source_age between 0 and 150
  ),
  add constraint clients_referrer_name_ciphertext_envelope check (
    referrer_name_ciphertext is null or referrer_name_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint clients_referrer_name_hash_keyed check (
    referrer_name_hash is null or referrer_name_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  );

alter table public.client_financial_profiles
  add column source_payload_ciphertext text,
  add column source_payload_hash text,
  add constraint client_financial_profiles_source_payload_envelope check (
    source_payload_ciphertext is null or source_payload_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint client_financial_profiles_source_payload_hash check (
    source_payload_hash is null or source_payload_hash ~ '^[A-Fa-f0-9]{64}$'
  );

alter table public.consent_records
  add column source_payload_ciphertext text,
  add column source_payload_hash text,
  add constraint consent_records_source_payload_envelope check (
    source_payload_ciphertext is null or source_payload_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint consent_records_source_payload_hash check (
    source_payload_hash is null or source_payload_hash ~ '^[A-Fa-f0-9]{64}$'
  );

alter table public.policies
  add column source_created_at timestamptz,
  add column source_updated_at timestamptz;

alter table public.policy_parties
  add column source_created_at timestamptz;

alter table public.client_relations
  add column same_household boolean not null default true,
  add column related_name_ciphertext text,
  add column related_identity_hash text,
  add column source_created_at timestamptz,
  add constraint client_relations_related_name_ciphertext_envelope check (
    related_name_ciphertext is null or related_name_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint client_relations_related_identity_hash_keyed check (
    related_identity_hash is null or related_identity_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  );

create table public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  contact_type text not null,
  contact_value_ciphertext text not null,
  contact_value_hash text,
  is_primary boolean not null default false,
  contact_consent boolean,
  notes text,
  source_created_at timestamptz,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_contacts_value_ciphertext_envelope check (
    contact_value_ciphertext ~ '^enc:v[0-9]+:'
  ),
  constraint client_contacts_value_hash_keyed check (
    contact_value_hash is null or contact_value_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  )
);

-- A source row can retain its complete field list and encrypted raw payload in
-- staging. The payload is never plaintext and never copied to audit_logs.
create table public.legacy_source_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  source_system text not null,
  source_table text not null,
  source_record_key_hash text not null,
  target_entity text,
  mapping_version text not null,
  status public.source_record_status not null default 'staged',
  field_names text[] not null default '{}'::text[],
  unmapped_field_names text[] not null default '{}'::text[],
  payload_ciphertext text,
  payload_sha256 text,
  imported_entity_type text,
  imported_entity_id uuid,
  review_notes text,
  created_by uuid references auth.users(id),
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (workspace_id, source_system, source_table, source_record_key_hash),
  constraint legacy_source_records_key_hash_keyed check (
    source_record_key_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  ),
  constraint legacy_source_records_payload_envelope check (
    payload_ciphertext is null or payload_ciphertext ~ '^enc:v[0-9]+:'
  ),
  constraint legacy_source_records_payload_sha256 check (
    payload_sha256 is null or payload_sha256 ~ '^[A-Fa-f0-9]{64}$'
  )
);

create table public.source_access_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  source_system text not null,
  source_event_key_hash text not null,
  reader_hash text not null,
  source_table text not null,
  source_record_key_hash text,
  purpose text,
  result text,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, source_system, source_event_key_hash),
  constraint source_access_events_event_key_hash_keyed check (
    source_event_key_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  ),
  constraint source_access_events_reader_hash_keyed check (
    reader_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  ),
  constraint source_access_events_record_key_hash_keyed check (
    source_record_key_hash is null
    or source_record_key_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  )
);

-- ---------------------------------------------------------------------------
-- 3. Enterprise account and corporate-policy model.
-- ---------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  organization_code text not null,
  status public.organization_status not null default 'prospect',
  legal_name text not null,
  display_name text,
  tax_id_ciphertext text,
  tax_id_hash text,
  industry text,
  notes text,
  source_system text,
  source_key text,
  source_candidate_key text,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  deleted_at timestamptz,
  unique (workspace_id, organization_code),
  unique (workspace_id, source_system, source_key),
  constraint organizations_lifecycle_consistent check (
    (status = 'archived' and archived_at is not null)
    or (status = 'pending_deletion' and deleted_at is not null)
    or (status not in ('archived', 'pending_deletion'))
  ),
  constraint organizations_tax_id_ciphertext_envelope check (
    tax_id_ciphertext is null or tax_id_ciphertext ~ '^enc:v[0-9]+:'
  ),
  constraint organizations_tax_id_hash_keyed check (
    tax_id_hash is null or tax_id_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  )
);

create table public.organization_contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid references public.clients(id),
  external_name_ciphertext text,
  role public.organization_contact_role not null default 'other',
  title text,
  department text,
  is_primary boolean not null default false,
  valid_from date,
  valid_to date,
  notes text,
  created_at timestamptz not null default now(),
  constraint organization_contacts_one_contact_target check (
    num_nonnulls(client_id, external_name_ciphertext) = 1
  ),
  constraint organization_contacts_external_name_envelope check (
    external_name_ciphertext is null or external_name_ciphertext ~ '^enc:v[0-9]+:'
  )
);

create table public.policy_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  policy_id uuid not null references public.policies(id) on delete cascade,
  coverage_id uuid references public.policy_coverages(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  member_reference_ciphertext text,
  enrollment_status text not null default 'active',
  effective_from date,
  effective_to date,
  notes text,
  source_created_at timestamptz,
  created_at timestamptz not null default now(),
  constraint policy_members_reference_envelope check (
    member_reference_ciphertext is null
    or member_reference_ciphertext ~ '^enc:v[0-9]+:'
  )
);

-- A resolved client may retain an encrypted legacy name snapshot. An
-- organization cannot be simultaneously selected as the resolved target.
alter table public.policy_parties
  add column organization_id uuid references public.organizations(id),
  drop constraint if exists policy_parties_check,
  add constraint policy_parties_target_present check (
    (client_id is not null or organization_id is not null or external_name_ciphertext is not null)
    and not (client_id is not null and organization_id is not null)
  ),
  add constraint policy_parties_external_name_ciphertext_envelope check (
    external_name_ciphertext is null or external_name_ciphertext ~ '^enc:v[0-9]+:'
  );

-- Corporate service, interaction, schedule, document, and reminder records can
-- point to the organization directly; client_id remains available for a
-- specific contact.
alter table public.interactions add column organization_id uuid references public.organizations(id);
alter table public.schedules add column organization_id uuid references public.organizations(id);
alter table public.service_cases
  add column organization_id uuid references public.organizations(id),
  alter column client_id drop not null,
  add constraint service_cases_target_required check (
    client_id is not null or organization_id is not null
  );
alter table public.documents add column organization_id uuid references public.organizations(id);
alter table public.reminders add column organization_id uuid references public.organizations(id);

-- ---------------------------------------------------------------------------
-- 4. Same-workspace integrity and indexes.
-- ---------------------------------------------------------------------------

alter table public.organizations
  add constraint organizations_id_workspace_unique unique (id, workspace_id);
alter table public.client_contacts
  add constraint client_contacts_id_workspace_unique unique (id, workspace_id);
alter table public.organization_contacts
  add constraint organization_contacts_id_workspace_unique unique (id, workspace_id);
alter table public.policy_members
  add constraint policy_members_id_workspace_unique unique (id, workspace_id);
alter table public.legacy_source_records
  add constraint legacy_source_records_id_workspace_unique unique (id, workspace_id);
alter table public.source_access_events
  add constraint source_access_events_id_workspace_unique unique (id, workspace_id);

alter table public.policy_parties
  add constraint policy_parties_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid;
alter table public.interactions
  add constraint interactions_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid;
alter table public.schedules
  add constraint schedules_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid;
alter table public.service_cases
  add constraint service_cases_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid;
alter table public.documents
  add constraint documents_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid;
alter table public.reminders
  add constraint reminders_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid;

alter table public.organization_contacts
  add constraint organization_contacts_organization_same_workspace
  foreign key (organization_id, workspace_id)
  references public.organizations(id, workspace_id) not valid,
  add constraint organization_contacts_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.policy_members
  add constraint policy_members_policy_same_workspace
  foreign key (policy_id, workspace_id)
  references public.policies(id, workspace_id) not valid,
  add constraint policy_members_coverage_same_workspace
  foreign key (coverage_id, workspace_id)
  references public.policy_coverages(id, workspace_id) not valid,
  add constraint policy_members_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.client_contacts
  add constraint client_contacts_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;

create unique index organizations_source_candidate_unique
  on public.organizations(workspace_id, source_system, source_candidate_key)
  where source_system is not null and source_candidate_key is not null;
create unique index organizations_tax_id_hash_unique
  on public.organizations(workspace_id, tax_id_hash)
  where tax_id_hash is not null and deleted_at is null;
create index organizations_workspace_name_idx
  on public.organizations(workspace_id, legal_name);
create index client_contacts_workspace_client_idx
  on public.client_contacts(workspace_id, client_id);
create index client_contacts_workspace_type_idx
  on public.client_contacts(workspace_id, contact_type);
create index organization_contacts_workspace_org_idx
  on public.organization_contacts(workspace_id, organization_id);
create index organization_contacts_workspace_client_idx
  on public.organization_contacts(workspace_id, client_id);
create unique index policy_members_dedupe_idx
  on public.policy_members(
    workspace_id,
    policy_id,
    client_id,
    coalesce(coverage_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index policy_members_workspace_policy_idx
  on public.policy_members(workspace_id, policy_id);
create index policy_members_workspace_client_idx
  on public.policy_members(workspace_id, client_id);
create index legacy_source_records_workspace_status_idx
  on public.legacy_source_records(workspace_id, status, source_table);
create index source_access_events_workspace_occurred_idx
  on public.source_access_events(workspace_id, occurred_at desc);
create index policy_parties_workspace_organization_idx
  on public.policy_parties(workspace_id, organization_id);
create index interactions_workspace_organization_idx
  on public.interactions(workspace_id, organization_id, occurred_at desc);
create index schedules_workspace_organization_idx
  on public.schedules(workspace_id, organization_id, start_at);
create index service_cases_workspace_organization_idx
  on public.service_cases(workspace_id, organization_id, created_at desc);
create index documents_workspace_organization_idx
  on public.documents(workspace_id, organization_id);
create index reminders_workspace_organization_idx
  on public.reminders(workspace_id, organization_id, due_at);

do $$
declare
  relation regclass;
  constraint_name text;
begin
  for relation, constraint_name in
    select conrelid, conname
    from pg_catalog.pg_constraint
    where connamespace = 'public'::regnamespace
      and conname like '%\_same\_workspace' escape '\'
      and not convalidated
  loop
    execute format('alter table %s validate constraint %I', relation, constraint_name);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Tenant immutability, timestamps, append-only hard-delete boundary, and
--    redacted row audit for the new relations.
-- ---------------------------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'organizations', 'organization_contacts', 'policy_members',
    'client_contacts', 'legacy_source_records', 'source_access_events'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.guard_workspace_id()',
      table_name || '_workspace_immutable', table_name
    );
  end loop;
end;
$$;

create trigger organizations_set_updated_at
before update on public.organizations
for each row execute function public.set_updated_at();
create trigger client_contacts_set_updated_at
before update on public.client_contacts
for each row execute function public.set_updated_at();

create trigger organizations_prevent_hard_delete
before delete on public.organizations
for each row execute function public.prevent_protected_hard_delete();

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'organizations', 'organization_contacts', 'policy_members',
    'client_contacts', 'legacy_source_records', 'source_access_events'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_row_audit()',
      table_name || '_write_audit', table_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. RLS and least-privilege grants. Staging and access evidence are
--    owner-only; operational enterprise relations follow the human-member
--    read / owner-write baseline.
-- ---------------------------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'organizations', 'organization_contacts', 'policy_members', 'client_contacts'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select public.has_workspace_role(workspace_id, array[''owner'', ''admin'', ''advisor'', ''read_only'']::public.app_role[])))',
      table_name || '_select_human_member', table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.has_workspace_role(workspace_id, array[''owner'']::public.app_role[])))',
      table_name || '_insert_owner', table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.has_workspace_role(workspace_id, array[''owner'']::public.app_role[]))) with check ((select public.has_workspace_role(workspace_id, array[''owner'']::public.app_role[])))',
      table_name || '_update_owner', table_name
    );
    execute format('grant select, insert, update on public.%I to authenticated', table_name);
  end loop;
end;
$$;

alter table public.legacy_source_records enable row level security;
alter table public.legacy_source_records force row level security;
create policy legacy_source_records_select_owner
  on public.legacy_source_records for select to authenticated
  using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));
create policy legacy_source_records_insert_owner
  on public.legacy_source_records for insert to authenticated
  with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));
create policy legacy_source_records_update_owner
  on public.legacy_source_records for update to authenticated
  using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])))
  with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));
grant select, insert, update on public.legacy_source_records to authenticated;
grant select, insert, update on public.legacy_source_records to service_role;

alter table public.source_access_events enable row level security;
alter table public.source_access_events force row level security;
create policy source_access_events_select_owner
  on public.source_access_events for select to authenticated
  using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));
create policy source_access_events_insert_owner
  on public.source_access_events for insert to authenticated
  with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));
grant select, insert on public.source_access_events to authenticated;
grant select, insert on public.source_access_events to service_role;

-- Existing altered tables already have hardened RLS policies. The new columns
-- are covered by their workspace policies and same-workspace constraints.

commit;
