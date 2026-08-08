begin;

create or replace function pg_temp.assert_true(condition boolean, message text)
returns void
language plpgsql
as $$
begin
  if not coalesce(condition, false) then
    raise exception 'ASSERTION FAILED: %', message;
  end if;
end;
$$;

select pg_temp.assert_true(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'is_workspace_member'
      and pg_get_function_identity_arguments(p.oid) = 'target_workspace_id uuid'
  ),
  'public.is_workspace_member must be SECURITY INVOKER'
);

select pg_temp.assert_true(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'has_workspace_role'
      and pg_get_function_identity_arguments(p.oid) = 'target_workspace_id uuid, allowed_roles app_role[]'
  ),
  'public.has_workspace_role must be SECURITY INVOKER'
);

select pg_temp.assert_true(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'create_owned_workspace'
      and pg_get_function_identity_arguments(p.oid) = 'workspace_name text'
  ),
  'public.create_owned_workspace must be SECURITY INVOKER'
);

select pg_temp.assert_true(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'ai_identify_client'
      and pg_get_function_identity_arguments(p.oid) = 'target_workspace_id uuid, target_client_id uuid, asserted_birth_date date, asserted_phone_last4 text'
  ),
  'public.ai_identify_client must be SECURITY INVOKER'
);

select pg_temp.assert_true(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname in ('is_workspace_member', 'has_workspace_role', 'create_owned_workspace', 'ai_identify_client')
      and p.prosecdef
  ),
  'private security-definer implementations must exist'
);

select pg_temp.assert_true(
  has_schema_privilege('anon', 'private', 'USAGE') = false,
  'anon must not use the private schema'
);

select 'ADVISOR PRIVATE RPC BOUNDARIES MATRIX PASSED' as result;

rollback;
