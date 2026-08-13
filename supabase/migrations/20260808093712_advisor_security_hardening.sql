begin;

-- Keep extension objects outside the API-exposed public schema.
create schema if not exists extensions;
alter extension citext set schema extensions;

-- This function is invoked only by its DDL event trigger. API roles never need
-- direct EXECUTE and the default PUBLIC grant is excessive for a definer.
-- Historical/staging catalogs may contain it, while fresh installs do not;
-- guard the revoke so this migration remains reproducible in both states.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;

-- Workspace bootstrap is intentionally SECURITY DEFINER to solve the first-
-- membership RLS cycle. It remains available only to authenticated users and
-- explicitly rejects Supabase anonymous identities.
create or replace function public.create_owned_workspace(workspace_name text)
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

revoke all on function public.create_owned_workspace(text) from public, anon;
grant execute on function public.create_owned_workspace(text) to authenticated;

-- AI identification is intentionally callable through the authenticated API
-- role because authorization is determined by the workspace_members app role.
-- Reassert the narrow boundary so future default grants cannot expose it.
revoke all on function public.ai_identify_client(uuid, uuid, date, text)
  from public, anon;
grant execute on function public.ai_identify_client(uuid, uuid, date, text)
  to authenticated;

commit;
