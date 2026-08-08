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

-- Synthetic identities and tenant records only.
insert into auth.users (
  id, aud, role, email, encrypted_password, created_at, updated_at
) values
  ('90000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'org-owner-a@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'org-owner-b@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'org-advisor@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'org-readonly@example.invalid', '', now(), now()),
  ('90000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'org-ai@example.invalid', '', now(), now())
on conflict (id) do nothing;

insert into public.workspaces (id, name, line_owner_user_id_hash) values
  ('91000000-0000-4000-8000-000000000001', 'Synthetic Organization Workspace A', 'hmac:v1:organization_owner_a____________________________'),
  ('91000000-0000-4000-8000-000000000002', 'Synthetic Organization Workspace B', 'hmac:v1:organization_owner_b____________________________')
on conflict (id) do nothing;

insert into public.workspace_members (workspace_id, user_id, role) values
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 'owner'),
  ('91000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000002', 'owner'),
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000003', 'advisor'),
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000004', 'read_only'),
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000005', 'ai_service')
on conflict (workspace_id, user_id) do nothing;

insert into public.clients (
  id, workspace_id, client_code, status, full_name, birth_date,
  identity_hash, mobile_phone
) values
  ('92000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'ORG-SYN-A-001', 'active', 'SYNTHETIC CONTACT A', '1988-01-02', 'hmac:v1:org_synthetic_identity_a________________', '0911000001'),
  ('92000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000002', 'ORG-SYN-B-001', 'active', 'SYNTHETIC CONTACT B', '1989-02-03', 'hmac:v1:org_synthetic_identity_b________________', '0911000002');

insert into public.insurers (id, workspace_id, name, code)
values ('94000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'Synthetic Insurer', 'SYN-ORG');

insert into public.organizations (
  id, workspace_id, organization_code, legal_name, display_name,
  source_system, source_candidate_key
) values
  ('93000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'ORG-SYN-A-001', 'Synthetic Organization A', 'Synthetic Org A', 'legacy_crm', 'candidate_a'),
  ('93000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000002', 'ORG-SYN-B-001', 'Synthetic Organization B', 'Synthetic Org B', 'legacy_crm', 'candidate_b');

insert into public.policies (
  id, workspace_id, insurer_id, policy_kind, policy_number_ciphertext,
  policy_number_hash, currency, policy_status, source_system, source_key
) values (
  '95000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '94000000-0000-4000-8000-000000000001', 'group_life', 'enc:v1:synthetic-policy-number',
  'hmac:v1:synthetic_policy_number________________', 'TWD', 'active', 'synthetic', 'policy-a-001'
);

insert into public.policy_coverages (
  id, workspace_id, policy_id, coverage_kind, product_code, product_name,
  sum_assured, sum_assured_unit
) values (
  '96000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '95000000-0000-4000-8000-000000000001', 'main', 'SYN-GROUP-LIFE', 'Synthetic Group Life', 1000000, 'TWD'
);

insert into public.policy_parties (
  id, workspace_id, policy_id, organization_id, role
) values (
  '97000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '95000000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000001', 'policyholder'
);

insert into public.policy_members (
  id, workspace_id, policy_id, coverage_id, client_id,
  member_reference_ciphertext, enrollment_status
) values (
  '98000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '95000000-0000-4000-8000-000000000001', '96000000-0000-4000-8000-000000000001',
  '92000000-0000-4000-8000-000000000001', 'enc:v1:synthetic-member-ref', 'active'
);

insert into public.client_contacts (
  id, workspace_id, client_id, contact_type, contact_value_ciphertext,
  is_primary, contact_consent
) values (
  '99000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '92000000-0000-4000-8000-000000000001', 'mobile', 'enc:v1:synthetic-contact', true, true
);

insert into public.organization_contacts (
  id, workspace_id, organization_id, client_id, role, title
) values (
  'a0000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '93000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'policy_contact', 'Synthetic HR'
);

insert into public.interactions (
  id, workspace_id, organization_id, channel, occurred_at, subject
) values (
  'a1000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '93000000-0000-4000-8000-000000000001', 'phone', now(), 'Synthetic organization call'
);

insert into public.schedules (
  id, workspace_id, organization_id, title, start_at
) values (
  'a2000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '93000000-0000-4000-8000-000000000001', 'Synthetic organization follow-up', now() + interval '1 day'
);

insert into public.service_cases (
  id, workspace_id, organization_id, policy_id, case_kind, current_status
) values (
  'a3000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '93000000-0000-4000-8000-000000000001', '95000000-0000-4000-8000-000000000001', 'policy_service', 'open'
);

insert into public.documents (
  id, workspace_id, organization_id, policy_id, original_filename, status
) values (
  'a4000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '93000000-0000-4000-8000-000000000001', '95000000-0000-4000-8000-000000000001', 'synthetic-policy.pdf', 'staged'
);

insert into public.reminders (
  id, workspace_id, organization_id, policy_id, title, due_at
) values (
  'a5000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
  '93000000-0000-4000-8000-000000000001', '95000000-0000-4000-8000-000000000001', 'Synthetic renewal reminder', now() + interval '2 days'
);

reset role;

-- Owner A sees the complete enterprise graph in workspace A.
set local role authenticated;
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000001');
select pg_temp.assert_true((select count(*) from public.organizations) = 1, 'owner A sees only organization A');
select pg_temp.assert_true((select count(*) from public.organization_contacts) = 1, 'owner A sees organization contact');
select pg_temp.assert_true((select count(*) from public.policy_members) = 1, 'owner A sees policy member');
select pg_temp.assert_true((select count(*) from public.client_contacts) = 1, 'owner A sees client contact');
select pg_temp.assert_true((select count(*) from public.policy_parties where organization_id is not null) = 1, 'organization party is linked');
select pg_temp.assert_true((select count(*) from public.service_cases where organization_id is not null) = 1, 'organization service case is linked');

-- Owner B cannot see workspace A; advisor/read_only can read but cannot write.
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000002');
select pg_temp.assert_true((select count(*) from public.organizations) = 1, 'owner B sees only organization B');
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000003');
select pg_temp.assert_true((select count(*) from public.organizations) = 1, 'advisor reads organization A');
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.organizations (workspace_id, organization_code, legal_name)
    values ('91000000-0000-4000-8000-000000000001', 'ORG-ADVISOR-REJECTED', 'Must Reject');
  exception when others then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: advisor organization write was accepted'; end if;
end;
$$;

select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000004');
select pg_temp.assert_true((select count(*) from public.organizations) = 1, 'read_only reads organization A');
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.client_contacts (workspace_id, client_id, contact_type, contact_value_ciphertext)
    values ('91000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'phone', 'enc:v1:rejected');
  exception when others then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: read_only contact write was accepted'; end if;
end;
$$;

-- AI can use narrow RPCs but cannot read enterprise or source base tables.
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000005');
select pg_temp.assert_true((select count(*) from public.organizations) = 0, 'ai_service cannot read organizations');
select pg_temp.assert_true((select count(*) from public.policy_members) = 0, 'ai_service cannot read policy members');
select pg_temp.assert_true((select count(*) from public.client_contacts) = 0, 'ai_service cannot read client contacts');
select pg_temp.assert_true((select count(*) from public.legacy_source_records) = 0, 'ai_service cannot read source staging');

-- Owner A can create review-only source evidence; raw values must be encrypted.
select pg_temp.become_authenticated('90000000-0000-4000-8000-000000000001');
insert into public.legacy_source_records (
  workspace_id, source_system, source_table, source_record_key_hash,
  target_entity, mapping_version, field_names, unmapped_field_names,
  payload_ciphertext, payload_sha256
) values (
  '91000000-0000-4000-8000-000000000001', 'legacy_crm', '客戶',
  'hmac:v1:synthetic_source_record_key________________________', 'clients', 'test-v2',
  array['客戶ID', '服務單位'], array[]::text[], 'enc:v1:synthetic-payload', repeat('a', 64)
);
insert into public.source_access_events (
  workspace_id, source_system, source_event_key_hash, reader_hash,
  source_table, source_record_key_hash, purpose, result, occurred_at
) values (
  '91000000-0000-4000-8000-000000000001', 'legacy_crm',
  'hmac:v1:synthetic_source_event_key________________________',
  'hmac:v1:synthetic_reader_hash______________________________', '客戶',
  'hmac:v1:synthetic_source_record_key________________________', 'mapping_review', 'allowed', now()
);
select pg_temp.assert_true((select count(*) from public.legacy_source_records) = 1, 'owner can read source staging');
select pg_temp.assert_true((select count(*) from public.source_access_events) = 1, 'owner can read source access evidence');

-- Cross-workspace composite FKs reject mismatched organizations.
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.organization_contacts (
      workspace_id, organization_id, client_id, role
    ) values (
      '91000000-0000-4000-8000-000000000001',
      '93000000-0000-4000-8000-000000000002',
      '92000000-0000-4000-8000-000000000001', 'other'
    );
  exception when foreign_key_violation then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: cross-workspace organization FK was accepted'; end if;
end;
$$;

-- Sensitive/enumerated constraints reject unsafe shapes.
do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.client_contacts (workspace_id, client_id, contact_type, contact_value_ciphertext)
    values ('91000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'phone', '0911000001');
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: plaintext contact was accepted'; end if;
end;
$$;

do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.policy_parties (
      workspace_id, policy_id, client_id, organization_id, role
    ) values (
      '91000000-0000-4000-8000-000000000001', '95000000-0000-4000-8000-000000000001',
      '92000000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000001', 'insured'
    );
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: client plus organization party was accepted'; end if;
end;
$$;

do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.service_cases (workspace_id, case_kind, current_status)
    values ('91000000-0000-4000-8000-000000000001', 'other', 'open');
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: service case without target was accepted'; end if;
end;
$$;

do $$
declare
  rejected boolean := false;
begin
  begin
    insert into public.legacy_source_records (
      workspace_id, source_system, source_table, source_record_key_hash,
      mapping_version, payload_ciphertext
    ) values (
      '91000000-0000-4000-8000-000000000001', 'legacy_crm', '客戶',
      'hmac:v1:synthetic_invalid_payload_key_______________________', 'test-v2', '{"raw":"plaintext"}'
    );
  exception when check_violation then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: plaintext staging payload was accepted'; end if;
end;
$$;

-- Owner write is audited; enterprise hard delete is blocked.
insert into public.organizations (workspace_id, organization_code, legal_name)
values ('91000000-0000-4000-8000-000000000001', 'ORG-SYN-A-002', 'Synthetic Organization A2');
update public.organizations
set notes = 'synthetic update'
where organization_code = 'ORG-SYN-A-002';
select pg_temp.assert_true(
  (select count(*) from public.audit_logs where entity_type = 'organizations' and action in ('insert', 'update')) >= 2,
  'organization writes create redacted audit rows'
);
do $$
declare
  rejected boolean := false;
begin
  begin
    delete from public.organizations where organization_code = 'ORG-SYN-A-002';
  exception when others then rejected := true;
  end;
  if not rejected then raise exception 'ASSERTION FAILED: organization hard delete was accepted'; end if;
end;
$$;

reset role;
select 'ORGANIZATION SOURCE COMPLETENESS MATRIX PASSED' as result;
rollback;
