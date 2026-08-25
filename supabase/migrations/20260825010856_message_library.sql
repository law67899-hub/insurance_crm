begin;

create table public.message_scripts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  source_system text not null check (source_system = 'insurance_message_library_v1'),
  source_record_id text not null check (source_record_id ~ '^msg-[0-9]{4}$'),
  source_book_code text not null check (source_book_code in ('A1','A2','A3','A4','A5','A6','A7','A8','A9')),
  category text not null check (btrim(category) <> ''),
  display_icon text not null default '',
  chapter text not null check (btrim(chapter) <> ''),
  section text not null check (btrim(section) <> ''),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  source_page integer not null check (source_page > 0),
  sort_order integer not null check (sort_order > 0),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (workspace_id, source_system, source_record_id),
  unique (id, workspace_id)
);

create table public.message_script_user_state (
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  message_script_id uuid not null,
  is_favorite boolean not null default false,
  last_used_at timestamptz,
  use_count integer not null default 0 check (use_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id, message_script_id),
  foreign key (message_script_id, workspace_id)
    references public.message_scripts(id, workspace_id) on delete cascade
);

create table public.message_script_import_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  source_format text not null check (source_format = 'sqlite-json-csv-a10-markdown'),
  status text not null check (status in ('previewed','approved','applied','failed')),
  source_count integer not null check (source_count >= 0),
  inserted_count integer not null default 0 check (inserted_count >= 0),
  updated_count integer not null default 0 check (updated_count >= 0),
  unchanged_count integer not null default 0 check (unchanged_count >= 0),
  rejected_count integer not null default 0 check (rejected_count >= 0),
  warning_count integer not null default 0 check (warning_count >= 0),
  book_counts jsonb not null,
  guide_section_count integer not null default 0 check (guide_section_count >= 0),
  validation_summary jsonb not null,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  applied_by uuid references auth.users(id),
  applied_at timestamptz,
  error_summary text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.message_library_guides (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  guide_code text not null check (guide_code = 'A10'),
  source_section_id text not null,
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  source_page integer not null check (source_page between 1 and 14),
  sort_order integer not null check (sort_order > 0),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, guide_code, source_section_id)
);

create table public.message_script_recommendation_rules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  source_reference text not null,
  rule_key text not null,
  trigger_type text not null check (trigger_type in ('client','reminder','schedule','claim','organization','manual_event')),
  conditions jsonb not null default '{"version":1}'::jsonb,
  book_code text not null check (book_code in ('A1','A2','A3','A4','A5','A6','A7','A8','A9')),
  chapter text,
  section text,
  priority integer not null default 100,
  reason_template text not null check (btrim(reason_template) <> ''),
  is_active boolean not null default false,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, source_reference, rule_key)
);

create index message_scripts_filter_idx
  on public.message_scripts(workspace_id, source_book_code, chapter, section, is_active, sort_order);
create index message_scripts_search_idx
  on public.message_scripts using gin
  (to_tsvector('simple', title || ' ' || body || ' ' || category || ' ' || chapter || ' ' || section));
create index message_user_recent_idx
  on public.message_script_user_state(workspace_id, user_id, last_used_at desc);
create index message_import_created_idx
  on public.message_script_import_runs(workspace_id, created_at desc);
create index message_guides_order_idx
  on public.message_library_guides(workspace_id, guide_code, sort_order);
create index message_rules_match_idx
  on public.message_script_recommendation_rules(workspace_id, trigger_type, is_active, priority);

alter table public.message_scripts enable row level security;
alter table public.message_scripts force row level security;
alter table public.message_script_user_state enable row level security;
alter table public.message_script_user_state force row level security;
alter table public.message_script_import_runs enable row level security;
alter table public.message_script_import_runs force row level security;
alter table public.message_library_guides enable row level security;
alter table public.message_library_guides force row level security;
alter table public.message_script_recommendation_rules enable row level security;
alter table public.message_script_recommendation_rules force row level security;

create policy message_scripts_select_owner
on public.message_scripts for select to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_scripts_insert_owner
on public.message_scripts for insert to authenticated
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_scripts_update_owner
on public.message_scripts for update to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])))
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_script_user_state_select_owner
on public.message_script_user_state for select to authenticated
using (
  user_id = (select auth.uid())
  and (select public.has_workspace_role(workspace_id, array['owner']::public.app_role[]))
);

