-- Insurance CRM security hardening.
-- Structure and synthetic-data testing only. Never place encryption keys,
-- access tokens, LINE secrets, or production customer data in this migration.

begin;

-- ---------------------------------------------------------------------------
-- 1. Keep tenant identifiers immutable and enforce same-workspace relations.
-- ---------------------------------------------------------------------------

create or replace function public.guard_workspace_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'workspace_id is immutable';
  end if;
  return new;
end;
$$;

create unique index workspace_members_one_owner_idx
  on public.workspace_members(workspace_id)
  where role = 'owner';

do $$
declare
  table_name text;
  tenant_tables text[] := array[
    'workspace_members', 'clients', 'client_addresses',
    'client_financial_profiles', 'households', 'household_members',
    'client_relations', 'groups', 'group_members', 'tags', 'client_tags',
    'consent_records', 'insurers', 'policies', 'policy_coverages',
    'policy_parties', 'interactions', 'schedules', 'service_cases',
    'case_status_history', 'claim_details', 'documents', 'reminders',
    'integration_connections', 'line_events'
  ];
begin
  foreach table_name in array tenant_tables loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.guard_workspace_id()',
      table_name || '_workspace_immutable',
      table_name
    );
  end loop;
end;
$$;

alter table public.clients add constraint clients_id_workspace_unique unique (id, workspace_id);
alter table public.households add constraint households_id_workspace_unique unique (id, workspace_id);
alter table public.groups add constraint groups_id_workspace_unique unique (id, workspace_id);
alter table public.tags add constraint tags_id_workspace_unique unique (id, workspace_id);
alter table public.insurers add constraint insurers_id_workspace_unique unique (id, workspace_id);
alter table public.policies add constraint policies_id_workspace_unique unique (id, workspace_id);
alter table public.policy_coverages add constraint policy_coverages_id_workspace_unique unique (id, workspace_id);
alter table public.interactions add constraint interactions_id_workspace_unique unique (id, workspace_id);
alter table public.schedules add constraint schedules_id_workspace_unique unique (id, workspace_id);
alter table public.service_cases add constraint service_cases_id_workspace_unique unique (id, workspace_id);
alter table public.documents add constraint documents_id_workspace_unique unique (id, workspace_id);

