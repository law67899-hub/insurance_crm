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
  coalesce(
    not has_function_privilege(
      'anon',
      to_regprocedure('public.rls_auto_enable()'),
      'EXECUTE'
    ),
    true
  ),
  'anon must not execute the RLS event trigger function'
);

select pg_temp.assert_true(
  coalesce(
    not has_function_privilege(
      'authenticated',
      to_regprocedure('public.rls_auto_enable()'),
      'EXECUTE'
    ),
    true
  ),
  'authenticated must not execute the RLS event trigger function'
);

select pg_temp.assert_true(
  not has_function_privilege('anon', 'public.ai_identify_client(uuid,uuid,date,text)', 'EXECUTE'),
  'anon must not execute the AI client identification RPC'
);

select pg_temp.assert_true(
  (
    select n.nspname = 'extensions'
    from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'citext'
  ),
  'citext must not remain in the exposed public schema'
);

set local role authenticated;
select set_config(
  'request.jwt.claims',
  json_build_object(
    'sub', '00000000-0000-4000-8000-000000000099',
    'role', 'authenticated',
    'is_anonymous', true
  )::text,
  true
);

do $$
begin
  begin
    perform public.create_owned_workspace('anonymous-must-not-create-workspace');
    raise exception 'ASSERTION FAILED: anonymous identity created a workspace';
  exception
    when others then
      if sqlerrm = 'ASSERTION FAILED: anonymous identity created a workspace' then
        raise;
      end if;
      if sqlerrm <> 'anonymous identities cannot create workspaces' then
        raise exception 'ASSERTION FAILED: unexpected anonymous rejection: %', sqlerrm;
      end if;
  end;
end;
$$;

reset role;

select 'ADVISOR SECURITY HARDENING MATRIX PASSED' as result;

rollback;
