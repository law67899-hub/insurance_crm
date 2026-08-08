-- Local synthetic-only test. The transaction is rolled back at the end.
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

insert into auth.users (
  id, aud, role, email, encrypted_password, created_at, updated_at
) values
  ('b1000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'client360-owner@example.invalid', '', now(), now()),
  ('b1000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'client360-advisor@example.invalid', '', now(), now()),
  ('b1000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'client360-readonly@example.invalid', '', now(), now())
on conflict (id) do nothing;

insert into public.workspaces (id, name)
values ('b2000000-0000-4000-8000-000000000001', 'Synthetic Client 360 Workspace')
on conflict (id) do nothing;

insert into public.workspace_members (workspace_id, user_id, role) values
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'owner'),
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'advisor'),
  ('b2000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000003', 'read_only')
on conflict (workspace_id, user_id) do nothing;

insert into public.clients (
  id, workspace_id, client_code, status, full_name, birth_date,
  identity_hash, mobile_phone, job_title, job_content, military_status
) values (
  'b3000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-000000000001',
  'CLIENT360-SYN-001', 'active', 'SYNTHETIC CLIENT 360', '1988-04-15',
  'hmac:v1:client360_identity____________________________', '0911000001',
  'Synthetic Advisor', 'Synthetic client planning work', 'not_applicable'
);

insert into public.interactions (
  id, workspace_id, client_id, channel, occurred_at, subject,
  outcome, next_action, next_contact_at
) values (
  'b4000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-000000000001',
  'b3000000-0000-4000-8000-000000000001',
  'visit', now(), 'Synthetic annual planning visit',
  'Needs mapped', 'Send coverage summary', now() + interval '7 days'
);

insert into public.interactions (
  id, workspace_id, client_id, channel, occurred_at, subject
) values (
  'b4000000-0000-4000-8000-000000000002',
  'b2000000-0000-4000-8000-000000000001',
  'b3000000-0000-4000-8000-000000000001',
  'phone', now(), 'Synthetic phone call'
);

set local role authenticated;
select pg_temp.become_authenticated('b1000000-0000-4000-8000-000000000001');

insert into public.client_financial_assets (
  id, workspace_id, client_id, asset_kind, asset_type, asset_name,
  institution_name_ciphertext, institution_name_hash, estimated_value,
  valuation_date
) values (
  'b5000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-000000000001',
  'b3000000-0000-4000-8000-000000000001',
  'financial', 'stock', 'Synthetic listed equity',
  'enc:v1:synthetic-bank-a',
  'hmac:v1:synthetic_asset_bank_a________________________',
  100000, current_date
);

insert into public.client_financial_assets (
  id, workspace_id, client_id, asset_kind, asset_type, asset_name,
  address_ciphertext, address_hash, estimated_value, loan_amount,
  loan_institution_ciphertext, loan_institution_hash, loan_interest_rate,
  loan_term_months, valuation_date
) values (
  'b5000000-0000-4000-8000-000000000002',
  'b2000000-0000-4000-8000-000000000001',
  'b3000000-0000-4000-8000-000000000001',
  'real_estate', 'house', 'Synthetic residence',
  'enc:v1:synthetic-address',
  'hmac:v1:synthetic_asset_address________________________',
  5000000, 2000000,
  'enc:v1:synthetic-mortgage-bank',
  'hmac:v1:synthetic_loan_bank___________________________',
  2.125, 240, current_date
);

select pg_temp.assert_true(
  (select personal_total_assets from public.client_financial_profiles
   where client_id = 'b3000000-0000-4000-8000-000000000001') = 5100000,
  'asset trigger refreshes personal total assets'
);
select pg_temp.assert_true(
  (select financial_assets_total from public.client_financial_profiles
   where client_id = 'b3000000-0000-4000-8000-000000000001') = 100000,
  'asset trigger refreshes financial assets total'
);

insert into public.interaction_visit_details (
  id, workspace_id, interaction_id, location_kind,
  location_ciphertext, location_hash,
  attendee_names_ciphertext, attendee_names_hash,
  purpose, key_needs_ciphertext, key_needs_hash,
  recommendation_ciphertext, recommendation_hash,
  consent_confirmed
) values (
  'b6000000-0000-4000-8000-000000000001',
  'b2000000-0000-4000-8000-000000000001',
  'b4000000-0000-4000-8000-000000000001',
  'advisor_office',
  'enc:v1:synthetic-office',
  'hmac:v1:synthetic_visit_location_______________________',
  'enc:v1:synthetic-attendees',
  'hmac:v1:synthetic_visit_attendees______________________',
  'Synthetic annual financial review',
  'enc:v1:synthetic-needs',
  'hmac:v1:synthetic_visit_needs_________________________',
  'enc:v1:synthetic-recommendation',
  'hmac:v1:synthetic_visit_recommendation________________',
  true
);

select pg_temp.assert_true(
  (select count(*) from public.interaction_visit_details) = 1,
  'visit details are linked to the visit interaction'
);

do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.interaction_visit_details (
      workspace_id, interaction_id, location_kind, purpose
    ) values (
      'b2000000-0000-4000-8000-000000000001',
      'b4000000-0000-4000-8000-000000000002',
      'online', 'Invalid synthetic phone detail'
    );
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: non-visit interaction accepted visit details';
  end if;
end;
$$;

select pg_temp.become_authenticated('b1000000-0000-4000-8000-000000000002');
select pg_temp.assert_true((select count(*) from public.client_financial_assets) = 2, 'advisor can read assets');
select pg_temp.assert_true((select count(*) from public.interaction_visit_details) = 1, 'advisor can read visit details');

do $$
declare
  rejected boolean := false;
  affected integer := 0;
begin
  begin
    insert into public.client_financial_assets (
      workspace_id, client_id, asset_kind, asset_type, estimated_value
    ) values (
      'b2000000-0000-4000-8000-000000000001',
      'b3000000-0000-4000-8000-000000000001',
      'financial', 'cash', 1
    );
    get diagnostics affected = row_count;
  exception when others then
    rejected := true;
  end;
  if not rejected and affected <> 0 then
    raise exception 'ASSERTION FAILED: advisor inserted client asset';
  end if;
end;
$$;

select pg_temp.become_authenticated('b1000000-0000-4000-8000-000000000003');
select pg_temp.assert_true((select count(*) from public.client_financial_assets) = 2, 'read_only can read assets');

do $$
declare
  rejected boolean := false;
  affected integer := 0;
begin
  begin
    update public.client_financial_assets
    set estimated_value = 999
    where id = 'b5000000-0000-4000-8000-000000000001';
    get diagnostics affected = row_count;
  exception when others then
    rejected := true;
  end;
  if not rejected and affected <> 0 then
    raise exception 'ASSERTION FAILED: read_only updated client asset';
  end if;
end;
$$;

select pg_temp.become_authenticated('b1000000-0000-4000-8000-000000000001');

do $$
declare
  rejected boolean := false;
begin
  begin
    delete from public.client_financial_assets
    where id = 'b5000000-0000-4000-8000-000000000001';
  exception when others then
    rejected := true;
  end;
  if not rejected then
    raise exception 'ASSERTION FAILED: protected asset hard delete succeeded';
  end if;
end;
$$;

select pg_temp.assert_true(
  (select count(*) from public.audit_logs where entity_type in ('client_financial_assets', 'interaction_visit_details')) >= 3,
  'client 360 writes create redacted audit rows'
);

select 'CLIENT 360 SECURITY MATRIX PASSED' as result;

reset role;
rollback;