alter table public.clients
  add constraint clients_referrer_same_workspace
  foreign key (referrer_client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.client_addresses
  add constraint client_addresses_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.client_financial_profiles
  add constraint client_financial_profiles_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.households
  add constraint households_head_same_workspace
  foreign key (head_client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.household_members
  add constraint household_members_household_same_workspace
  foreign key (household_id, workspace_id)
  references public.households(id, workspace_id) not valid,
  add constraint household_members_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.client_relations
  add constraint client_relations_from_same_workspace
  foreign key (from_client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint client_relations_to_same_workspace
  foreign key (to_client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.group_members
  add constraint group_members_group_same_workspace
  foreign key (group_id, workspace_id)
  references public.groups(id, workspace_id) not valid,
  add constraint group_members_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.client_tags
  add constraint client_tags_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint client_tags_tag_same_workspace
  foreign key (tag_id, workspace_id)
  references public.tags(id, workspace_id) not valid;
alter table public.consent_records
  add constraint consent_records_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint consent_records_evidence_same_workspace
  foreign key (evidence_document_id, workspace_id)
  references public.documents(id, workspace_id) not valid;
alter table public.policies
  add constraint policies_insurer_same_workspace
  foreign key (insurer_id, workspace_id)
  references public.insurers(id, workspace_id) not valid;
alter table public.policy_coverages
  add constraint policy_coverages_policy_same_workspace
  foreign key (policy_id, workspace_id)
  references public.policies(id, workspace_id) not valid,
  add constraint policy_coverages_parent_same_workspace
  foreign key (parent_coverage_id, workspace_id)
  references public.policy_coverages(id, workspace_id) not valid;
alter table public.policy_parties
  add constraint policy_parties_policy_same_workspace
  foreign key (policy_id, workspace_id)
  references public.policies(id, workspace_id) not valid,
  add constraint policy_parties_coverage_same_workspace
  foreign key (coverage_id, workspace_id)
  references public.policy_coverages(id, workspace_id) not valid,
  add constraint policy_parties_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid;
alter table public.interactions
  add constraint interactions_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint interactions_household_same_workspace
  foreign key (household_id, workspace_id)
  references public.households(id, workspace_id) not valid;
alter table public.schedules
  add constraint schedules_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint schedules_household_same_workspace
  foreign key (household_id, workspace_id)
  references public.households(id, workspace_id) not valid,
  add constraint schedules_interaction_same_workspace
  foreign key (completed_interaction_id, workspace_id)
  references public.interactions(id, workspace_id) not valid;
alter table public.service_cases
  add constraint service_cases_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint service_cases_policy_same_workspace
  foreign key (policy_id, workspace_id)
  references public.policies(id, workspace_id) not valid;
alter table public.case_status_history
  add constraint case_status_history_case_same_workspace
  foreign key (case_id, workspace_id)
  references public.service_cases(id, workspace_id) not valid;
alter table public.claim_details
  add constraint claim_details_case_same_workspace
  foreign key (case_id, workspace_id)
  references public.service_cases(id, workspace_id) not valid;
alter table public.documents
  add constraint documents_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint documents_policy_same_workspace
  foreign key (policy_id, workspace_id)
  references public.policies(id, workspace_id) not valid,
  add constraint documents_case_same_workspace
  foreign key (case_id, workspace_id)
  references public.service_cases(id, workspace_id) not valid;
alter table public.reminders
  add constraint reminders_client_same_workspace
  foreign key (client_id, workspace_id)
  references public.clients(id, workspace_id) not valid,
  add constraint reminders_policy_same_workspace
  foreign key (policy_id, workspace_id)
  references public.policies(id, workspace_id) not valid,
  add constraint reminders_case_same_workspace
  foreign key (case_id, workspace_id)
  references public.service_cases(id, workspace_id) not valid,
  add constraint reminders_schedule_same_workspace
  foreign key (schedule_id, workspace_id)
  references public.schedules(id, workspace_id) not valid;

create index client_addresses_workspace_client_idx
  on public.client_addresses(workspace_id, client_id);
create index household_members_workspace_household_idx
  on public.household_members(workspace_id, household_id);
create index household_members_workspace_client_idx
  on public.household_members(workspace_id, client_id);
create index client_relations_workspace_from_idx
  on public.client_relations(workspace_id, from_client_id);
create index client_relations_workspace_to_idx
  on public.client_relations(workspace_id, to_client_id);
create index group_members_workspace_group_idx
  on public.group_members(workspace_id, group_id);
create index group_members_workspace_client_idx
  on public.group_members(workspace_id, client_id);
create index client_tags_workspace_client_idx
  on public.client_tags(workspace_id, client_id);
create index client_tags_workspace_tag_idx
  on public.client_tags(workspace_id, tag_id);
create index policy_coverages_workspace_policy_idx
  on public.policy_coverages(workspace_id, policy_id);
create index policy_parties_workspace_policy_idx
  on public.policy_parties(workspace_id, policy_id);
create index policy_parties_workspace_client_idx
  on public.policy_parties(workspace_id, client_id);
create index case_status_history_workspace_case_idx
  on public.case_status_history(workspace_id, case_id);
create index clients_workspace_referrer_idx
  on public.clients(workspace_id, referrer_client_id);
create index client_financial_profiles_workspace_client_idx
  on public.client_financial_profiles(workspace_id, client_id);
create index households_workspace_head_idx
  on public.households(workspace_id, head_client_id);
create index consent_records_workspace_client_idx
  on public.consent_records(workspace_id, client_id);
create index consent_records_workspace_evidence_idx
  on public.consent_records(workspace_id, evidence_document_id);
create index policies_workspace_insurer_idx
  on public.policies(workspace_id, insurer_id);
create index policy_coverages_workspace_parent_idx
  on public.policy_coverages(workspace_id, parent_coverage_id);
create index policy_parties_workspace_coverage_idx
  on public.policy_parties(workspace_id, coverage_id);
create index interactions_workspace_household_idx
  on public.interactions(workspace_id, household_id);
create index schedules_workspace_client_idx
  on public.schedules(workspace_id, client_id);
create index schedules_workspace_household_idx
  on public.schedules(workspace_id, household_id);
create index schedules_workspace_interaction_idx
  on public.schedules(workspace_id, completed_interaction_id);
create index service_cases_workspace_client_idx
  on public.service_cases(workspace_id, client_id);
create index service_cases_workspace_policy_idx
  on public.service_cases(workspace_id, policy_id);
create index claim_details_workspace_case_idx
  on public.claim_details(workspace_id, case_id);
create index documents_workspace_policy_idx
  on public.documents(workspace_id, policy_id);
create index documents_workspace_case_idx
  on public.documents(workspace_id, case_id);
create index reminders_workspace_client_idx
  on public.reminders(workspace_id, client_id);
create index reminders_workspace_policy_idx
  on public.reminders(workspace_id, policy_id);
create index reminders_workspace_case_idx
  on public.reminders(workspace_id, case_id);
create index reminders_workspace_schedule_idx
  on public.reminders(workspace_id, schedule_id);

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
    execute format(
      'alter table %s validate constraint %I',
      relation,
      constraint_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Automatic timestamps and soft-delete lifecycle.
-- ---------------------------------------------------------------------------

alter table public.households
  add column archived_at timestamptz,
  add column deleted_at timestamptz;
alter table public.documents add column updated_at timestamptz not null default now();
alter table public.integration_connections add column updated_at timestamptz not null default now();
alter table public.workspaces add column line_owner_user_id_hash text;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

do $$
declare
  table_name text;
  timestamp_tables text[] := array[
    'workspaces', 'clients', 'client_financial_profiles', 'households',
    'policies', 'schedules', 'service_cases', 'documents',
    'integration_connections'
  ];
begin
  foreach table_name in array timestamp_tables loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      table_name || '_set_updated_at',
      table_name
    );
  end loop;
end;
$$;

alter table public.clients
  add constraint clients_lifecycle_consistent check (
    (status = 'archived' and archived_at is not null)
    or (status = 'pending_deletion' and deleted_at is not null)
    or (status not in ('archived', 'pending_deletion'))
  );
alter table public.documents
  add constraint documents_lifecycle_consistent check (
    (status = 'deleted' and deleted_at is not null)
    or (status <> 'deleted' and deleted_at is null)
  );

create or replace function public.prevent_protected_hard_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'hard delete disabled for %. Use archived_at/deleted_at status transition.', tg_table_name;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['clients', 'households', 'policies', 'documents'] loop
    execute format(
      'create trigger %I before delete on public.%I for each row execute function public.prevent_protected_hard_delete()',
      table_name || '_prevent_hard_delete',
      table_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Prevent plaintext identity, health, token, and LINE message storage.
-- Legacy columns are preserved for mapping but made write-ineligible.
-- Ciphertext envelopes are application-encrypted and versioned.
-- ---------------------------------------------------------------------------

alter table public.claim_details add column health_data_ciphertext text;

alter table public.clients
  add constraint clients_identity_ciphertext_envelope check (
    identity_ciphertext is null or identity_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint clients_identity_hash_keyed check (
    identity_hash is null or identity_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  );
alter table public.claim_details
  add constraint claim_health_plaintext_forbidden check (
    medical_situation is null
    and disease_name is null
    and surgery_name is null
    and missing_items is null
  ),
  add constraint claim_health_ciphertext_envelope check (
    health_data_ciphertext is null or health_data_ciphertext ~ '^enc:v[0-9]+:'
  );
alter table public.integration_connections
  add constraint integration_secret_reference_only check (
    secret_reference ~ '^(vault|secret-manager|supabase-vault)://[A-Za-z0-9_./:-]+$'
  );
alter table public.line_events
  add constraint line_message_ciphertext_envelope check (
    message_ciphertext is null or message_ciphertext ~ '^enc:v[0-9]+:'
  );
alter table public.workspaces
  add constraint workspaces_line_owner_hash_keyed check (
    line_owner_user_id_hash is null
    or line_owner_user_id_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  );
alter table public.policies
  add constraint policies_number_ciphertext_envelope check (
    policy_number_ciphertext is null or policy_number_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint policies_number_hash_keyed check (
    policy_number_hash is null or policy_number_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  );

create or replace function public.guard_line_owner_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed_owner_hash text;
begin
  select w.line_owner_user_id_hash
    into allowed_owner_hash
    from public.workspaces w
    where w.id = new.workspace_id;

  if allowed_owner_hash is null
    or new.line_user_id_hash is distinct from allowed_owner_hash then
    raise exception 'LINE sender is not the configured owner';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_line_owner_event()
  from public, anon, authenticated;
create trigger line_events_owner_only
before insert or update on public.line_events
for each row execute function public.guard_line_owner_event();

-- ---------------------------------------------------------------------------
-- 4. Real append-only row-change audit. Only hashes and changed field names
-- are retained; raw row contents are never copied to the audit table.
-- ---------------------------------------------------------------------------

alter table public.audit_logs drop constraint audit_logs_workspace_id_fkey;
alter table public.audit_logs
  add constraint audit_logs_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces(id) on delete restrict;

create or replace function public.write_row_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  new_row jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  row_for_identity jsonb := coalesce(new_row, old_row);
  changed_fields text[];
  target_workspace_id uuid;
  target_entity_id uuid;
begin
  target_workspace_id := case
    when tg_table_name = 'workspaces' then (row_for_identity ->> 'id')::uuid
    else (row_for_identity ->> 'workspace_id')::uuid
  end;

  if tg_table_name = 'workspace_members' then
    target_entity_id := (row_for_identity ->> 'user_id')::uuid;
  elsif row_for_identity ? 'id'
    and coalesce(row_for_identity ->> 'id', '') ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  then
    target_entity_id := (row_for_identity ->> 'id')::uuid;
  elsif row_for_identity ? 'client_id' then
    target_entity_id := (row_for_identity ->> 'client_id')::uuid;
  elsif row_for_identity ? 'case_id' then
    target_entity_id := (row_for_identity ->> 'case_id')::uuid;
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(key order by key)
      into changed_fields
      from (
        select key
        from jsonb_object_keys(old_row || new_row) key
        where old_row -> key is distinct from new_row -> key
      ) changed;
  else
    select array_agg(key order by key)
      into changed_fields
      from jsonb_object_keys(row_for_identity) key;
  end if;

  insert into public.audit_logs (
    workspace_id, actor_user_id, actor_type, action, entity_type,
    entity_id, field_names, masked_summary, before_hash, after_hash,
    request_id
  )
  values (
    target_workspace_id,
    (select auth.uid()),
    coalesce((select auth.jwt() ->> 'role'), 'database'),
    lower(tg_op),
    tg_table_name,
    target_entity_id,
    changed_fields,
    format('%s %s; values redacted', tg_op, tg_table_name),
    case when old_row is null then null
      else encode(extensions.digest(convert_to(old_row::text, 'UTF8'), 'sha256'), 'hex') end,
    case when new_row is null then null
      else encode(extensions.digest(convert_to(new_row::text, 'UTF8'), 'sha256'), 'hex') end,
    nullif(
      nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-request-id',
      ''
    )
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.write_row_audit() from public, anon, authenticated;

do $$
declare
  table_name text;
  audited_tables text[] := array[
    'workspaces', 'workspace_members', 'clients', 'client_addresses',
    'client_financial_profiles', 'households', 'household_members',
    'client_relations', 'groups', 'group_members', 'tags', 'client_tags',
    'consent_records', 'insurers', 'policies', 'policy_coverages',
    'policy_parties', 'interactions', 'schedules', 'service_cases',
    'case_status_history', 'claim_details', 'documents', 'reminders',
    'integration_connections', 'line_events'
  ];
begin
  foreach table_name in array audited_tables loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_row_audit()',
      table_name || '_write_audit',
      table_name
    );
  end loop;
end;
$$;

create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit logs are append-only';
end;
$$;

create trigger audit_logs_append_only
before update or delete on public.audit_logs
for each row execute function public.prevent_audit_mutation();

-- ---------------------------------------------------------------------------
-- 5. Minimum privileges and RLS. Humans may read their tenant; only owner may
-- mutate business data. ai_service is excluded from all base-table reads.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant usage on schema public to authenticated;
grant select on public.workspaces, public.workspace_members to authenticated;
grant update on public.workspaces to authenticated;
grant insert, update, delete on public.workspace_members to authenticated;

drop policy if exists workspaces_select_member on public.workspaces;
create policy workspaces_select_human_member
  on public.workspaces for select to authenticated
  using ((select public.has_workspace_role(
    id, array['owner', 'admin', 'advisor', 'read_only']::public.app_role[]
  )));

drop policy if exists workspace_members_select_member on public.workspace_members;
create policy workspace_members_select_human_member
  on public.workspace_members for select to authenticated
  using ((select public.has_workspace_role(
    workspace_id,
    array['owner', 'admin', 'advisor', 'read_only']::public.app_role[]
  )));

do $$
declare
  table_name text;
  member_tables text[] := array[
    'clients', 'client_addresses', 'client_financial_profiles', 'households',
    'household_members', 'client_relations', 'groups', 'group_members', 'tags',
    'client_tags', 'consent_records', 'insurers', 'policies',
    'policy_coverages', 'policy_parties', 'interactions', 'schedules',
    'service_cases', 'case_status_history', 'claim_details', 'documents',
    'reminders', 'integration_connections'
  ];
begin
  foreach table_name in array member_tables loop
    execute format('drop policy if exists %I on public.%I', table_name || '_select_member', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_insert_writer', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_update_writer', table_name);

    execute format(
      'create policy %I on public.%I for select to authenticated using ((select public.has_workspace_role(workspace_id, array[''owner'', ''admin'', ''advisor'', ''read_only'']::public.app_role[])))',
      table_name || '_select_human_member',
      table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.has_workspace_role(workspace_id, array[''owner'']::public.app_role[])))',
      table_name || '_insert_owner',
      table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.has_workspace_role(workspace_id, array[''owner'']::public.app_role[]))) with check ((select public.has_workspace_role(workspace_id, array[''owner'']::public.app_role[])))',
      table_name || '_update_owner',
      table_name
    );

    execute format('grant select, insert, update on public.%I to authenticated', table_name);
  end loop;
end;
$$;

drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_owner
  on public.audit_logs for select to authenticated
  using ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )));
