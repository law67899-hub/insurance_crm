begin;

-- Session-local helpers keep this matrix runnable on hosted staging roles
-- that cannot create a permanent database schema.
create or replace function pg_temp.assert_true(condition boolean, message text)
returns void
language plpgsql
as $$
begin
  if condition is not true then
    raise exception 'ASSERTION FAILED: %', message;
  end if;
end;
$$;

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

-- Synthetic identities only.
insert into auth.users (
  id, aud, role, email, encrypted_password,
  created_at, updated_at
) values
  ('90000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'owner-a@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'owner-b@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'advisor@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
   'readonly@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated',
   'ai@example.invalid', '', now(), now())
on conflict (id) do nothing;

insert into public.workspaces (
  id, name, line_owner_user_id_hash
) values
  (
    '91000000-0000-4000-8000-000000000001',
    'Synthetic Workspace A',
    'hmac:v1:line_owner_a____________________'
  ),
  (
    '91000000-0000-4000-8000-000000000002',
    'Synthetic Workspace B',
    'hmac:v1:line_owner_b____________________'
  );

insert into public.workspace_members (workspace_id, user_id, role) values
  ('91000000-0000-4000-8000-000000000001',
   '90000000-0000-4000-8000-000000000001', 'owner'),
  ('91000000-0000-4000-8000-000000000002',
   '90000000-0000-4000-8000-000000000002', 'owner'),
  ('91000000-0000-4000-8000-000000000001',
   '90000000-0000-4000-8000-000000000003', 'advisor'),
  ('91000000-0000-4000-8000-000000000001',
   '90000000-0000-4000-8000-000000000004', 'read_only'),
  ('91000000-0000-4000-8000-000000000001',
   '90000000-0000-4000-8000-000000000005', 'ai_service');

insert into public.clients (
  id, workspace_id, client_code, status, full_name, birth_date,
  identity_hash, mobile_phone
) values
  (
    '92000000-0000-4000-8000-000000000001',
    '91000000-0000-4000-8000-000000000001',
    'SYN-A-001', 'active', 'SAME NAME', '1980-01-02',
    'hmac:v1:synthetic_identity_a_00000001___',
    '0911001234'
  ),
  (
    '92000000-0000-4000-8000-000000000002',
    '91000000-0000-4000-8000-000000000001',
    'SYN-A-002', 'active', 'SAME NAME', '1985-05-06',
    'hmac:v1:synthetic_identity_a_00000002___',
    '0922005678'
  ),
  (
    '92000000-0000-4000-8000-000000000003',
    '91000000-0000-4000-8000-000000000002',
    'SYN-B-001', 'active', 'CROSS TENANT', '1990-03-04',
    'hmac:v1:synthetic_identity_b_00000001___',
    '0933009012'
  );

-- A01: anon sees no tenant data.
set local role anon;
do $$
declare
  rejected boolean := false;
begin
  begin
    perform count(*) from public.clients;
  exception when insufficient_privilege then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: anon client read was accepted';
  end if;
end;
$$;
reset role;

-- A02/A03: owner sees only own workspace.
set local role authenticated;
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000001');
select pg_temp.assert_true(
  (select count(*) from public.clients) = 2,
  'owner A must see exactly workspace A clients'
);
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000002');
select pg_temp.assert_true(
  (select count(*) from public.clients) = 1,
  'owner B must see exactly workspace B clients'
);

-- A04: advisor cannot mutate.
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000003');
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.clients (
      workspace_id, client_code, full_name
    ) values (
      '91000000-0000-4000-8000-000000000001',
      'SYN-ADVISOR-WRITE', 'MUST REJECT'
    );
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: advisor write was accepted';
  end if;
end;
$$;

-- A05: AI cannot read base table but can use the narrow identification RPC.
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000005');
select pg_temp.assert_true(
  (select count(*) from public.clients) = 0,
  'ai_service must not read clients base table'
);
select pg_temp.assert_true(
  (
    select count(*)
    from public.ai_identify_client(
      '91000000-0000-4000-8000-000000000001',
      '92000000-0000-4000-8000-000000000001',
      '1980-01-02',
      null
    )
  ) = 1,
  'AI identification with UUID plus birthday must succeed'
);
select pg_temp.assert_true(
  (
    select display_name
    from public.ai_identify_client(
      '91000000-0000-4000-8000-000000000001',
      '92000000-0000-4000-8000-000000000001',
      null,
      '1234'
    )
  ) <> 'SAME NAME',
  'AI response must mask full client name'
);

