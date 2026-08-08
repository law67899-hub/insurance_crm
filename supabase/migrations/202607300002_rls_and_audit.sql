-- Workspace isolation, least-privilege access and audit protection.

create index workspace_members_user_workspace_idx
  on public.workspace_members(user_id, workspace_id);

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(
  target_workspace_id uuid,
  allowed_roles public.app_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = target_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, public.app_role[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, public.app_role[]) to authenticated;

alter table public.workspaces enable row level security;
alter table public.workspaces force row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_members force row level security;

create policy workspaces_select_member
  on public.workspaces
  for select
  to authenticated
  using ((select public.is_workspace_member(id)));

create policy workspaces_update_owner
  on public.workspaces
  for update
  to authenticated
  using (
    (select public.has_workspace_role(
      id,
      array['owner']::public.app_role[]
    ))
  )
  with check (
    (select public.has_workspace_role(
      id,
      array['owner']::public.app_role[]
    ))
  );

create policy workspace_members_select_member
  on public.workspace_members
  for select
  to authenticated
  using ((select public.is_workspace_member(workspace_id)));

create policy workspace_members_insert_owner
  on public.workspace_members
  for insert
  to authenticated
  with check (
    (select public.has_workspace_role(
      workspace_id,
      array['owner']::public.app_role[]
    ))
  );

create policy workspace_members_update_owner
  on public.workspace_members
  for update
  to authenticated
  using (
    (select public.has_workspace_role(
      workspace_id,
      array['owner']::public.app_role[]
    ))
  )
  with check (
    (select public.has_workspace_role(
      workspace_id,
      array['owner']::public.app_role[]
    ))
  );

create policy workspace_members_delete_owner
  on public.workspace_members
  for delete
  to authenticated
  using (
    user_id <> (select auth.uid())
    and (select public.has_workspace_role(
      workspace_id,
      array['owner']::public.app_role[]
    ))
  );

-- A security-definer bootstrap avoids the circular problem where a user
-- cannot insert the first workspace membership before becoming a member.
create or replace function public.create_owned_workspace(workspace_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'authentication required';
  end if;

  if nullif(btrim(workspace_name), '') is null then
    raise exception 'workspace name is required';
  end if;

  insert into public.workspaces(name)
  values (btrim(workspace_name))
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, current_user_id, 'owner');

  return new_workspace_id;
end;
$$;

revoke all on function public.create_owned_workspace(text) from public;
grant execute on function public.create_owned_workspace(text) to authenticated;

do $$
declare
  table_name text;
  member_tables text[] := array[
    'clients',
    'client_addresses',
    'client_financial_profiles',
    'households',
    'household_members',
    'client_relations',
    'groups',
    'group_members',
    'tags',
    'client_tags',
    'consent_records',
    'insurers',
    'policies',
    'policy_coverages',
    'policy_parties',
    'interactions',
    'schedules',
    'service_cases',
    'case_status_history',
    'claim_details',
    'documents',
    'reminders',
    'integration_connections'
  ];
begin
  foreach table_name in array member_tables loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);

    execute format(
      'create policy %I on public.%I for select to authenticated using ((select public.is_workspace_member(workspace_id)))',
      table_name || '_select_member',
      table_name
    );

    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.has_workspace_role(workspace_id, array[''owner'', ''admin'', ''advisor'']::public.app_role[])))',
      table_name || '_insert_writer',
      table_name
    );

    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.has_workspace_role(workspace_id, array[''owner'', ''admin'', ''advisor'']::public.app_role[]))) with check ((select public.has_workspace_role(workspace_id, array[''owner'', ''admin'', ''advisor'']::public.app_role[])))',
      table_name || '_update_writer',
      table_name
    );
  end loop;
end;
$$;

alter table public.line_events enable row level security;
alter table public.line_events force row level security;
alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;

create policy line_events_select_admin
  on public.line_events
  for select
  to authenticated
  using (
    (select public.has_workspace_role(
      workspace_id,
      array['owner', 'admin']::public.app_role[]
    ))
  );

create policy audit_logs_select_admin
  on public.audit_logs
  for select
  to authenticated
  using (
    (select public.has_workspace_role(
      workspace_id,
      array['owner', 'admin']::public.app_role[]
    ))
  );

-- No authenticated INSERT/UPDATE/DELETE policy is intentionally defined for
-- line_events or audit_logs. Trusted backend functions write through the
-- service role, while application users can never alter evidence.

revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke insert, update, delete on public.line_events from authenticated;

alter default privileges in schema public
  revoke all on tables from anon;

alter default privileges in schema public
  grant select, insert, update on tables to authenticated;

