begin;

create or replace function pg_temp.message_assert(ok boolean, label text)
returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then
    raise exception 'ASSERTION FAILED: %', label;
  end if;
end;
$$;

create or replace function pg_temp.message_expect_rejected(
  statement text,
  label text,
  expected_error_like text
)
returns void language plpgsql as $$
begin
  begin
    execute statement;
    raise exception 'ASSERTION FAILED: %', label;
  exception when others then
    if sqlerrm like 'ASSERTION FAILED:%' then raise; end if;
    if sqlerrm not like expected_error_like then
      raise exception 'ASSERTION FAILED: %; unexpected error: %', label, sqlerrm;
    end if;
  end;
end;
$$;

create or replace function pg_temp.message_expect_all_rpc_rejected(
  target_workspace_id uuid,
  label_prefix text,
  expected_error_like text
)
returns void language plpgsql as $$
declare
  missing_id constant uuid := '92999999-0000-4000-8000-000000000001';
begin
  perform pg_temp.message_expect_rejected(
    format(
      $call$select public.create_message_script_import_preview(%L::uuid, repeat('1',64), repeat('2',64), 1224, '{}'::jsonb, 0, 0, 0, 0, 0, 0, '{"passed":true}'::jsonb)$call$,
      target_workspace_id
    ),
    label_prefix || ' preview RPC was accepted',
    expected_error_like
  );
  perform pg_temp.message_expect_rejected(
    format(
      $call$select public.approve_message_script_import(%L::uuid, %L::uuid, repeat('2',64))$call$,
      target_workspace_id,
      missing_id
    ),
    label_prefix || ' approve RPC was accepted',
    expected_error_like
  );
  perform pg_temp.message_expect_rejected(
    format(
      $call$select public.apply_message_script_import(%L::uuid, %L::uuid, repeat('2',64), '[]'::jsonb, '[]'::jsonb, '[]'::jsonb)$call$,
      target_workspace_id,
      missing_id
    ),
    label_prefix || ' apply RPC was accepted',
    expected_error_like
  );
  perform pg_temp.message_expect_rejected(
    format(
      $call$select public.fail_message_script_import(%L::uuid, %L::uuid, 'atomic_apply_failed')$call$,
      target_workspace_id,
      missing_id
    ),
    label_prefix || ' fail RPC was accepted',
    expected_error_like
  );
  perform pg_temp.message_expect_rejected(
    format(
      $call$select public.set_message_script_favorite(%L::uuid, %L::uuid, true)$call$,
      target_workspace_id,
      missing_id
    ),
    label_prefix || ' favorite RPC was accepted',
    expected_error_like
  );
  perform pg_temp.message_expect_rejected(
    format(
      $call$select public.mark_message_script_used(%L::uuid, %L::uuid)$call$,
      target_workspace_id,
      missing_id
    ),
    label_prefix || ' use RPC was accepted',
    expected_error_like
  );
end;
$$;

select pg_temp.message_assert(
  to_regclass('public.message_scripts') is not null,
  'message_scripts exists'
);

select pg_temp.message_assert(
  not exists (
    select 1
    from unnest(array[
      'message_scripts',
      'message_script_user_state',
      'message_script_import_runs',
      'message_library_guides',
      'message_script_recommendation_rules'
    ]) as expected(table_name)
    left join pg_class c on c.oid = to_regclass('public.' || expected.table_name)
    where c.oid is null or not c.relrowsecurity or not c.relforcerowsecurity
  ),
  'all message-library tables force RLS'
);

select pg_temp.message_assert(
  (
    select count(*)
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'message_scripts',
        'message_script_user_state',
        'message_script_import_runs',
        'message_library_guides',
        'message_script_recommendation_rules'
      )
      and cmd in ('SELECT', 'INSERT', 'UPDATE')
      and 'authenticated' = any(roles)
  ) = 13,
  'receipt exposes select-only while other message tables expose owner write policies'
);

select pg_temp.message_assert(
  not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename like 'message%'
      and cmd = 'DELETE'
  ),
  'message-library tables have no delete policy'
);