create policy message_script_user_state_insert_owner
on public.message_script_user_state for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select public.has_workspace_role(workspace_id, array['owner']::public.app_role[]))
);

create policy message_script_user_state_update_owner
on public.message_script_user_state for update to authenticated
using (
  user_id = (select auth.uid())
  and (select public.has_workspace_role(workspace_id, array['owner']::public.app_role[]))
)
with check (
  user_id = (select auth.uid())
  and (select public.has_workspace_role(workspace_id, array['owner']::public.app_role[]))
);

create policy message_script_import_runs_select_owner
on public.message_script_import_runs for select to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_library_guides_select_owner
on public.message_library_guides for select to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_library_guides_insert_owner
on public.message_library_guides for insert to authenticated
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_library_guides_update_owner
on public.message_library_guides for update to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])))
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_script_recommendation_rules_select_owner
on public.message_script_recommendation_rules for select to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_script_recommendation_rules_insert_owner
on public.message_script_recommendation_rules for insert to authenticated
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create policy message_script_recommendation_rules_update_owner
on public.message_script_recommendation_rules for update to authenticated
using ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])))
with check ((select public.has_workspace_role(workspace_id, array['owner']::public.app_role[])));

create trigger message_scripts_workspace_immutable
before update on public.message_scripts
for each row execute function public.guard_workspace_id();

create trigger message_scripts_set_updated_at
before update on public.message_scripts
for each row execute function public.set_updated_at();

create trigger message_scripts_write_audit
after insert or update or delete on public.message_scripts
for each row execute function public.write_row_audit();

create trigger message_script_user_state_workspace_immutable
before update on public.message_script_user_state
for each row execute function public.guard_workspace_id();

create trigger message_script_user_state_set_updated_at
before update on public.message_script_user_state
for each row execute function public.set_updated_at();

create trigger message_script_user_state_write_audit
after insert or update or delete on public.message_script_user_state
for each row execute function public.write_row_audit();

create trigger message_script_import_runs_workspace_immutable
before update on public.message_script_import_runs
for each row execute function public.guard_workspace_id();

create trigger message_script_import_runs_set_updated_at
before update on public.message_script_import_runs
for each row execute function public.set_updated_at();

create trigger message_script_import_runs_write_audit
after insert or update or delete on public.message_script_import_runs
for each row execute function public.write_row_audit();

create trigger message_library_guides_workspace_immutable
before update on public.message_library_guides
for each row execute function public.guard_workspace_id();

create trigger message_library_guides_set_updated_at
before update on public.message_library_guides
for each row execute function public.set_updated_at();

create trigger message_library_guides_write_audit
after insert or update or delete on public.message_library_guides
for each row execute function public.write_row_audit();

create trigger message_script_recommendation_rules_workspace_immutable
before update on public.message_script_recommendation_rules
for each row execute function public.guard_workspace_id();

create trigger message_script_recommendation_rules_set_updated_at
before update on public.message_script_recommendation_rules
for each row execute function public.set_updated_at();

create trigger message_script_recommendation_rules_write_audit
after insert or update or delete on public.message_script_recommendation_rules
for each row execute function public.write_row_audit();

revoke all on public.message_scripts from public, anon;
revoke all on public.message_script_user_state from public, anon;
revoke all on public.message_script_import_runs from public, anon;
revoke all on public.message_library_guides from public, anon;
revoke all on public.message_script_recommendation_rules from public, anon;
grant select, insert, update on public.message_scripts to authenticated;
grant select, insert, update on public.message_script_user_state to authenticated;
grant select on public.message_script_import_runs to authenticated;
grant select, insert, update on public.message_library_guides to authenticated;
grant select, insert, update on public.message_script_recommendation_rules to authenticated;
revoke delete on public.message_scripts from authenticated;
revoke delete on public.message_script_user_state from authenticated;
revoke insert, update, delete on public.message_script_import_runs from authenticated;
revoke delete on public.message_library_guides from authenticated;
revoke delete on public.message_script_recommendation_rules from authenticated;

