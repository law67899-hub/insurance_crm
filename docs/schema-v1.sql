-- Insurance CRM v1 - PostgreSQL / Supabase baseline
-- ??蝢拍?瑽?銝??思遙雿迤撘恥?嗉???
create extension if not exists pgcrypto;
-- Base v1 reference schema. The executable migration chain is under
-- supabase/migrations; the latest additive organization/source-completeness
-- model is 202608020001_organizations_and_source_completeness.sql.
create extension if not exists citext;

create type app_role as enum ('owner', 'admin', 'advisor', 'read_only', 'ai_service');
create type client_status as enum ('prospect', 'active', 'paused', 'archived', 'pending_deletion');
create type relation_kind as enum (
  'self', 'spouse', 'parent', 'child', 'sibling',
  'grandparent', 'grandchild', 'guardian', 'dependent', 'other'
);
create type policy_kind as enum (
  'life', 'group_life', 'property', 'other_life', 'other_property', 'manual_note'
);
create type coverage_kind as enum ('main', 'rider');
create type policy_party_role as enum (
  'policyholder', 'insured', 'premium_payer', 'contact',
  'death_beneficiary', 'maturity_beneficiary', 'living_beneficiary'
);
create type case_kind as enum ('new_business', 'claim', 'policy_service', 'marketing', 'loan', 'premium', 'other');
create type interaction_channel as enum ('visit', 'phone', 'line', 'email', 'video', 'counter', 'web', 'other');
create type document_status as enum ('staged', 'needs_review', 'filed', 'rejected', 'deleted');
create type consent_status as enum ('granted', 'withdrawn', 'expired');

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Asia/Taipei',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_code text not null,
  status client_status not null default 'prospect',
  full_name text not null,
  indigenous_name_romanized text,
  gender text,
  birth_date date,
  identity_type text,
  identity_ciphertext text,
  identity_hash text,
  source_system text,
  source_key text,
  line_id text,
  mobile_phone text,
  home_phone text,
  company_phone text,
  company_extension text,
  fax text,
  email citext,
  education text,
  occupation_category text,
  occupation_grade text,
  employer_name text,
  marital_status text,
  referrer_client_id uuid references clients(id),
  customer_source text,
  marketing_opt_out boolean not null default false,
  marketing_opt_out_at timestamptz,
  notes text,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  deleted_at timestamptz,
  unique (workspace_id, client_code),
  unique (workspace_id, source_system, source_key)
);

create unique index clients_identity_hash_unique
  on clients(workspace_id, identity_hash)
  where identity_hash is not null and deleted_at is null;
create index clients_name_idx on clients(workspace_id, full_name);
create index clients_birth_date_idx on clients(workspace_id, birth_date);

create table client_addresses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  address_type text not null check (address_type in ('residential', 'company', 'billing', 'other')),
  postal_code text,
  city text,
  district text,
  address_line text,
  is_primary boolean not null default false,
  valid_from date,
  valid_to date,
  created_at timestamptz not null default now()
);

create table client_financial_profiles (
  client_id uuid primary key references clients(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  household_income_band text,
  personal_income_band text,
  mortgage_amount numeric(16, 2),
  mortgage_currency char(3) default 'TWD',
  housing_status text,
  monthly_investment_band text,
  transportation text[],
  financial_tools text[],
  risk_profile text,
  risk_profile_expires_on date,
  vip_tier text,
  relationship_level text,
  economic_rating smallint check (economic_rating between 0 and 5),
  updated_at timestamptz not null default now()
);

create table households (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text,
  head_client_id uuid references clients(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table household_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  relation_to_head relation_kind not null,
  valid_from date,
  valid_to date,
  notes text,
  created_at timestamptz not null default now(),
  primary key (household_id, client_id)
);

create table client_relations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  from_client_id uuid not null references clients(id) on delete cascade,
  to_client_id uuid not null references clients(id) on delete cascade,
  relation relation_kind not null,
  valid_from date,
  valid_to date,
  notes text,
  created_at timestamptz not null default now(),
  check (from_client_id <> to_client_id)
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create table group_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  group_id uuid not null references groups(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, client_id)
);

create table tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  color text,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create table client_tags (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  tag_id uuid not null references tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, tag_id)
);

create table consent_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  notice_version text not null,
  status consent_status not null,
  scope jsonb not null default '{}'::jsonb,
  consent_method text,
  consented_at timestamptz,
  withdrawn_at timestamptz,
  evidence_document_id uuid,
  recorded_by uuid references auth.users(id),
  notes text,
  created_at timestamptz not null default now()
);

create table insurers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  code text,
  is_internal boolean not null default false,
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create table policies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  insurer_id uuid references insurers(id),
  policy_kind policy_kind not null,
  policy_number_ciphertext text,
  policy_number_hash text,
  currency char(3) not null default 'TWD',
  issue_date date,
  effective_date date,
  expiry_date date,
  payment_term_years numeric(6, 2),
  coverage_term_years numeric(6, 2),
  payment_frequency text,
  payment_method text,
  debit_institution text,
  debit_account_last4 text,
  contract_premium numeric(18, 2),
  total_premium numeric(18, 2),
  policy_value numeric(18, 2),
  policy_status text,
  is_wellness_policy boolean not null default false,
  source_system text,
  source_key text,
  source_confirmed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index policies_number_hash_unique
  on policies(workspace_id, insurer_id, policy_number_hash)
  where policy_number_hash is not null and deleted_at is null;

