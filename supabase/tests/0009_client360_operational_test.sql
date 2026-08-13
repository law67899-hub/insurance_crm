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
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'client_addresses'
      and column_name = 'address_ciphertext'
  ),
  'client address ciphertext column exists'
);

select pg_temp.assert_true(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'client_addresses'
      and column_name = 'address_hash'
  ),
  'client address HMAC column exists'
);

select pg_temp.assert_true(
  exists (
    select 1
    from pg_constraint
    where conrelid = 'public.client_addresses'::regclass
      and conname = 'client_addresses_plaintext_address_line_forbidden'
  ),
  'client address plaintext line is forbidden'
);

select pg_temp.assert_true(
  (
    select convalidated
    from pg_constraint
    where conrelid = 'public.client_addresses'::regclass
      and conname = 'client_addresses_plaintext_address_line_forbidden'
  ),
  'client address plaintext constraint is validated'
);

select pg_temp.assert_true(
  not has_function_privilege(
    'authenticated',
    'private.current_workspace_id()',
    'EXECUTE'
  ),
  'authenticated cannot invoke private workspace resolver directly'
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

select pg_temp.assert_true(
  (
    with resolver_definitions as (
      select regexp_replace(
        lower(pg_get_functiondef(p.oid)),
        '\s+',
        ' ',
        'g'
      ) as body
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where (n.nspname = 'private' and p.proname = 'current_workspace_id')
         or (n.nspname = 'public' and p.proname = 'upsert_client_360')
    )
    select count(*) = 2
      and bool_and(
        regexp_count(body, 'from public\.workspace_members wm') = 1
        and regexp_count(body, 'array_agg\s*\(') = 1
        and regexp_count(body, 'cardinality\s*\(') = 1
        and body not like '%select count(*)%'
        and body not like '%select wm.workspace_id%'
      )
    from resolver_definitions
  ),
  'workspace resolvers use one aggregate snapshot statement'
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
  ),
  (
    'f1100000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'wave1-no-membership@example.invalid',
    '',
    now(),
    now()
  ),
  (
    'f1100000-0000-4000-8000-000000000004',
    'authenticated',
    'authenticated',
    'wave1-multi-membership@example.invalid',
    '',
    now(),
    now()
  ),
  (
    'f1100000-0000-4000-8000-000000000005',
    'authenticated',
    'authenticated',
    'wave1-foreign-owner@example.invalid',
    '',
    now(),
    now()
  )
on conflict (id) do nothing;

insert into public.workspaces(id, name)
values
  ('f1200000-0000-4000-8000-000000000001', 'Synthetic Wave1 Owner'),
  ('f1200000-0000-4000-8000-000000000002', 'Synthetic Wave1 Advisor'),
  ('f1200000-0000-4000-8000-000000000003', 'Synthetic Wave1 Foreign'),
  ('f1200000-0000-4000-8000-000000000004', 'Synthetic Wave1 Multi A'),
  ('f1200000-0000-4000-8000-000000000005', 'Synthetic Wave1 Multi B')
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
  ),
  (
    'f1200000-0000-4000-8000-000000000003',
    'f1100000-0000-4000-8000-000000000005',
    'owner'
  ),
  (
    'f1200000-0000-4000-8000-000000000004',
    'f1100000-0000-4000-8000-000000000004',
    'owner'
  ),
  (
    'f1200000-0000-4000-8000-000000000005',
    'f1100000-0000-4000-8000-000000000004',
    'owner'
  )
on conflict (workspace_id, user_id) do nothing;

-- Synthetic rows in a second workspace are created before switching to the
-- authenticated role. The RPC must reject their IDs by workspace scope.
insert into public.clients (
  id,
  workspace_id,
  client_code,
  full_name,
  created_by,
  updated_by
) values (
  'f1300000-0000-4000-8000-000000000003',
  'f1200000-0000-4000-8000-000000000003',
  'FOREIGN-0003',
  'SYNTHETIC FOREIGN CLIENT',
  'f1100000-0000-4000-8000-000000000005',
  'f1100000-0000-4000-8000-000000000005'
)
on conflict (id) do nothing;

insert into public.client_addresses (
  id,
  workspace_id,
  client_id,
  address_type,
  address_ciphertext,
  address_hash,
  address_line,
  valid_from
) values (
  'f1400000-0000-4000-8000-000000000003',
  'f1200000-0000-4000-8000-000000000003',
  'f1300000-0000-4000-8000-000000000003',
  'residential',
  'enc:v1:foreign-address',
  'hmac:v1:foreign_address_hash_0000000000000000000000',
  null,
  current_date
)
on conflict (id) do nothing;

insert into public.client_financial_assets (
  id,
  workspace_id,
  client_id,
  asset_kind,
  asset_type,
  asset_name,
  estimated_value,
  ownership_share,
  currency,
  created_by,
  updated_by
) values (
  'f1500000-0000-4000-8000-000000000003',
  'f1200000-0000-4000-8000-000000000003',
  'f1300000-0000-4000-8000-000000000003',
  'financial',
  'stock',
  'SYNTHETIC FOREIGN ASSET',
  250.00,
  100,
  'TWD',
  'f1100000-0000-4000-8000-000000000005',
  'f1100000-0000-4000-8000-000000000005'
)
on conflict (id) do nothing;