create or replace function public.create_message_script_import_preview(
  p_workspace_id uuid,
  p_source_sha256 text,
  p_manifest_sha256 text,
  p_source_count integer,
  p_book_counts jsonb,
  p_guide_section_count integer,
  p_inserted_count integer,
  p_updated_count integer,
  p_unchanged_count integer,
  p_rejected_count integer,
  p_warning_count integer,
  p_validation_summary jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  new_import_run_id uuid;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  insert into public.message_script_import_runs (
    workspace_id, source_sha256, manifest_sha256, source_format, status,
    source_count, inserted_count, updated_count, unchanged_count,
    rejected_count, warning_count, book_counts, guide_section_count,
    validation_summary, expires_at
  )
  values (
    p_workspace_id, p_source_sha256, p_manifest_sha256,
    'sqlite-json-csv-a10-markdown', 'previewed',
    p_source_count, p_inserted_count, p_updated_count, p_unchanged_count,
    p_rejected_count, p_warning_count, p_book_counts, p_guide_section_count,
    p_validation_summary, now() + interval '24 hours'
  )
  returning id into new_import_run_id;

  return new_import_run_id;
end;
$$;

create or replace function public.approve_message_script_import(
  p_workspace_id uuid,
  p_import_run_id uuid,
  p_manifest_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  affected_rows integer;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  update public.message_script_import_runs
  set status = 'approved',
      approved_by = current_user_id,
      approved_at = now(),
      updated_at = now()
  where id = p_import_run_id
    and workspace_id = p_workspace_id
    and manifest_sha256 = p_manifest_sha256
    and status = 'previewed'
    and rejected_count = 0
    and validation_summary ->> 'passed' = 'true'
    and expires_at > now();

  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'approvable import receipt not found';
  end if;

  return jsonb_build_object('status', 'approved', 'importRunId', p_import_run_id);
end;
$$;

create or replace function public.apply_message_script_import(
  p_workspace_id uuid,
  p_import_run_id uuid,
  p_manifest_sha256 text,
  p_messages jsonb,
  p_guides jsonb,
  p_rule_candidates jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  approved_run public.message_script_import_runs;
  inserted_before integer;
  updated_before integer;
  unchanged_before integer;
  active_after integer;
  guide_after integer;
  rule_after integer;
  source_book_counts jsonb;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  select * into approved_run
  from public.message_script_import_runs
  where id = p_import_run_id
    and workspace_id = p_workspace_id
    and status = 'approved'
    and manifest_sha256 = p_manifest_sha256
    and expires_at > now()
  for update;
  if not found then
    raise exception 'approved import receipt not found';
  end if;

  if jsonb_array_length(p_messages) <> 1224 then
    raise exception 'message count mismatch';
  end if;

  select jsonb_object_agg(source_book_code, message_count order by source_book_code)
  into source_book_counts
  from (
    select source_book_code, count(*)::integer as message_count
    from jsonb_to_recordset(p_messages) as source(source_book_code text)
    group by source_book_code
  ) grouped;

  if source_book_counts is distinct from approved_run.book_counts then
    raise exception 'book count mismatch';
  end if;

  select
    (count(*) filter (where current.id is null))::integer,
    (count(*) filter (
      where current.id is not null
        and (
          current.content_hash is distinct from source.content_hash
          or not current.is_active
          or current.archived_at is not null
        )
    ))::integer,
    (count(*) filter (
      where current.id is not null
        and current.content_hash = source.content_hash
        and current.is_active
        and current.archived_at is null
    ))::integer
  into inserted_before, updated_before, unchanged_before
  from jsonb_to_recordset(p_messages) as source(
    source_record_id text, source_book_code text, category text,
    display_icon text, chapter text, section text, title text, body text,
    source_page integer, sort_order integer, content_hash text
  )
  left join public.message_scripts current
    on current.workspace_id = p_workspace_id
   and current.source_system = 'insurance_message_library_v1'
   and current.source_record_id = source.source_record_id;

  insert into public.message_scripts (
    workspace_id, source_system, source_record_id, source_book_code,
    category, display_icon, chapter, section, title, body,
    source_page, sort_order, content_hash, is_active
  )
  select p_workspace_id, 'insurance_message_library_v1',
    source_record_id, source_book_code, category, display_icon,
    chapter, section, title, body, source_page, sort_order, content_hash, true
  from jsonb_to_recordset(p_messages) as source(
    source_record_id text, source_book_code text, category text,
    display_icon text, chapter text, section text, title text, body text,
    source_page integer, sort_order integer, content_hash text
  )
  on conflict (workspace_id, source_system, source_record_id) do update set
    source_book_code = excluded.source_book_code,
    category = excluded.category,
    display_icon = excluded.display_icon,
    chapter = excluded.chapter,
    section = excluded.section,
    title = excluded.title,
    body = excluded.body,
    source_page = excluded.source_page,
    sort_order = excluded.sort_order,
    content_hash = excluded.content_hash,
    is_active = true,
    archived_at = null
  where public.message_scripts.content_hash is distinct from excluded.content_hash
     or not public.message_scripts.is_active
     or public.message_scripts.archived_at is not null;

  update public.message_library_guides existing
  set is_active = false, updated_at = now()
  where existing.workspace_id = p_workspace_id
    and existing.guide_code = 'A10'
    and not exists (
      select 1
      from jsonb_to_recordset(p_guides) as incoming(source_section_id text)
      where incoming.source_section_id = existing.source_section_id
    );

  insert into public.message_library_guides (
    workspace_id, guide_code, source_section_id, title, body,
    source_page, sort_order, content_hash, is_active
  )
  select p_workspace_id, 'A10', source_section_id, title, body,
    source_page, sort_order, content_hash, true
  from jsonb_to_recordset(p_guides) as guide(
    source_section_id text, title text, body text,
    source_page integer, sort_order integer, content_hash text
  )
  on conflict (workspace_id, guide_code, source_section_id) do update set
    title = excluded.title, body = excluded.body,
    source_page = excluded.source_page, sort_order = excluded.sort_order,
    content_hash = excluded.content_hash, is_active = true
  where public.message_library_guides.content_hash is distinct from excluded.content_hash
     or not public.message_library_guides.is_active;

  update public.message_script_recommendation_rules existing
  set is_active = false,
      reviewed_by = null,
      reviewed_at = null,
      updated_at = now()
  where existing.workspace_id = p_workspace_id
    and existing.source_reference = 'A10'
    and not exists (
      select 1
      from jsonb_to_recordset(p_rule_candidates) as incoming(rule_key text)
      where incoming.rule_key = existing.rule_key
    );

  insert into public.message_script_recommendation_rules (
    workspace_id, source_reference, rule_key, trigger_type, conditions,
    book_code, chapter, section, priority, reason_template, is_active
  )
  select p_workspace_id, 'A10', rule_key, trigger_type, conditions,
    book_code, chapter, section, priority, reason_template, false
  from jsonb_to_recordset(p_rule_candidates) as rule(
    rule_key text, trigger_type text, conditions jsonb, book_code text,
    chapter text, section text, priority integer, reason_template text
  )
  on conflict (workspace_id, source_reference, rule_key) do update set
    trigger_type = excluded.trigger_type,
    conditions = excluded.conditions,
    book_code = excluded.book_code,
    chapter = excluded.chapter,
    section = excluded.section,
    priority = excluded.priority,
    reason_template = excluded.reason_template,
    is_active = false,
    reviewed_by = null,
    reviewed_at = null
  where public.message_script_recommendation_rules.trigger_type is distinct from excluded.trigger_type
     or public.message_script_recommendation_rules.conditions is distinct from excluded.conditions
     or public.message_script_recommendation_rules.book_code is distinct from excluded.book_code
     or public.message_script_recommendation_rules.chapter is distinct from excluded.chapter
     or public.message_script_recommendation_rules.section is distinct from excluded.section
     or public.message_script_recommendation_rules.priority is distinct from excluded.priority
     or public.message_script_recommendation_rules.reason_template is distinct from excluded.reason_template;

  select count(*)::integer into active_after
  from public.message_scripts
  where workspace_id = p_workspace_id
    and source_system = 'insurance_message_library_v1'
    and is_active and archived_at is null;
  if active_after <> 1224 then
    raise exception 'message readback mismatch';
  end if;

  select count(*)::integer into guide_after
  from public.message_library_guides
  where workspace_id = p_workspace_id and guide_code = 'A10' and is_active;
  if guide_after <> approved_run.guide_section_count then
    raise exception 'guide readback mismatch';
  end if;

  select count(*)::integer into rule_after
  from public.message_script_recommendation_rules existing
  where existing.workspace_id = p_workspace_id
    and existing.source_reference = 'A10'
    and exists (
      select 1
      from jsonb_to_recordset(p_rule_candidates) as incoming(rule_key text)
      where incoming.rule_key = existing.rule_key
    );
  if rule_after <> jsonb_array_length(p_rule_candidates) then
    raise exception 'rule readback mismatch';
  end if;

  update public.message_script_import_runs
  set status = 'applied', applied_by = current_user_id,
      applied_at = now(),
      inserted_count = inserted_before,
      updated_count = updated_before,
      unchanged_count = unchanged_before,
      updated_at = now()
  where id = p_import_run_id and workspace_id = p_workspace_id;

  return jsonb_build_object(
    'status','applied',
    'messageCount',1224,
    'guideCount',guide_after,
    'ruleCandidateCount',rule_after
  );
end;
$$;

create or replace function public.fail_message_script_import(
  p_workspace_id uuid,
  p_import_run_id uuid,
  p_error_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  affected_rows integer;
  sanitized_error_code text := case
    when p_error_code in ('atomic_apply_failed') then p_error_code
    else 'atomic_apply_failed'
  end;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  update public.message_script_import_runs
  set status = 'failed',
      error_summary = sanitized_error_code,
      updated_at = now()
  where id = p_import_run_id
    and workspace_id = p_workspace_id
    and status = 'approved';

  get diagnostics affected_rows = row_count;
  if affected_rows <> 1 then
    raise exception 'failable import receipt not found';
  end if;

  return jsonb_build_object('status', 'failed', 'errorCode', sanitized_error_code);
end;
$$;

create or replace function public.set_message_script_favorite(
  p_workspace_id uuid,
  p_message_script_id uuid,
  p_is_favorite boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  if not exists (
    select 1
    from public.message_scripts
    where id = p_message_script_id
      and workspace_id = p_workspace_id
      and is_active
      and archived_at is null
  ) then
    raise exception 'message script not found';
  end if;

  insert into public.message_script_user_state (
    workspace_id, user_id, message_script_id, is_favorite
  )
  values (p_workspace_id, current_user_id, p_message_script_id, p_is_favorite)
  on conflict (workspace_id, user_id, message_script_id) do update set
    is_favorite = excluded.is_favorite;

  return jsonb_build_object('status', 'ok', 'isFavorite', p_is_favorite);
end;
$$;

create or replace function public.mark_message_script_used(
  p_workspace_id uuid,
  p_message_script_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  new_use_count integer;
begin
  if current_user_id is null or not (select public.has_workspace_role(
    p_workspace_id, array['owner']::public.app_role[]
  )) then
    raise exception 'not authorized';
  end if;

  if not exists (
    select 1
    from public.message_scripts
    where id = p_message_script_id
      and workspace_id = p_workspace_id
      and is_active
      and archived_at is null
  ) then
    raise exception 'message script not found';
  end if;

  insert into public.message_script_user_state (
    workspace_id, user_id, message_script_id, last_used_at, use_count
  )
  values (p_workspace_id, current_user_id, p_message_script_id, now(), 1)
  on conflict (workspace_id, user_id, message_script_id) do update set
    last_used_at = now(),
    use_count = public.message_script_user_state.use_count + 1
  returning use_count into new_use_count;

  return jsonb_build_object('status', 'ok', 'useCount', new_use_count);
end;
$$;

revoke all on function public.create_message_script_import_preview(uuid,text,text,integer,jsonb,integer,integer,integer,integer,integer,integer,jsonb) from public, anon;
revoke all on function public.approve_message_script_import(uuid,uuid,text) from public, anon;
revoke all on function public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb) from public, anon;
revoke all on function public.fail_message_script_import(uuid,uuid,text) from public, anon;
revoke all on function public.set_message_script_favorite(uuid,uuid,boolean) from public, anon;
revoke all on function public.mark_message_script_used(uuid,uuid) from public, anon;
grant execute on function public.create_message_script_import_preview(uuid,text,text,integer,jsonb,integer,integer,integer,integer,integer,integer,jsonb) to authenticated;
grant execute on function public.approve_message_script_import(uuid,uuid,text) to authenticated;
grant execute on function public.apply_message_script_import(uuid,uuid,text,jsonb,jsonb,jsonb) to authenticated;
grant execute on function public.fail_message_script_import(uuid,uuid,text) to authenticated;
grant execute on function public.set_message_script_favorite(uuid,uuid,boolean) to authenticated;
grant execute on function public.mark_message_script_used(uuid,uuid) to authenticated;

commit;