select pg_temp.message_assert(
  not exists (
    select 1
    from unnest(array[
      'message_scripts',
      'message_script_user_state',
      'message_library_guides',
      'message_script_recommendation_rules'
    ]) as expected(table_name)
    where has_table_privilege('anon', 'public.' || expected.table_name, 'SELECT,INSERT,UPDATE,DELETE')
       or has_table_privilege('authenticated', 'public.' || expected.table_name, 'DELETE')
       or not has_table_privilege('authenticated', 'public.' || expected.table_name, 'SELECT,INSERT,UPDATE')
  ),
  'non-receipt table grants match owner-only non-delete policy verbs'
);

select pg_temp.message_assert(
  has_table_privilege('authenticated', 'public.message_script_import_runs', 'SELECT')
  and not has_table_privilege(
    'authenticated',
    'public.message_script_import_runs',
    'INSERT,UPDATE,DELETE'
  )
  and not has_table_privilege(
    'anon',
    'public.message_script_import_runs',
    'SELECT,INSERT,UPDATE,DELETE'
  )
  and not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'message_script_import_runs'
      and cmd in ('INSERT', 'UPDATE', 'DELETE')
  ),
  'import receipts cannot be forged through direct authenticated writes'
);

select pg_temp.message_assert(
  (
    select count(*)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'create_message_script_import_preview',
        'approve_message_script_import',
        'apply_message_script_import',
        'fail_message_script_import'
      )
      and p.prosecdef
      and coalesce(array_to_string(p.proconfig, ','), '')
        like '%search_path=public, pg_temp%'
  ) = 4,
  'all import mutation RPCs are SECURITY DEFINER with fixed search_path'
);

select pg_temp.message_assert(
  (
    select count(*)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('set_message_script_favorite', 'mark_message_script_used')
      and not p.prosecdef
  ) = 2,
  'user-state RPCs remain SECURITY INVOKER'
);

select pg_temp.message_assert(
  not has_function_privilege(
    'anon',
    'public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb)',
    'EXECUTE'
  )
  and has_function_privilege(
    'authenticated',
    'public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb)',
    'EXECUTE'
  ),
  'atomic apply RPC execute grant is authenticated-only'
);