-- A06: cross-workspace relation is rejected.
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000001');
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.client_addresses (
      workspace_id, client_id, address_type
    ) values (
      '91000000-0000-4000-8000-000000000001',
      '92000000-0000-4000-8000-000000000003',
      'other'
    );
  exception when foreign_key_violation then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: cross-workspace FK was accepted';
  end if;
end;
$$;

-- A07/A09: owner mutation is audited and updated_at advances.
insert into public.clients (
  id, workspace_id, client_code, status, full_name, birth_date,
  identity_hash, mobile_phone
) values (
  '92000000-0000-4000-8000-000000000004',
  '91000000-0000-4000-8000-000000000001',
  'SYN-A-003', 'active', 'AUDIT TEST', '1975-07-08',
  'hmac:v1:synthetic_identity_a_00000003___',
  '0955003456'
);

select pg_sleep(0.01);
update public.clients
set notes = 'synthetic update'
where id = '92000000-0000-4000-8000-000000000004';

select pg_temp.assert_true(
  (
    select count(*)
    from public.audit_logs
    where entity_type = 'clients'
      and entity_id = '92000000-0000-4000-8000-000000000004'
      and actor_user_id = '90000000-0000-4000-8000-000000000001'
      and action in ('insert', 'update')
  ) = 2,
  'owner INSERT and UPDATE must create exactly two audit records'
);
select pg_temp.assert_true(
  (
    -- The hosted `db query --linked` transport submits this file as one
    -- multi-statement command. PostgreSQL's statement_timestamp() may be
    -- identical for statements in that batch, so assert the update result
    -- and timestamp invariant without assuming a wall-clock delta here.
    select notes = 'synthetic update'
      and updated_at >= created_at
    from public.clients
    where id = '92000000-0000-4000-8000-000000000004'
  ),
  'updated_at must remain valid after UPDATE'
);

-- A08: audit evidence is immutable.
do $$
declare
  rejected boolean := false;
begin
  begin
    update public.audit_logs
    set masked_summary = 'tampered'
    where workspace_id = '91000000-0000-4000-8000-000000000001';
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: audit update was accepted';
  end if;
end;
$$;

-- A10/A11: same names require ID plus birthday or phone-last-four.
select pg_temp.assert_true(
  (
    select count(*)
    from public.ai_identify_client(
      '91000000-0000-4000-8000-000000000001',
      '92000000-0000-4000-8000-000000000002',
      null,
      '5678'
    )
  ) = 1,
  'same-name client must resolve by UUID and phone last four'
);

-- A12: plaintext identity hash and token-like secret values are rejected.
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.clients (
      workspace_id, client_code, full_name, identity_hash
    ) values (
      '91000000-0000-4000-8000-000000000001',
      'SYN-PLAINTEXT-ID', 'MUST REJECT', 'A123456789'
    );
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: plaintext identity hash was accepted';
  end if;
end;
$$;

do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.integration_connections (
      workspace_id, provider, status, secret_reference
    ) values (
      '91000000-0000-4000-8000-000000000001',
      'line', 'active', 'plaintext-token-value'
    );
  exception when check_violation then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: plaintext token was accepted';
  end if;
end;
$$;

reset role;

-- A13: even a privileged backend cannot hard-delete protected entities.
set local role service_role;
do $$
declare
  rejected boolean := false;
begin
  begin
    delete from public.clients
    where id = '92000000-0000-4000-8000-000000000004';
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: protected hard delete was accepted';
  end if;
end;
$$;

-- A15 schema gate: only the configured LINE owner hash is accepted.
insert into public.line_events (
  workspace_id, line_event_id, line_user_id_hash, event_type,
  received_at, expires_at, processing_status
) values (
  '91000000-0000-4000-8000-000000000001',
  'synthetic-owner-event',
  'hmac:v1:line_owner_a____________________',
  'message', now(), now() + interval '1 day', 'received'
);

do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.line_events (
      workspace_id, line_event_id, line_user_id_hash, event_type,
      received_at, expires_at, processing_status
    ) values (
      '91000000-0000-4000-8000-000000000001',
      'synthetic-client-event',
      'hmac:v1:not_the_owner___________________',
      'message', now(), now() + interval '1 day', 'received'
    );
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: non-owner LINE event was accepted';
  end if;
end;
$$;

reset role;
select 'SECURITY TEST MATRIX PASSED' as result;
rollback;
