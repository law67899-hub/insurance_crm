-- Client 360 profile, multi-asset inventory, and visit interaction details.
-- Additive only: no legacy rows are imported by this migration.

begin;

-- ---------------------------------------------------------------------------
-- 1. Profile fields that belong to the client record.
-- ---------------------------------------------------------------------------

alter table public.clients
  add column job_title text,
  add column job_content text,
  add column military_status text,
  add constraint clients_military_status_valid check (
    military_status is null
    or military_status in ('served', 'exempt', 'deferred', 'not_applicable', 'unknown')
  );

-- Age is intentionally derived from birth_date in the API/UI. Storing age
-- would become stale on the client's birthday.

alter table public.client_financial_profiles
  add column annual_work_income numeric(18, 2),
  add column annual_other_income numeric(18, 2),
  add column financial_assets_total numeric(18, 2) not null default 0,
  add column stock_value numeric(18, 2),
  add column time_deposit_value numeric(18, 2),
  add column real_estate_total numeric(18, 2) not null default 0,
  add column personal_total_assets numeric(18, 2) not null default 0,
  add column household_annual_income numeric(18, 2),
  add column household_total_assets numeric(18, 2),
  add column banking_summary_ciphertext text,
  add column banking_summary_hash text,
  add constraint client_financial_profiles_nonnegative_amounts check (
    coalesce(annual_work_income, 0) >= 0
    and coalesce(annual_other_income, 0) >= 0
    and coalesce(financial_assets_total, 0) >= 0
    and coalesce(stock_value, 0) >= 0
    and coalesce(time_deposit_value, 0) >= 0
    and coalesce(real_estate_total, 0) >= 0
    and coalesce(personal_total_assets, 0) >= 0
    and coalesce(household_annual_income, 0) >= 0
    and coalesce(household_total_assets, 0) >= 0
  ),
  add constraint client_financial_profiles_banking_ciphertext_envelope check (
    banking_summary_ciphertext is null
    or banking_summary_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint client_financial_profiles_banking_hash_keyed check (
    banking_summary_hash is null
    or banking_summary_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  );

-- ---------------------------------------------------------------------------
-- 2. Multi-value financial and real-estate assets.
-- ---------------------------------------------------------------------------

create type public.client_asset_kind as enum ('financial', 'real_estate');
create type public.client_asset_type as enum (
  'stock', 'time_deposit', 'fund', 'bond', 'cash',
  'house', 'land', 'parking', 'other'
);

create table public.client_financial_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  asset_kind public.client_asset_kind not null,
  asset_type public.client_asset_type not null,
  asset_name text,
  institution_name_ciphertext text,
  institution_name_hash text,
  estimated_value numeric(18, 2) not null default 0,
  ownership_share numeric(7, 4) not null default 100,
  address_ciphertext text,
  address_hash text,
  loan_amount numeric(18, 2),
  loan_institution_ciphertext text,
  loan_institution_hash text,
  loan_interest_rate numeric(7, 4),
  loan_term_months integer,
  monthly_payment numeric(18, 2),
  currency char(3) not null default 'TWD',
  valuation_date date,
  notes_ciphertext text,
  notes_hash text,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint client_financial_assets_amounts_nonnegative check (
    estimated_value >= 0
    and coalesce(loan_amount, 0) >= 0
    and coalesce(monthly_payment, 0) >= 0
  ),
  constraint client_financial_assets_share_valid check (
    ownership_share > 0 and ownership_share <= 100
  ),
  constraint client_financial_assets_interest_valid check (
    loan_interest_rate is null or (loan_interest_rate >= 0 and loan_interest_rate <= 100)
  ),
  constraint client_financial_assets_term_valid check (
    loan_term_months is null or loan_term_months > 0
  ),
  constraint client_financial_assets_kind_type_valid check (
    (asset_kind = 'financial' and asset_type in ('stock', 'time_deposit', 'fund', 'bond', 'cash', 'other'))
    or (asset_kind = 'real_estate' and asset_type in ('house', 'land', 'parking', 'other'))
  ),
  constraint client_financial_assets_ciphertext_envelopes check (
    (institution_name_ciphertext is null or institution_name_ciphertext ~ '^enc:v[0-9]+:')
    and (address_ciphertext is null or address_ciphertext ~ '^enc:v[0-9]+:')
    and (loan_institution_ciphertext is null or loan_institution_ciphertext ~ '^enc:v[0-9]+:')
    and (notes_ciphertext is null or notes_ciphertext ~ '^enc:v[0-9]+:')
  ),
  constraint client_financial_assets_hashes_keyed check (
    (institution_name_hash is null or institution_name_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (address_hash is null or address_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (loan_institution_hash is null or loan_institution_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (notes_hash is null or notes_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
  )
);

alter table public.client_financial_assets
  add constraint client_financial_assets_id_workspace_unique unique (id, workspace_id),
  add constraint client_financial_assets_client_same_workspace
    foreign key (client_id, workspace_id)
    references public.clients(id, workspace_id) not valid;

create index client_financial_assets_workspace_client_idx
  on public.client_financial_assets(workspace_id, client_id, asset_kind, deleted_at);
create index client_financial_assets_workspace_valuation_idx
  on public.client_financial_assets(workspace_id, valuation_date desc);

-- Keep the summary totals usable for overview cards while preserving every
-- underlying asset row for audit and advisor review.
create or replace function public.refresh_client_financial_asset_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_client_id uuid;
  target_workspace_id uuid;
  financial_total numeric(18, 2);
  real_estate_total_value numeric(18, 2);
begin
  target_client_id := case when tg_op = 'DELETE' then old.client_id else new.client_id end;
  target_workspace_id := case when tg_op = 'DELETE' then old.workspace_id else new.workspace_id end;

  select
    coalesce(sum(case when asset_kind = 'financial' then estimated_value else 0 end), 0),
    coalesce(sum(case when asset_kind = 'real_estate' then estimated_value else 0 end), 0)
  into financial_total, real_estate_total_value
  from public.client_financial_assets
  where workspace_id = target_workspace_id
    and client_id = target_client_id
    and deleted_at is null;

  insert into public.client_financial_profiles (
    client_id, workspace_id, financial_assets_total,
    real_estate_total, personal_total_assets, updated_at
  ) values (
    target_client_id, target_workspace_id, financial_total,
    real_estate_total_value, financial_total + real_estate_total_value,
    statement_timestamp()
  )
  on conflict (client_id) do update
    set financial_assets_total = excluded.financial_assets_total,
        real_estate_total = excluded.real_estate_total,
        personal_total_assets = excluded.personal_total_assets,
        updated_at = excluded.updated_at;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.refresh_client_financial_asset_totals() from public, anon, authenticated;

create trigger client_financial_assets_refresh_totals
after insert or update or delete on public.client_financial_assets
for each row execute function public.refresh_client_financial_asset_totals();

-- ---------------------------------------------------------------------------
-- 3. Visit details: interactions remain the canonical timeline row.
-- ---------------------------------------------------------------------------

create type public.visit_location_kind as enum (
  'advisor_office', 'client_home', 'client_company', 'online', 'public_place', 'other'
);

create table public.interaction_visit_details (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  interaction_id uuid not null references public.interactions(id) on delete cascade,
  location_kind public.visit_location_kind not null,
  location_ciphertext text,
  location_hash text,
  attendee_names_ciphertext text,
  attendee_names_hash text,
  purpose text not null,
  key_needs_ciphertext text,
  key_needs_hash text,
  recommendation_ciphertext text,
  recommendation_hash text,
  decision_ciphertext text,
  decision_hash text,
  consent_confirmed boolean not null default false,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (interaction_id),
  constraint interaction_visit_details_id_workspace_unique unique (id, workspace_id),
  constraint interaction_visit_details_interaction_same_workspace
    foreign key (interaction_id, workspace_id)
    references public.interactions(id, workspace_id) not valid,
  constraint interaction_visit_details_ciphertext_envelopes check (
    (location_ciphertext is null or location_ciphertext ~ '^enc:v[0-9]+:')
    and (attendee_names_ciphertext is null or attendee_names_ciphertext ~ '^enc:v[0-9]+:')
    and (key_needs_ciphertext is null or key_needs_ciphertext ~ '^enc:v[0-9]+:')
    and (recommendation_ciphertext is null or recommendation_ciphertext ~ '^enc:v[0-9]+:')
    and (decision_ciphertext is null or decision_ciphertext ~ '^enc:v[0-9]+:')
  ),
  constraint interaction_visit_details_hashes_keyed check (
    (location_hash is null or location_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (attendee_names_hash is null or attendee_names_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (key_needs_hash is null or key_needs_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (recommendation_hash is null or recommendation_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
    and (decision_hash is null or decision_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$')
  )
);

create index interaction_visit_details_workspace_idx
  on public.interaction_visit_details(workspace_id, created_at desc);

create or replace function public.guard_visit_interaction_channel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.interactions
    where id = new.interaction_id
      and workspace_id = new.workspace_id
      and channel = 'visit'
  ) then
    raise exception 'visit details require an interaction with channel=visit';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_visit_interaction_channel() from public, anon, authenticated;

create trigger interaction_visit_details_channel_guard
before insert or update on public.interaction_visit_details
for each row execute function public.guard_visit_interaction_channel();

-- ---------------------------------------------------------------------------
-- 4. Shared timestamp, tenant, audit, RLS, and least-privilege boundaries.
-- ---------------------------------------------------------------------------

create trigger client_financial_assets_workspace_immutable
before update on public.client_financial_assets
for each row execute function public.guard_workspace_id();
create trigger interaction_visit_details_workspace_immutable
before update on public.interaction_visit_details
for each row execute function public.guard_workspace_id();
create trigger client_financial_assets_set_updated_at
before update on public.client_financial_assets
for each row execute function public.set_updated_at();
create trigger interaction_visit_details_set_updated_at
before update on public.interaction_visit_details
for each row execute function public.set_updated_at();
create trigger client_financial_assets_prevent_hard_delete
before delete on public.client_financial_assets
for each row execute function public.prevent_protected_hard_delete();
create trigger interaction_visit_details_prevent_hard_delete
before delete on public.interaction_visit_details
for each row execute function public.prevent_protected_hard_delete();
create trigger client_financial_assets_write_audit
after insert or update or delete on public.client_financial_assets
for each row execute function public.write_row_audit();
create trigger interaction_visit_details_write_audit
after insert or update or delete on public.interaction_visit_details
for each row execute function public.write_row_audit();

alter table public.client_financial_assets enable row level security;
alter table public.client_financial_assets force row level security;
create policy client_financial_assets_select_human_member
  on public.client_financial_assets for select to authenticated
  using ((select public.has_workspace_role(
    workspace_id, array['owner', 'admin', 'advisor', 'read_only']::public.app_role[]
  )));
create policy client_financial_assets_insert_owner
  on public.client_financial_assets for insert to authenticated
  with check ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )));
create policy client_financial_assets_update_owner
  on public.client_financial_assets for update to authenticated
  using ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )))
  with check ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )));
grant select, insert, update on public.client_financial_assets to authenticated;
grant select, insert, update on public.client_financial_assets to service_role;

alter table public.interaction_visit_details enable row level security;
alter table public.interaction_visit_details force row level security;
create policy interaction_visit_details_select_human_member
  on public.interaction_visit_details for select to authenticated
  using ((select public.has_workspace_role(
    workspace_id, array['owner', 'admin', 'advisor', 'read_only']::public.app_role[]
  )));
create policy interaction_visit_details_insert_owner
  on public.interaction_visit_details for insert to authenticated
  with check ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )));
create policy interaction_visit_details_update_owner
  on public.interaction_visit_details for update to authenticated
  using ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )))
  with check ((select public.has_workspace_role(
    workspace_id, array['owner']::public.app_role[]
  )));
grant select, insert, update on public.interaction_visit_details to authenticated;
grant select, insert, update on public.interaction_visit_details to service_role;

-- Validate the new same-workspace relationship after all objects exist.
alter table public.client_financial_assets
  validate constraint client_financial_assets_client_same_workspace;
alter table public.interaction_visit_details
  validate constraint interaction_visit_details_interaction_same_workspace;

commit;