insert into auth.users (
  id, aud, role, email, encrypted_password, created_at, updated_at
) values
  ('92000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'message-owner@example.invalid', '', now(), now()),
  ('92000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'message-advisor@example.invalid', '', now(), now()),
  ('92000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'message-readonly@example.invalid', '', now(), now()),
  ('92000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'message-other-owner@example.invalid', '', now(), now())
on conflict (id) do nothing;

insert into public.workspaces (id, name) values
  ('92000000-0000-4000-8000-000000000001', 'Synthetic Message Workspace A'),
  ('92000000-0000-4000-8000-000000000002', 'Synthetic Message Workspace B')
on conflict (id) do nothing;

insert into public.workspace_members (workspace_id, user_id, role) values
  ('92000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001', 'owner'),
  ('92000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 'advisor'),
  ('92000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000003', 'read_only'),
  ('92000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000004', 'owner')
on conflict (workspace_id, user_id) do nothing;

create temporary table message_test_fixture (
  fixture_name text primary key,
  payload jsonb not null
) on commit drop;

create temporary table message_test_state (
  state_name text primary key,
  state_id uuid not null
) on commit drop;

grant select on message_test_fixture to authenticated;
grant select, insert, update on message_test_state to authenticated;

insert into message_test_fixture (fixture_name, payload)
select 'messages', jsonb_agg(
  jsonb_build_object(
    'source_record_id', 'msg-' || lpad(i::text, 4, '0'),
    'source_book_code', case
      when i <= 211 then 'A1'
      when i <= 363 then 'A2'
      when i <= 471 then 'A3'
      when i <= 600 then 'A4'
      when i <= 691 then 'A5'
      when i <= 815 then 'A6'
      when i <= 981 then 'A7'
      when i <= 1102 then 'A8'
      else 'A9'
    end,
    'category', 'Synthetic Category',
    'display_icon', '',
    'chapter', 'Synthetic Chapter',
    'section', 'Synthetic Section',
    'title', 'Synthetic Title ' || i,
    'body', 'SYNTHETIC_MESSAGE_BODY_SENTINEL_9200 ' || i,
    'source_page', ((i - 1) % 14) + 1,
    'sort_order', i,
    'content_hash', md5('message-a-' || i) || md5('message-b-' || i)
  ) order by i
)
from generate_series(1, 1224) as generated(i);

insert into message_test_fixture (fixture_name, payload) values
  (
    'guides',
    jsonb_build_array(
      jsonb_build_object(
        'source_section_id', 'guide-01', 'title', 'Guide One',
        'body', 'Synthetic guide one', 'source_page', 1,
        'sort_order', 1, 'content_hash', repeat('a', 64)
      ),
      jsonb_build_object(
        'source_section_id', 'guide-02', 'title', 'Guide Two',
        'body', 'Synthetic guide two', 'source_page', 2,
        'sort_order', 2, 'content_hash', repeat('b', 64)
      )
    )
  ),
  (
    'rules',
    jsonb_build_array(
      jsonb_build_object(
        'rule_key', 'synthetic-manual-01',
        'trigger_type', 'manual_event',
        'conditions', jsonb_build_object('version', 1, 'event', 'synthetic'),
        'book_code', 'A1', 'chapter', 'Synthetic Chapter',
        'section', 'Synthetic Section', 'priority', 100,
        'reason_template', 'Synthetic reason'
      )
    )
  );

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '92000000-0000-4000-8000-000000000001',
    'role', 'authenticated'
  )::text,
  true
);
set local role authenticated;

select pg_temp.message_expect_rejected(
  $call$
    insert into public.message_script_import_runs (
      workspace_id, source_sha256, manifest_sha256, source_format, status,
      source_count, book_counts, validation_summary, expires_at
    ) values (
      '92000000-0000-4000-8000-000000000001', repeat('1', 64), repeat('2', 64),
      'sqlite-json-csv-a10-markdown', 'approved', 1224,
      '{}'::jsonb, '{"passed":true}'::jsonb, now() + interval '24 hours'
    )
  $call$,
  'owner forged an approved receipt through direct insert',
  'permission denied for table message_script_import_runs'
);

insert into message_test_state (state_name, state_id)
select 'main_run', public.create_message_script_import_preview(
  '92000000-0000-4000-8000-000000000001',
  repeat('1', 64), repeat('2', 64), 1224,
  '{"A1":211,"A2":152,"A3":108,"A4":129,"A5":91,"A6":124,"A7":166,"A8":121,"A9":122}'::jsonb,
  2, 1224, 0, 0, 0, 0, '{"passed":true}'::jsonb
);

select pg_temp.message_expect_rejected(
  format(
    $call$update public.message_script_import_runs set status = 'approved' where id = %L::uuid$call$,
    (select state_id from message_test_state where state_name = 'main_run')
  ),
  'owner forged approval through direct receipt update',
  'permission denied for table message_script_import_runs'
);

select pg_temp.message_assert(
  public.approve_message_script_import(
    '92000000-0000-4000-8000-000000000001',
    (select state_id from message_test_state where state_name = 'main_run'),
    repeat('2', 64)
  ) ->> 'status' = 'approved',
  'owner can approve a valid preview'
);

do $$
begin
  begin
    perform public.apply_message_script_import(
      '92000000-0000-4000-8000-000000000001',
      (select state_id from message_test_state where state_name = 'main_run'),
      repeat('3', 64),
      (select payload from message_test_fixture where fixture_name = 'messages'),
      (select payload from message_test_fixture where fixture_name = 'guides'),
      (select payload from message_test_fixture where fixture_name = 'rules')
    );
    raise exception 'ASSERTION FAILED: changed manifest hash was accepted';
  exception when others then
    if sqlerrm like 'ASSERTION FAILED:%' then raise; end if;
    if sqlerrm <> 'approved import receipt not found' then
      raise exception 'ASSERTION FAILED: unexpected changed-hash rejection: %', sqlerrm;
    end if;
  end;
end;
$$;

select pg_temp.message_assert(
  public.apply_message_script_import(
    '92000000-0000-4000-8000-000000000001',
    (select state_id from message_test_state where state_name = 'main_run'),
    repeat('2', 64),
    (select payload from message_test_fixture where fixture_name = 'messages'),
    (select payload from message_test_fixture where fixture_name = 'guides'),
    (select payload from message_test_fixture where fixture_name = 'rules')
  ) ->> 'status' = 'applied',
  'owner atomic apply succeeds'
);

insert into message_test_state (state_name, state_id)
select 'script', id
from public.message_scripts
where workspace_id = '92000000-0000-4000-8000-000000000001'
  and source_record_id = 'msg-0001';

select pg_temp.message_assert(
  (select count(*) from public.message_scripts
   where workspace_id = '92000000-0000-4000-8000-000000000001'
     and is_active and archived_at is null) = 1224,
  'owner reads 1224 imported messages'
);

select pg_temp.message_assert(
  public.set_message_script_favorite(
    '92000000-0000-4000-8000-000000000001',
    (select state_id from message_test_state where state_name = 'script'), true
  ) ->> 'isFavorite' = 'true',
  'owner can favorite a message'
);

select pg_temp.message_assert(
  (public.mark_message_script_used(
    '92000000-0000-4000-8000-000000000001',
    (select state_id from message_test_state where state_name = 'script')
  ) ->> 'useCount')::integer = 1,
  'owner can mark a message used'
);

select pg_temp.message_assert(
  exists (
    select 1 from public.message_script_user_state
    where workspace_id = '92000000-0000-4000-8000-000000000001'
      and user_id = '92000000-0000-4000-8000-000000000001'
      and is_favorite and use_count = 1 and last_used_at is not null
  ),
  'favorite and recent state belongs to auth.uid()'
);

insert into message_test_state (state_name, state_id)
select 'second_run', public.create_message_script_import_preview(
  '92000000-0000-4000-8000-000000000001',
  repeat('1', 64), repeat('2', 64), 1224,
  '{"A1":211,"A2":152,"A3":108,"A4":129,"A5":91,"A6":124,"A7":166,"A8":121,"A9":122}'::jsonb,
  2, 0, 0, 1224, 0, 0, '{"passed":true}'::jsonb
);

select public.approve_message_script_import(
  '92000000-0000-4000-8000-000000000001',
  (select state_id from message_test_state where state_name = 'second_run'), repeat('2', 64)
);
select public.apply_message_script_import(
  '92000000-0000-4000-8000-000000000001',
  (select state_id from message_test_state where state_name = 'second_run'), repeat('2', 64),
  (select payload from message_test_fixture where fixture_name = 'messages'),
  (select payload from message_test_fixture where fixture_name = 'guides'),
  (select payload from message_test_fixture where fixture_name = 'rules')
);

select pg_temp.message_assert(
  exists (
    select 1 from public.message_script_import_runs
    where id = (select state_id from message_test_state where state_name = 'second_run')
      and status = 'applied'
      and inserted_count = 0 and updated_count = 0 and unchanged_count = 1224
  ),
  'idempotent reapply persists 0 inserts, 0 updates, and 1224 unchanged'
);

insert into message_test_state (state_name, state_id)
select 'missing_run', public.create_message_script_import_preview(
  '92000000-0000-4000-8000-000000000001',
  repeat('4', 64), repeat('5', 64), 1223,
  '{"A1":211,"A2":152,"A3":108,"A4":129,"A5":91,"A6":124,"A7":166,"A8":121,"A9":121}'::jsonb,
  2, 0, 0, 1223, 0, 0, '{"passed":true}'::jsonb
);
select public.approve_message_script_import(
  '92000000-0000-4000-8000-000000000001',
  (select state_id from message_test_state where state_name = 'missing_run'), repeat('5', 64)
);

do $$
begin
  begin
    perform public.apply_message_script_import(
      '92000000-0000-4000-8000-000000000001',
      (select state_id from message_test_state where state_name = 'missing_run'), repeat('5', 64),
      (select payload - 1223 from message_test_fixture where fixture_name = 'messages'),
      (select payload from message_test_fixture where fixture_name = 'guides'),
      (select payload from message_test_fixture where fixture_name = 'rules')
    );
    raise exception 'ASSERTION FAILED: short message payload was accepted';
  exception when others then
    if sqlerrm like 'ASSERTION FAILED:%' then raise; end if;
    if sqlerrm <> 'message count mismatch' then
      raise exception 'ASSERTION FAILED: unexpected short-payload rejection: %', sqlerrm;
    end if;
  end;
end;
$$;

select pg_temp.message_assert(
  exists (
    select 1 from public.message_scripts
    where workspace_id = '92000000-0000-4000-8000-000000000001'
      and source_record_id = 'msg-1224' and is_active and archived_at is null
  ),
  'source absence never deletes the existing CRM row'
);

insert into message_test_state (state_name, state_id)
select 'expired_run', public.create_message_script_import_preview(
  '92000000-0000-4000-8000-000000000001',
  repeat('6', 64), repeat('7', 64), 1224,
  '{"A1":211,"A2":152,"A3":108,"A4":129,"A5":91,"A6":124,"A7":166,"A8":121,"A9":122}'::jsonb,
  2, 0, 0, 1224, 0, 0, '{"passed":true}'::jsonb
);
reset role;
update public.message_script_import_runs
set expires_at = now() - interval '1 second'
where id = (select state_id from message_test_state where state_name = 'expired_run');
set local role authenticated;

do $$
begin
  begin
    perform public.approve_message_script_import(
      '92000000-0000-4000-8000-000000000001',
      (select state_id from message_test_state where state_name = 'expired_run'), repeat('7', 64)
    );
    raise exception 'ASSERTION FAILED: expired receipt was approved';
  exception when others then
    if sqlerrm like 'ASSERTION FAILED:%' then raise; end if;
    if sqlerrm <> 'approvable import receipt not found' then
      raise exception 'ASSERTION FAILED: unexpected expired-receipt rejection: %', sqlerrm;
    end if;
  end;
end;
$$;

select pg_temp.message_expect_all_rpc_rejected(
  '92000000-0000-4000-8000-000000000002',
  'owner forged-workspace',
  'not authorized'
);

insert into message_test_state (state_name, state_id)
select 'preview_only_run', public.create_message_script_import_preview(
  '92000000-0000-4000-8000-000000000001',
  repeat('8', 64), repeat('9', 64), 1224,
  '{"A1":211,"A2":152,"A3":108,"A4":129,"A5":91,"A6":124,"A7":166,"A8":121,"A9":122}'::jsonb,
  2, 0, 0, 1224, 0, 0, '{"passed":true}'::jsonb
);

do $$
begin
  begin
    perform public.fail_message_script_import(
      '92000000-0000-4000-8000-000000000001',
      (select state_id from message_test_state where state_name = 'preview_only_run'),
      'atomic_apply_failed'
    );
    raise exception 'ASSERTION FAILED: preview-only receipt was failed directly';
  exception when others then
    if sqlerrm like 'ASSERTION FAILED:%' then raise; end if;
    if sqlerrm <> 'failable import receipt not found' then
      raise exception 'ASSERTION FAILED: unexpected preview-only fail rejection: %', sqlerrm;
    end if;
  end;
end;
$$;

select pg_temp.message_assert(
  exists (
    select 1 from public.message_script_import_runs
    where id = (select state_id from message_test_state where state_name = 'preview_only_run')
      and status = 'previewed' and error_summary is null
  ),
  'fail RPC accepts only an approved receipt after apply rollback'
);

insert into message_test_state (state_name, state_id)
select 'invalid_guide_run', public.create_message_script_import_preview(
  '92000000-0000-4000-8000-000000000001',
  repeat('a', 64), repeat('b', 64), 1224,
  '{"A1":211,"A2":152,"A3":108,"A4":129,"A5":91,"A6":124,"A7":166,"A8":121,"A9":122}'::jsonb,
  2, 0, 0, 1224, 0, 0, '{"passed":true}'::jsonb
);
select public.approve_message_script_import(
  '92000000-0000-4000-8000-000000000001',
  (select state_id from message_test_state where state_name = 'invalid_guide_run'), repeat('b', 64)
);

do $$
begin
  begin
    perform public.apply_message_script_import(
      '92000000-0000-4000-8000-000000000001',
      (select state_id from message_test_state where state_name = 'invalid_guide_run'), repeat('b', 64),
      (select jsonb_set(
        jsonb_set(payload, '{0,body}', to_jsonb('ROLLBACK_MUTATED_BODY'::text)),
        '{0,content_hash}',
        to_jsonb(repeat('c', 64))
      ) from message_test_fixture where fixture_name = 'messages'),
      (select jsonb_set(payload, '{0,source_page}', '15'::jsonb)
       from message_test_fixture where fixture_name = 'guides'),
      (select jsonb_set(
        payload,
        '{0,reason_template}',
        to_jsonb('ROLLBACK_MUTATED_REASON'::text)
      ) from message_test_fixture where fixture_name = 'rules')
    );
    raise exception 'ASSERTION FAILED: invalid guide row was accepted';
  exception when others then
    if sqlerrm like 'ASSERTION FAILED:%' then raise; end if;
  end;
end;
$$;

select pg_temp.message_assert(
  (select count(*) from public.message_library_guides
   where workspace_id = '92000000-0000-4000-8000-000000000001' and is_active) = 2
  and exists (
    select 1 from public.message_scripts
    where workspace_id = '92000000-0000-4000-8000-000000000001'
      and source_record_id = 'msg-0001'
      and body = 'SYNTHETIC_MESSAGE_BODY_SENTINEL_9200 1'
      and content_hash = md5('message-a-1') || md5('message-b-1')
  )
  and exists (
    select 1 from public.message_script_recommendation_rules
    where workspace_id = '92000000-0000-4000-8000-000000000001'
      and source_reference = 'A10'
      and rule_key = 'synthetic-manual-01'
      and reason_template = 'Synthetic reason'
      and not is_active
  )
  and exists (
    select 1 from public.message_script_import_runs
    where id = (select state_id from message_test_state where state_name = 'invalid_guide_run')
      and status = 'approved'
  ),
  'invalid guide apply rolls back messages, guides, rules, and receipt state'
);

select public.fail_message_script_import(
  '92000000-0000-4000-8000-000000000001',
  (select state_id from message_test_state where state_name = 'invalid_guide_run'),
  'atomic_apply_failed'
);
select pg_temp.message_assert(
  exists (
    select 1 from public.message_script_import_runs
    where id = (select state_id from message_test_state where state_name = 'invalid_guide_run')
      and status = 'failed' and error_summary = 'atomic_apply_failed'
  ),
  'separate sanitized failure receipt persists after apply rollback'
);

reset role;

select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', '92000000-0000-4000-8000-000000000002', 'role', 'authenticated')::text,
  true
);
set local role authenticated;
select pg_temp.message_assert(
  (select count(*) from public.message_scripts
   where workspace_id = '92000000-0000-4000-8000-000000000001') = 0,
  'advisor cannot read owner message rows'
);
select pg_temp.message_expect_all_rpc_rejected(
  '92000000-0000-4000-8000-000000000001',
  'advisor non-owner',
  'not authorized'
);
reset role;

select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', '92000000-0000-4000-8000-000000000003', 'role', 'authenticated')::text,
  true
);
set local role authenticated;
select pg_temp.message_assert(
  (select count(*) from public.message_scripts
   where workspace_id = '92000000-0000-4000-8000-000000000001') = 0,
  'read-only member cannot read owner message rows'
);
select pg_temp.message_expect_all_rpc_rejected(
  '92000000-0000-4000-8000-000000000001',
  'read-only non-owner',
  'not authorized'
);
reset role;

select set_config(
  'request.jwt.claims',
  jsonb_build_object('sub', '92000000-0000-4000-8000-000000000004', 'role', 'authenticated')::text,
  true
);
set local role authenticated;
select pg_temp.message_assert(
  (select count(*) from public.message_scripts
   where workspace_id = '92000000-0000-4000-8000-000000000001') = 0,
  'other-workspace owner cannot read owner message rows'
);
select pg_temp.message_expect_all_rpc_rejected(
  '92000000-0000-4000-8000-000000000001',
  'other-workspace owner',
  'not authorized'
);
reset role;

select set_config(
  'request.jwt.claims',
  jsonb_build_object('role', 'anon')::text,
  true
);
set local role anon;
select pg_temp.message_expect_all_rpc_rejected(
  '92000000-0000-4000-8000-000000000001',
  'anonymous caller',
  'permission denied for function %'
);
reset role;

select pg_temp.message_assert(
  not exists (
    select 1
    from public.audit_logs
    where workspace_id = '92000000-0000-4000-8000-000000000001'
      and masked_summary like '%SYNTHETIC_MESSAGE_BODY_SENTINEL_9200%'
  ),
  'row audit never stores synthetic message bodies in masked_summary'
);

do $$ begin raise notice 'MESSAGE LIBRARY SECURITY MATRIX PASSED'; end $$;
rollback;
