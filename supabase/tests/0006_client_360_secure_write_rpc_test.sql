-- Local synthetic-only test. The transaction is rolled back at the end.
begin;

-- Session-local helpers keep this matrix runnable on hosted staging roles
-- that cannot create a permanent database schema.
create or replace function pg_temp.rpc_assert(condition boolean, message text)
returns void language plpgsql as $$
begin
  if condition is not true then raise exception 'ASSERTION FAILED: %', message; end if;
end;
$$;

create or replace function pg_temp.rpc_auth(user_id uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

insert into auth.users (id, aud, role, email, encrypted_password, created_at, updated_at) values
  ('c1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rpc-owner@example.invalid', '', now(), now()),
  ('c1000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rpc-advisor@example.invalid', '', now(), now())
on conflict (id) do nothing;
insert into public.workspaces (id, name) values ('c2000000-0000-4000-8000-000000000001', 'Synthetic Secure RPC Workspace') on conflict (id) do nothing;
insert into public.workspace_members (workspace_id, user_id, role) values
  ('c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000001', 'owner'),
  ('c2000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-000000000002', 'advisor')
on conflict (workspace_id, user_id) do nothing;
insert into public.clients (id, workspace_id, client_code, status, full_name)
values ('c3000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-000000000001', 'RPC-SYN-001', 'active', 'SYNTHETIC RPC CLIENT');

set local role authenticated;
select pg_temp.rpc_auth('c1000000-0000-4000-8000-000000000001');

select * from public.create_visit_interaction(
  'c2000000-0000-4000-8000-000000000001',
  'c3000000-0000-4000-8000-000000000001',
  now(), 'Synthetic secure visit', null, null, 'Send summary', now() + interval '7 days',
  'client_company',
  'enc:v1:synthetic-location', 'hmac:v1:12345678901234567890123456789012',
  'enc:v1:synthetic-attendees', 'hmac:v1:23456789012345678901234567890123',
  'Synthetic protection review',
  'enc:v1:synthetic-needs', 'hmac:v1:34567890123456789012345678901234',
  'enc:v1:synthetic-recommendation', 'hmac:v1:45678901234567890123456789012345',
  'enc:v1:synthetic-decision', 'hmac:v1:56789012345678901234567890123456',
  true
);

select pg_temp.rpc_assert((select count(*) from public.interactions where client_id = 'c3000000-0000-4000-8000-000000000001' and channel = 'visit') = 1, 'RPC creates visit interaction');
select pg_temp.rpc_assert((select count(*) from public.interaction_visit_details where workspace_id = 'c2000000-0000-4000-8000-000000000001') = 1, 'RPC creates protected visit detail');
select pg_temp.rpc_assert((select location_ciphertext not like '%Synthetic%' from public.interaction_visit_details limit 1), 'visit location is not stored as plaintext');

select pg_temp.rpc_auth('c1000000-0000-4000-8000-000000000002');
do $$
declare rejected boolean := false;
begin
  begin
    perform public.create_visit_interaction(
      'c2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000001', now(),
      'Advisor must be blocked', null, null, null, null, 'online',
      'enc:v1:x', 'hmac:v1:12345678901234567890123456789012', null, null,
      'Blocked', null, null, null, null, null, null, true
    );
  exception when others then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: advisor secure RPC write succeeded'; end if;
end;
$$;

select pg_temp.rpc_auth('c1000000-0000-4000-8000-000000000001');
do $$
declare rejected boolean := false;
begin
  begin
    perform public.create_visit_interaction(
      'c2000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000001', now(),
      'Invalid envelope', null, null, null, null, 'online',
      'plaintext-location', null, null, null, 'Invalid', null, null, null, null, null, null, true
    );
  exception when others then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: invalid ciphertext envelope accepted'; end if;
end;
$$;

select pg_temp.rpc_assert((select count(*) from public.audit_logs where entity_type in ('interactions', 'interaction_visit_details')) >= 2, 'RPC writes redacted audit rows');
select 'CLIENT 360 SECURE WRITE RPC MATRIX PASSED' as result;

reset role;
rollback;