grant select on public.audit_logs to authenticated;

drop policy if exists line_events_select_admin on public.line_events;
create policy line_events_select_owner
  on public.line_events for select to authenticated
  using ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )));
grant select on public.line_events to authenticated;
grant insert, update on public.line_events to service_role;

-- Never allow a future table to inherit broad API privileges.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Narrow AI RPCs. ai_service cannot SELECT any base table.
-- A client must be identified by UUID plus birth date or phone last four.
-- ---------------------------------------------------------------------------

create or replace function public.ai_identify_client(
  target_workspace_id uuid,
  target_client_id uuid,
  asserted_birth_date date default null,
  asserted_phone_last4 text default null
)
returns table (
  client_id uuid,
  display_name text,
  client_status public.client_status,
  phone_last4 text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.has_workspace_role(
    target_workspace_id, array['owner', 'ai_service']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  if asserted_birth_date is null
    and nullif(asserted_phone_last4, '') is null then
    raise exception 'client id plus birth date or phone last four is required';
  end if;

  if asserted_phone_last4 is not null
    and asserted_phone_last4 !~ '^[0-9]{4}$' then
    raise exception 'invalid verifier';
  end if;

  return query
  select
    c.id,
    left(c.full_name, 1)
      || repeat('*', greatest(char_length(c.full_name) - 1, 1)),
    c.status,
    right(regexp_replace(coalesce(c.mobile_phone, ''), '[^0-9]', '', 'g'), 4)
  from public.clients c
  where c.workspace_id = target_workspace_id
    and c.id = target_client_id
    and c.deleted_at is null
    and (
      (asserted_birth_date is not null and c.birth_date = asserted_birth_date)
      or (
        asserted_phone_last4 is not null
        and right(regexp_replace(coalesce(c.mobile_phone, ''), '[^0-9]', '', 'g'), 4)
          = asserted_phone_last4
      )
    );

  insert into public.audit_logs (
    workspace_id, actor_user_id, actor_type, action, entity_type,
    entity_id, field_names, masked_summary
  ) values (
    target_workspace_id, (select auth.uid()), 'ai_service',
    'select', 'clients', target_client_id,
    array['id', 'verifier'], 'AI client identification; values redacted'
  );
end;
$$;

revoke all on function public.ai_identify_client(uuid, uuid, date, text)
  from public, anon;
grant execute on function public.ai_identify_client(uuid, uuid, date, text)
  to authenticated;

commit;