create table policy_coverages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  policy_id uuid not null references policies(id) on delete cascade,
  parent_coverage_id uuid references policy_coverages(id) on delete cascade,
  coverage_kind coverage_kind not null,
  product_code text,
  product_name text not null,
  term_years numeric(6, 2),
  issue_date date,
  sum_assured numeric(18, 2),
  sum_assured_unit text,
  plan_name text,
  premium numeric(18, 2),
  currency char(3),
  coverage_status text,
  ended_on date,
  sort_order integer not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table policy_parties (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  policy_id uuid not null references policies(id) on delete cascade,
  coverage_id uuid references policy_coverages(id) on delete cascade,
  client_id uuid references clients(id),
  external_name_ciphertext text,
  role policy_party_role not null,
  beneficiary_order smallint,
  beneficiary_share numeric(7, 4),
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  check (client_id is not null or external_name_ciphertext is not null)
);

create table interactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid references clients(id),
  household_id uuid references households(id),
  channel interaction_channel not null,
  occurred_at timestamptz not null,
  subject text,
  content text,
  outcome text,
  next_action text,
  next_contact_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table schedules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid references clients(id),
  household_id uuid references households(id),
  title text not null,
  description text,
  location text,
  start_at timestamptz not null,
  end_at timestamptz,
  status text not null default 'scheduled',
  reminder_at timestamptz,
  google_calendar_event_id text,
  completed_interaction_id uuid references interactions(id),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table service_cases (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid not null references clients(id),
  policy_id uuid references policies(id),
  case_kind case_kind not null,
  acceptance_number_ciphertext text,
  service_item text,
  accepted_on date,
  expected_completion_on date,
  current_status text not null,
  assigned_to text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table case_status_history (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  case_id uuid not null references service_cases(id) on delete cascade,
  status text not null,
  occurred_at timestamptz not null default now(),
  note text,
  changed_by uuid references auth.users(id)
);

create table claim_details (
  case_id uuid primary key references service_cases(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  visit_date date,
  medical_situation text,
  disease_name text,
  surgery_name text,
  hospital_name text,
  medical_expense numeric(18, 2),
  requested_amount numeric(18, 2),
  approved_amount numeric(18, 2),
  submitted_on date,
  supplemented_on date,
  paid_on date,
  missing_items text[]
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid references clients(id),
  policy_id uuid references policies(id),
  case_id uuid references service_cases(id),
  drive_file_id text,
  drive_folder_id text,
  original_filename text not null,
  final_filename text,
  mime_type text,
  size_bytes bigint,
  sha256 text,
  document_type text,
  document_date date,
  status document_status not null default 'staged',
  ai_confidence numeric(5, 4),
  ai_classification jsonb,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table consent_records
  add constraint consent_evidence_document_fk
  foreign key (evidence_document_id) references documents(id);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  client_id uuid references clients(id),
  policy_id uuid references policies(id),
  case_id uuid references service_cases(id),
  schedule_id uuid references schedules(id),
  title text not null,
  description text,
  due_at timestamptz not null,
  status text not null default 'pending',
  notification_channel text not null default 'in_app',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table integration_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  provider text not null,
  external_account_id text,
  status text not null,
  secret_reference text not null,
  scopes text[],
  connected_by uuid references auth.users(id),
  connected_at timestamptz not null default now(),
  last_checked_at timestamptz,
  unique (workspace_id, provider, external_account_id)
);

create table line_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  line_event_id text not null,
  line_user_id_hash text not null,
  event_type text not null,
  message_ciphertext text,
  received_at timestamptz not null default now(),
  expires_at timestamptz not null,
  processing_status text not null,
  unique (workspace_id, line_event_id)
);

create table audit_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  actor_user_id uuid references auth.users(id),
  actor_type text not null,
  action text not null,
  entity_type text,
  entity_id uuid,
  field_names text[],
  masked_summary text,
  before_hash text,
  after_hash text,
  request_id text,
  ip_hash text,
  user_agent_hash text,
  created_at timestamptz not null default now()
);

create index audit_logs_workspace_created_idx
  on audit_logs(workspace_id, created_at desc);
create index documents_client_idx on documents(workspace_id, client_id);
create index interactions_client_occurred_idx on interactions(workspace_id, client_id, occurred_at desc);
create index schedules_start_idx on schedules(workspace_id, start_at);
create index reminders_due_idx on reminders(workspace_id, status, due_at);

-- RLS 敹??冽迤撘?Supabase migration 銝剝”???-- ?輻??箇?嚗蝙?刻?賢???workspace_members 銝剖???鞈??workspace_id嚗?-- ai_service ?虫誑鞈?摨怠撘??? view ???桃蔗敺?雿?
