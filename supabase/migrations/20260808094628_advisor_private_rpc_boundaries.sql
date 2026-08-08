begin;

-- Keep privileged implementations out of the PostgREST-exposed public schema.
-- Public RPC names remain stable, but are SECURITY INVOKER wrappers.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_workspace_member(target_workspace_id uuid)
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

create or replace function private.has_workspace_role(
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

create or replace function private.create_owned_workspace(workspace_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  current_user_id uuid := (select auth.uid());
  jwt_claims jsonb := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
begin
  if current_user_id is null then
    raise exception 'authentication required';
  end if;

  if coalesce((jwt_claims ->> 'is_anonymous')::boolean, false) then
    raise exception 'anonymous identities cannot create workspaces';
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

create or replace function private.ai_identify_client(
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
  if not (select private.has_workspace_role(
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

revoke all on function private.is_workspace_member(uuid) from public, anon;
revoke all on function private.has_workspace_role(uuid, public.app_role[]) from public, anon;
revoke all on function private.create_owned_workspace(text) from public, anon;
revoke all on function private.ai_identify_client(uuid, uuid, date, text) from public, anon;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.has_workspace_role(uuid, public.app_role[]) to authenticated;
grant execute on function private.create_owned_workspace(text) to authenticated;
grant execute on function private.ai_identify_client(uuid, uuid, date, text) to authenticated;

create or replace function public.is_workspace_member(target_workspace_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_workspace_member($1);
$$;

create or replace function public.has_workspace_role(
  target_workspace_id uuid,
  allowed_roles public.app_role[]
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.has_workspace_role($1, $2);
$$;

create or replace function public.create_owned_workspace(workspace_name text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.create_owned_workspace($1);
$$;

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
language sql
security invoker
set search_path = ''
as $$
  select * from private.ai_identify_client($1, $2, $3, $4);
$$;

revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.has_workspace_role(uuid, public.app_role[]) from public, anon;
revoke all on function public.create_owned_workspace(text) from public, anon;
revoke all on function public.ai_identify_client(uuid, uuid, date, text) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, public.app_role[]) to authenticated;
grant execute on function public.create_owned_workspace(text) to authenticated;
grant execute on function public.ai_identify_client(uuid, uuid, date, text) to authenticated;

commit;