set local role authenticated;
select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000001');

do $$
declare
  denied boolean := false;
begin
  begin
    perform private.current_workspace_id();
  exception when insufficient_privilege then
    denied := true;
  end;
  perform pg_temp.assert_true(
    denied,
    'authenticated direct workspace resolver call is permission denied'
  );
end;
$$;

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
        'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 CONFLICT'),
        'addresses', '[]'::jsonb,
        'assets', '[]'::jsonb
      ),
      '1900-01-01T00:00:00Z'::timestamptz
    );
  exception when others then
    rejected := sqlerrm like '%CRM_CONFLICT%';
  end;
  perform pg_temp.assert_true(rejected, 'optimistic timestamp conflict is rejected');
end;
$$;

select pg_temp.assert_true(
  (
    select full_name
    from public.clients
    where id = (select id from captured_client)
  ) = 'SYNTHETIC WAVE1 OWNER',
  'optimistic conflict leaves client unchanged'
);

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'clientId', (select id from captured_client),
        'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
        'addresses', jsonb_build_array(
          jsonb_build_object(
            'id', 'f1400000-0000-4000-8000-000000000003',
            'addressCiphertext', 'enc:v1:foreign-address',
            'addressHash', 'hmac:v1:foreign_address_hash_0000000000000000000000'
          )
        ),
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_NOT_FOUND%';
  end;
  perform pg_temp.assert_true(rejected, 'cross-workspace address ID is rejected');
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
            'id', 'f1500000-0000-4000-8000-000000000003',
            'assetKind', 'financial',
            'assetType', 'stock'
          )
        )
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_NOT_FOUND%';
  end;
  perform pg_temp.assert_true(rejected, 'cross-workspace asset ID is rejected');
end;
$$;

select public.upsert_client_360(
  jsonb_build_object(
    'clientId', (select id from captured_client),
    'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
    'addresses', jsonb_build_array(
      jsonb_build_object(
        'type', 'residential',
        'postalCode', '100',
        'city', 'Synthetic City',
        'district', 'Synthetic District',
        'addressCiphertext', 'enc:v1:synthetic-owner-address',
        'addressHash', 'hmac:v1:synthetic_owner_address_hash_00000000000000',
        'isPrimary', true
      )
    ),
    'assets', '[]'::jsonb
  ),
  null
);

select pg_temp.assert_true(
  (
    select count(*)
    from public.client_addresses
    where client_id = (select id from captured_client)
      and valid_to is null
      and address_ciphertext = 'enc:v1:synthetic-owner-address'
      and address_hash = 'hmac:v1:synthetic_owner_address_hash_00000000000000'
      and address_line is null
  ) = 1,
  'encrypted address is persisted without plaintext'
);

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'clientId', (select id from captured_client),
        'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
        'addresses', jsonb_build_array(
          jsonb_build_object(
            'type', 'residential',
            'addressLine', 'PLAINTEXT-ADDRESS-LINE'
          )
        ),
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_PLAINTEXT_PROTECTED_FIELD%';
  end;
  perform pg_temp.assert_true(rejected, 'camelCase plaintext address alias is rejected');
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
        'addresses', jsonb_build_array(
          jsonb_build_object(
            'type', 'residential',
            'address_line', 'PLAINTEXT-ADDRESS-LINE'
          )
        ),
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_PLAINTEXT_PROTECTED_FIELD%';
  end;
  perform pg_temp.assert_true(rejected, 'snake_case plaintext address alias is rejected');
end;
$$;

select pg_temp.assert_true(
  (
    select count(*)
    from public.client_addresses
    where client_id = (select id from captured_client)
      and address_line is not null
  ) = 0,
  'plaintext address aliases never persist address_line'
);

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'clientId', (select id from captured_client),
        'client', jsonb_build_object('name', 'SYNTHETIC WAVE1 OWNER'),
        'addresses', jsonb_build_array(
          jsonb_build_object(
            'type', 'residential',
            'address', 'PLAINTEXT-ADDRESS'
          )
        ),
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_PLAINTEXT_PROTECTED_FIELD%';
  end;
  perform pg_temp.assert_true(rejected, 'plain address alias is rejected');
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

select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000003');

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'client', jsonb_build_object('name', 'SYNTHETIC ZERO MEMBERSHIP'),
        'addresses', '[]'::jsonb,
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_WORKSPACE_SELECTION_REQUIRED%';
  end;
  perform pg_temp.assert_true(rejected, 'zero memberships fail closed');
end;
$$;

select pg_temp.become_authenticated('f1100000-0000-4000-8000-000000000004');

do $$
declare
  rejected boolean := false;
begin
  begin
    perform public.upsert_client_360(
      jsonb_build_object(
        'client', jsonb_build_object('name', 'SYNTHETIC MULTIPLE MEMBERSHIPS'),
        'addresses', '[]'::jsonb,
        'assets', '[]'::jsonb
      ),
      null
    );
  exception when others then
    rejected := sqlerrm like '%CRM_WORKSPACE_SELECTION_REQUIRED%';
  end;
  perform pg_temp.assert_true(rejected, 'multiple memberships fail closed');
end;
$$;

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
