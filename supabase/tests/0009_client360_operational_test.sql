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
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'clients'
      and column_name = 'occupation_code'
  ),
  'existing occupation code remains available'
);

select pg_temp.assert_true(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'client_financial_profiles'
      and column_name = 'household_totals_as_of'
  ),
  'household totals date exists'
);

select pg_temp.assert_true(
  to_regprocedure('public.upsert_client_360(jsonb,timestamp with time zone)') is not null,
  'secure client write RPC exists'
);

select pg_temp.assert_true(
  has_function_privilege(
    'authenticated',
    'public.upsert_client_360(jsonb,timestamp with time zone)',
    'EXECUTE'
  ),
  'authenticated can invoke guarded RPC'
);

select pg_temp.assert_true(
  not has_function_privilege(
    'anon',
    'public.upsert_client_360(jsonb,timestamp with time zone)',
    'EXECUTE'
  ),
  'anon cannot invoke write RPC'
);

select pg_temp.assert_true(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'clients'
  ),
  'clients retains RLS policies'
);

select pg_temp.assert_true(
  (
    select is_nullable = 'YES'
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'clients'
      and column_name = 'client_code'
  ),
  'client code may be null while numbering is deferred'
);

select pg_temp.assert_true(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'current_workspace_id'
      and pg_get_function_identity_arguments(p.oid) = ''
      and not p.prosecdef
  ),
  'current workspace resolver is private and SECURITY INVOKER'
);

create or replace function pg_temp.become_authenticated(user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
end;
$$;

insert into auth.users(
  id,
  aud,
  role,
  email,
  encrypted_password,
  created_at,
  updated_at
)
values
  (
    'f1100000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'wave1-owner@example.invalid',
    '',
    now(),
    now()
  ),
  (
    'f1100000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'wave1-advisor@example.invalid',
    '',
    now(),
    now()
  )
on conflict (id) do nothing;

insert into public.workspaces(id, name)
values
  ('f1200000-0000-4000-8000-000000000001', 'Synthetic Wave1 Owner'),
  ('f1200000-0000-4000-8000-000000000002', 'Synthetic Wave1 Advisor')
on conflict (id) do nothing;

insert into public.workspace_members(workspace_id, user_id, role)
values
  (
    'f1200000-0000-4000-8000-000000000001',
    'f1100000-0000-4000-8000-000000000001',
    'owner'
  ),
  (
    'f1200000-0000-4000-8000-000000000002',
    'f1100000-0000-4000-8000-000000000002',
    'advisor'
  )
on conflict (workspace_id, user_id) do nothing;

set local role authenticated;
select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000001');

create temporary table captured_client(id uuid) on commit drop;

insert into captured_client(id)
select public.upsert_client_360(
  jsonb_build_object(
    'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
    'financialProfile', '{}'::jsonb,
    'addresses', '[]'::jsonb,
    'assets', '[]'::jsonb
  ),
  null
);

select pg_temp.assert_true(
  (
    select count(*)
    from public.clients
    where id = (select id from captured_client)
  ) = 1,
  'owner creates one client'
);

select pg_temp.assert_true(
  (
    select workspace_id
    from public.clients
    where id = (select id from captured_client)
  ) = 'f1200000-0000-4000-8000-000000000001',
  'owner client is bound to the current workspace'
);

select public.upsert_client_360(
  jsonb_build_object(
    'clientId', (select id from captured_client),
    'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
    'financialProfile', '{}'::jsonb,
    'addresses', '[]'::jsonb,
    'assets', jsonb_build_array(
      jsonb_build_object(
        'assetKind', 'financial',
        'assetType', 'stock',
        'assetName', 'Synthetic Wave1 Stock',
        'estimatedValue', '100.00',
        'ownershipShare', '100',
        'currency', 'TWD'
      )
    )
  ),
  null
);

select pg_temp.assert_true(
  (
    select count(*)
    from public.client_financial_assets
    where client_id = (select id from captured_client)
      and deleted_at is null
  ) = 1,
  'new asset remains active'
);

select pg_temp.assert_true(
  (
    select financial_assets_total
    from public.client_financial_profiles
    where client_id = (select id from captured_client)
  ) = 100,
  'financial total is derived from submitted asset'
);

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'clientId', (select id from captured_client),
        'client', jsonb_build_object(
          'name', 'SYNTHETIC WAVE1 OWNER',
          'identityNumber', 'PLAINTEXT-BLOCKED'
        ),
        'addresses', '[]'::jsonb,
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_PLAINTEXT_PROTECTED_FIELD%';
  end;
  perform pg_temp.assert_true(rejected, 'plaintext identity is rejected');
end;
$$;

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'clientId', (select id from captured_client),
        'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
        'addresses', '[]'::jsonb,
        'assets', jsonb_build_array(
          jsonb_build_object(
            'assetKind', 'financial',
            'assetType', 'stock',
            'notes', 'PLAINTEXT-BLOCKED'
          )
        )
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_PLAINTEXT_PROTECTED_FIELD%';
  end;
  perform pg_temp.assert_true(rejected, 'plaintext asset notes are rejected');
end;
$$;

select public.upsert_client_360(
  jsonb_build_object(
    'clientId', (select id from captured_client),
    'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
    'financialProfile', '{}'::jsonb,
    'addresses', '[]'::jsonb,
    'assets', '[]'::jsonb
  ),
  null
);

select pg_temp.assert_true(
  (
    select count(*)
    from public.client_financial_assets
    where client_id = (select id from captured_client)
      and deleted_at is null
  ) = 0,
  'omitted active asset is archived'
);

select pg_temp.assert_true(
  (
    select personal_total_assets
    from public.client_financial_profiles
    where client_id = (select id from captured_client)
  ) = 0,
  'personal total is derived after asset archive'
);

select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000002');

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'client', jsonb_build_object('name', 'SYNTHETIC ADVISOR BLOCKED'),
        'addresses', '[]'::jsonb,
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_FORBIDDEN%';
  end;

  perform pg_temp.assert_true(rejected, 'advisor write is blocked');
end;
$$;

select pg_temp.assert_true(
  (
    select count(*)
    from public.clients
    where id = (select id from captured_client)
  ) = 0,
  'cross-workspace client is hidden'
);

select 'CLIENT 360 OPERATIONAL MATRIX PASSED' as result;

rollback;
