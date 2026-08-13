-- Client 360 operational fields and owner-only transactional write boundary.
-- This migration accepts only application-produced ciphertext/HMAC envelopes;
-- plaintext protected values are rejected before any row mutation.

begin;

alter table public.clients
  alter column client_code drop not null;

alter table public.client_financial_profiles
  add column household_totals_as_of date;

do $$
begin
  if exists (
    select 1
    from public.client_addresses
    where address_line is not null
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'CRM_ADDRESS_PLAINTEXT_MIGRATION_REQUIRED';
  end if;
end;
$$;

alter table public.client_addresses
  add column address_ciphertext text,
  add column address_hash text,
  add constraint client_addresses_address_ciphertext_envelope check (
    address_ciphertext is null
    or address_ciphertext ~ '^enc:v[0-9]+:'
  ),
  add constraint client_addresses_address_hash_keyed check (
    address_hash is null
    or address_hash ~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$'
  ),
  add constraint client_addresses_plaintext_address_line_forbidden check (
    address_line is null
  );

-- ---------------------------------------------------------------------------
-- 1. Private helpers used by the security-invoker write boundary.
-- ---------------------------------------------------------------------------

create or replace function private.current_workspace_id()
returns uuid
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  workspace_ids uuid[];
begin
  select coalesce(
    array_agg(wm.workspace_id order by wm.workspace_id),
    '{}'::uuid[]
  )
    into workspace_ids
  from public.workspace_members wm
  where wm.user_id = current_user_id;

  if cardinality(workspace_ids) <> 1 then
    raise exception using
      errcode = 'P0001',
      message = 'CRM_WORKSPACE_SELECTION_REQUIRED';
  end if;

  return workspace_ids[1];
end;
$$;

-- Walk all JSON objects, including objects nested in arrays, so a plaintext
-- protected key cannot be hidden under an unexpected nesting level.
create or replace function private.jsonb_contains_key(
  payload jsonb,
  forbidden_keys text[]
)
returns boolean
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  child jsonb;
  key_name text;
begin
  if payload is null then
    return false;
  end if;

  if jsonb_typeof(payload) = 'object' then
    for key_name in select key from jsonb_object_keys(payload) key loop
      if key_name = any(forbidden_keys) then
        return true;
      end if;
      if private.jsonb_contains_key(payload -> key_name, forbidden_keys) then
        return true;
      end if;
    end loop;
  elsif jsonb_typeof(payload) = 'array' then
    for child in select value from jsonb_array_elements(payload) loop
      if private.jsonb_contains_key(child, forbidden_keys) then
        return true;
      end if;
    end loop;
  end if;

  return false;
end;
$$;

revoke all on function private.current_workspace_id() from public, anon, authenticated;
revoke all on function private.jsonb_contains_key(jsonb, text[]) from public, anon;
grant execute on function private.jsonb_contains_key(jsonb, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Owner-only Client 360 transaction.
-- ---------------------------------------------------------------------------

create or replace function public.upsert_client_360(
  p_payload jsonb,
  p_expected_updated_at timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_workspace uuid;
  v_actor uuid := (select auth.uid());
  v_workspace_ids uuid[];
  v_client_id uuid;
  v_client_id_text text;
  v_client_payload jsonb;
  v_financial_payload jsonb;
  v_addresses_payload jsonb;
  v_assets_payload jsonb;
  v_client_row public.clients;
  v_profile_row public.client_financial_profiles;
  v_asset_row public.client_financial_assets;
  v_item jsonb;
  v_item_id uuid;
  v_item_id_text text;
  v_submitted_asset_ids uuid[] := '{}'::uuid[];
  v_row_count integer;

  v_full_name text;
  v_gender text;
  v_birth_date date;
  v_mobile_phone text;
  v_home_phone text;
  v_company_phone text;
  v_company_extension text;
  v_fax text;
  v_email text;
  v_education text;
  v_occupation_category text;
  v_occupation_code text;
  v_occupation_grade text;
  v_employer_name text;
  v_job_title text;
  v_job_content text;
  v_military_status text;
  v_marital_status text;
  v_notes text;
  v_identity_ciphertext text;
  v_identity_hash text;

  v_annual_work_income numeric(18, 2);
  v_annual_other_income numeric(18, 2);
  v_household_annual_income numeric(18, 2);
  v_household_total_assets numeric(18, 2);
  v_household_totals_as_of date;
  v_banking_summary_ciphertext text;
  v_banking_summary_hash text;

  v_asset_kind public.client_asset_kind;
  v_asset_type public.client_asset_type;
  v_asset_name text;
  v_institution_name_ciphertext text;
  v_institution_name_hash text;
  v_estimated_value numeric(18, 2);
  v_ownership_share numeric(7, 4);
  v_address_ciphertext text;
  v_address_hash text;
  v_loan_amount numeric(18, 2);
  v_loan_institution_ciphertext text;
  v_loan_institution_hash text;
  v_loan_interest_rate numeric(7, 4);
  v_loan_term_months integer;
  v_monthly_payment numeric(18, 2);
  v_currency char(3);
  v_valuation_date date;
  v_notes_ciphertext text;
  v_notes_hash text;

  v_address_id uuid;
  v_address_id_text text;
  v_address_type text;
  v_postal_code text;
  v_city text;
  v_district text;
  v_is_primary boolean;
  v_valid_from date;
begin
  -- Resolve and authorize the one current workspace before touching payload
  -- rows. A missing or ambiguous membership always fails closed. Keep this
  -- inline so the public RPC does not depend on API-role access to the
  -- private resolver helper.
  select coalesce(
    array_agg(wm.workspace_id order by wm.workspace_id),
    '{}'::uuid[]
  )
    into v_workspace_ids
  from public.workspace_members wm
  where wm.user_id = v_actor;

  if cardinality(v_workspace_ids) <> 1 then
    raise exception using
      errcode = 'P0001',
      message = 'CRM_WORKSPACE_SELECTION_REQUIRED';
  end if;

  v_workspace := v_workspace_ids[1];

  if not public.has_workspace_role(
    v_workspace,
    array['owner']::public.app_role[]
  ) then
    raise exception using errcode = '42501', message = 'CRM_FORBIDDEN';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
  end if;

  if private.jsonb_contains_key(
    p_payload,
    array[
      'identityNumber', 'identity_number',
      'bankingSummary', 'banking_summary',
      'address', 'addressLine', 'address_line',
      'institutionName', 'institution_name',
      'loanInstitution', 'loan_institution', 'loanInstitutionName'
    ]
  ) then
    raise exception using
      errcode = '22023',
      message = 'CRM_PLAINTEXT_PROTECTED_FIELD';
  end if;

  v_client_payload := p_payload -> 'client';
  v_financial_payload := p_payload -> 'financialProfile';
  v_addresses_payload := coalesce(p_payload -> 'addresses', '[]'::jsonb);
  v_assets_payload := coalesce(p_payload -> 'assets', '[]'::jsonb);

  if v_client_payload is null
    or jsonb_typeof(v_client_payload) <> 'object'
    or nullif(btrim(v_client_payload ->> 'name'), '') is null then
    raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
  end if;

  if v_financial_payload is not null
    and jsonb_typeof(v_financial_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
  end if;

  if jsonb_typeof(v_addresses_payload) <> 'array'
    or jsonb_typeof(v_assets_payload) <> 'array' then
    raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
  end if;

  if private.jsonb_contains_key(v_assets_payload, array['notes', 'notes_plaintext']) then
    raise exception using
      errcode = '22023',
      message = 'CRM_PLAINTEXT_PROTECTED_FIELD';
  end if;

  if v_financial_payload is not null
    and private.jsonb_contains_key(
      v_financial_payload,
      array[
        'personalTotalAssets', 'personal_total_assets',
        'financialAssetsTotal', 'financial_assets_total',
        'realEstateTotal', 'real_estate_total'
      ]
    ) then
    raise exception using
      errcode = '22023',
      message = 'CRM_DERIVED_FIELD_FORBIDDEN';
  end if;

  -- Validate all envelope values before acquiring row locks or mutating rows.
  v_identity_ciphertext := coalesce(
    v_client_payload ->> 'identityCiphertext',
    v_client_payload ->> 'identity_ciphertext'
  );
  v_identity_hash := coalesce(
    v_client_payload ->> 'identityHash',
    v_client_payload ->> 'identity_hash'
  );
  if v_identity_ciphertext is not null
    and v_identity_ciphertext !~ '^enc:v[0-9]+:' then
    raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
  end if;
  if v_identity_hash is not null
    and v_identity_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
    raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
  end if;

  if v_financial_payload is not null then
    v_banking_summary_ciphertext := coalesce(
      v_financial_payload ->> 'bankingSummaryCiphertext',
      v_financial_payload ->> 'banking_summary_ciphertext'
    );
    v_banking_summary_hash := coalesce(
      v_financial_payload ->> 'bankingSummaryHash',
      v_financial_payload ->> 'banking_summary_hash'
    );
    if v_banking_summary_ciphertext is not null
      and v_banking_summary_ciphertext !~ '^enc:v[0-9]+:' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
    end if;
    if v_banking_summary_hash is not null
      and v_banking_summary_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
    end if;
  end if;

  for v_item in
    select value from jsonb_array_elements(v_assets_payload)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
    end if;

    v_item_id_text := nullif(
      btrim(coalesce(v_item ->> 'id', v_item ->> 'assetId', '')),
      ''
    );
    if v_item_id_text is not null then
      begin
        v_item_id := v_item_id_text::uuid;
      exception when invalid_text_representation then
        raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
      end;
    end if;

    begin
      v_asset_kind := coalesce(
        v_item ->> 'assetKind',
        v_item ->> 'asset_kind',
        'financial'
      )::public.client_asset_kind;
      v_asset_type := coalesce(
        v_item ->> 'assetType',
        v_item ->> 'asset_type',
        'other'
      )::public.client_asset_type;
    exception when invalid_text_representation then
      raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
    end;

    v_institution_name_ciphertext := coalesce(
      v_item ->> 'institutionNameCiphertext',
      v_item ->> 'institution_name_ciphertext'
    );
    v_institution_name_hash := coalesce(
      v_item ->> 'institutionNameHash',
      v_item ->> 'institution_name_hash'
    );
    v_address_ciphertext := coalesce(
      v_item ->> 'addressCiphertext',
      v_item ->> 'address_ciphertext'
    );
    v_address_hash := coalesce(
      v_item ->> 'addressHash',
      v_item ->> 'address_hash'
    );
    v_loan_institution_ciphertext := coalesce(
      v_item ->> 'loanInstitutionCiphertext',
      v_item ->> 'loan_institution_ciphertext'
    );
    v_loan_institution_hash := coalesce(
      v_item ->> 'loanInstitutionHash',
      v_item ->> 'loan_institution_hash'
    );
    v_notes_ciphertext := coalesce(
      v_item ->> 'notesCiphertext',
      v_item ->> 'notes_ciphertext'
    );
    v_notes_hash := coalesce(
      v_item ->> 'notesHash',
      v_item ->> 'notes_hash'
    );

    if v_institution_name_ciphertext is not null
      and v_institution_name_ciphertext !~ '^enc:v[0-9]+:' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
    end if;
    if v_institution_name_hash is not null
      and v_institution_name_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
    end if;
    if v_address_ciphertext is not null
      and v_address_ciphertext !~ '^enc:v[0-9]+:' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
    end if;
    if v_address_hash is not null
      and v_address_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
    end if;
    if v_loan_institution_ciphertext is not null
      and v_loan_institution_ciphertext !~ '^enc:v[0-9]+:' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
    end if;
    if v_loan_institution_hash is not null
      and v_loan_institution_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
    end if;
    if v_notes_ciphertext is not null
      and v_notes_ciphertext !~ '^enc:v[0-9]+:' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
    end if;
    if v_notes_hash is not null
      and v_notes_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
    end if;
  end loop;

  for v_item in
    select value from jsonb_array_elements(v_addresses_payload)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
    end if;

    v_address_ciphertext := coalesce(
      v_item ->> 'addressCiphertext',
      v_item ->> 'address_ciphertext'
    );
    v_address_hash := coalesce(
      v_item ->> 'addressHash',
      v_item ->> 'address_hash'
    );
    if v_address_ciphertext is not null
      and v_address_ciphertext !~ '^enc:v[0-9]+:' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_ENVELOPE';
    end if;
    if v_address_hash is not null
      and v_address_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then
      raise exception using errcode = '22023', message = 'CRM_INVALID_HMAC';
    end if;
  end loop;

  v_client_id_text := nullif(btrim(coalesce(p_payload ->> 'clientId', '')), '');
  if v_client_id_text is not null then
    begin
      v_client_id := v_client_id_text::uuid;
    exception when invalid_text_representation then
      raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
    end;
  end if;

  v_full_name := btrim(v_client_payload ->> 'name');
  v_gender := case when v_client_payload ? 'gender'
    then v_client_payload ->> 'gender' end;
  begin
    v_birth_date := case when v_client_payload ? 'birthDate'
      then (v_client_payload ->> 'birthDate')::date end;
  exception when invalid_text_representation then
    raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
  end;
  v_mobile_phone := case when v_client_payload ? 'mobilePhone'
    then v_client_payload ->> 'mobilePhone'
    else v_client_payload ->> 'phone' end;
  v_home_phone := case when v_client_payload ? 'homePhone'
    then v_client_payload ->> 'homePhone' end;
  v_company_phone := case when v_client_payload ? 'companyPhone'
    then v_client_payload ->> 'companyPhone' end;
  v_company_extension := case when v_client_payload ? 'companyExtension'
    then v_client_payload ->> 'companyExtension' end;
  v_fax := case when v_client_payload ? 'fax'
    then v_client_payload ->> 'fax' end;
  v_email := case when v_client_payload ? 'email'
    then v_client_payload ->> 'email' end;
  v_education := case when v_client_payload ? 'education'
    then v_client_payload ->> 'education' end;
  v_occupation_code := case when v_client_payload ? 'occupationCode'
    then v_client_payload ->> 'occupationCode'
    else v_client_payload ->> 'occupation_code' end;
  v_occupation_category := case when v_client_payload ? 'occupationName'
    then v_client_payload ->> 'occupationName'
    when v_client_payload ? 'occupationCategory'
    then v_client_payload ->> 'occupationCategory'
    else v_client_payload ->> 'occupation' end;
  v_occupation_grade := case when v_client_payload ? 'occupationGrade'
    then v_client_payload ->> 'occupationGrade' end;
  v_employer_name := case when v_client_payload ? 'employerName'
    then v_client_payload ->> 'employerName'
    else v_client_payload ->> 'company' end;
  v_job_title := case when v_client_payload ? 'jobTitle'
    then v_client_payload ->> 'jobTitle' end;
  v_job_content := case when v_client_payload ? 'jobContent'
    then v_client_payload ->> 'jobContent' end;
  v_military_status := case when v_client_payload ? 'militaryStatus'
    then v_client_payload ->> 'militaryStatus' end;
  v_marital_status := case when v_client_payload ? 'maritalStatus'
    then v_client_payload ->> 'maritalStatus' end;
  v_notes := case when v_client_payload ? 'notes'
    then v_client_payload ->> 'notes' end;

  -- Existing clients are locked before the optimistic timestamp check. A
  -- cross-workspace or deleted client is indistinguishable from not-found.
  if v_client_id is not null then
    select * into v_client_row
    from public.clients c
    where c.id = v_client_id
      and c.workspace_id = v_workspace
      and c.deleted_at is null
    for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'CRM_NOT_FOUND';
    end if;

    if p_expected_updated_at is not null
      and v_client_row.updated_at is distinct from p_expected_updated_at then
      raise exception using errcode = 'P0001', message = 'CRM_CONFLICT';
    end if;

    update public.clients
    set full_name = v_full_name,
        gender = case when v_client_payload ? 'gender' then v_gender else v_client_row.gender end,
        birth_date = case when v_client_payload ? 'birthDate' then v_birth_date else v_client_row.birth_date end,
        mobile_phone = case when v_client_payload ? 'mobilePhone' or v_client_payload ? 'phone' then v_mobile_phone else v_client_row.mobile_phone end,
        home_phone = case when v_client_payload ? 'homePhone' then v_home_phone else v_client_row.home_phone end,
        company_phone = case when v_client_payload ? 'companyPhone' then v_company_phone else v_client_row.company_phone end,
        company_extension = case when v_client_payload ? 'companyExtension' then v_company_extension else v_client_row.company_extension end,
        fax = case when v_client_payload ? 'fax' then v_fax else v_client_row.fax end,
        email = case when v_client_payload ? 'email' then v_email else v_client_row.email end,
        education = case when v_client_payload ? 'education' then v_education else v_client_row.education end,
        occupation_category = case when v_client_payload ? 'occupationName' or v_client_payload ? 'occupationCategory' or v_client_payload ? 'occupation' then v_occupation_category else v_client_row.occupation_category end,
        occupation_code = case when v_client_payload ? 'occupationCode' or v_client_payload ? 'occupation_code' then v_occupation_code else v_client_row.occupation_code end,
        occupation_grade = case when v_client_payload ? 'occupationGrade' then v_occupation_grade else v_client_row.occupation_grade end,
        employer_name = case when v_client_payload ? 'employerName' or v_client_payload ? 'company' then v_employer_name else v_client_row.employer_name end,
        job_title = case when v_client_payload ? 'jobTitle' then v_job_title else v_client_row.job_title end,
        job_content = case when v_client_payload ? 'jobContent' then v_job_content else v_client_row.job_content end,
        military_status = case when v_client_payload ? 'militaryStatus' then v_military_status else v_client_row.military_status end,
        marital_status = case when v_client_payload ? 'maritalStatus' then v_marital_status else v_client_row.marital_status end,
        notes = case when v_client_payload ? 'notes' then v_notes else v_client_row.notes end,
        identity_ciphertext = case
          when v_client_payload ? 'identityCiphertext' or v_client_payload ? 'identity_ciphertext'
            then v_identity_ciphertext else v_client_row.identity_ciphertext end,
        identity_hash = case
          when v_client_payload ? 'identityHash' or v_client_payload ? 'identity_hash'
            then v_identity_hash else v_client_row.identity_hash end,
        updated_by = v_actor
    where id = v_client_id
      and workspace_id = v_workspace
      and deleted_at is null;
    get diagnostics v_row_count = row_count;
    if v_row_count <> 1 then
      raise exception using errcode = 'P0001', message = 'CRM_NOT_FOUND';
    end if;
  else
    insert into public.clients (
      workspace_id,
      full_name,
      gender,
      birth_date,
      mobile_phone,
      home_phone,
      company_phone,
      company_extension,
      fax,
      email,
      education,
      occupation_category,
      occupation_code,
      occupation_grade,
      employer_name,
      job_title,
      job_content,
      military_status,
      marital_status,
      notes,
      identity_ciphertext,
      identity_hash,
      created_by,
      updated_by
    ) values (
      v_workspace,
      v_full_name,
      v_gender,
      v_birth_date,
      v_mobile_phone,
      v_home_phone,
      v_company_phone,
      v_company_extension,
      v_fax,
      v_email,
      v_education,
      v_occupation_category,
      v_occupation_code,
      v_occupation_grade,
      v_employer_name,
      v_job_title,
      v_job_content,
      v_military_status,
      v_marital_status,
      v_notes,
      v_identity_ciphertext,
      v_identity_hash,
      v_actor,
      v_actor
    ) returning id into v_client_id;
  end if;

  -- Profile writes preserve omitted fields and intentionally omit every
  -- derived total; asset triggers own financial_assets_total,
  -- real_estate_total, and personal_total_assets.
  if v_financial_payload is not null then
    select * into v_profile_row
    from public.client_financial_profiles p
    where p.client_id = v_client_id
      and p.workspace_id = v_workspace
    for update;
    if found then
      v_annual_work_income := v_profile_row.annual_work_income;
      v_annual_other_income := v_profile_row.annual_other_income;
      v_household_annual_income := v_profile_row.household_annual_income;
      v_household_total_assets := v_profile_row.household_total_assets;
      v_household_totals_as_of := v_profile_row.household_totals_as_of;
      v_banking_summary_ciphertext := v_profile_row.banking_summary_ciphertext;
      v_banking_summary_hash := v_profile_row.banking_summary_hash;
    else
      v_annual_work_income := null;
      v_annual_other_income := null;
      v_household_annual_income := null;
      v_household_total_assets := null;
      v_household_totals_as_of := null;
      v_banking_summary_ciphertext := null;
      v_banking_summary_hash := null;
    end if;

    begin
      if v_financial_payload ? 'annualWorkIncome' then
        v_annual_work_income := (v_financial_payload ->> 'annualWorkIncome')::numeric;
      elsif v_financial_payload ? 'annual_work_income' then
        v_annual_work_income := (v_financial_payload ->> 'annual_work_income')::numeric;
      end if;
      if v_financial_payload ? 'annualOtherIncome' then
        v_annual_other_income := (v_financial_payload ->> 'annualOtherIncome')::numeric;
      elsif v_financial_payload ? 'annual_other_income' then
        v_annual_other_income := (v_financial_payload ->> 'annual_other_income')::numeric;
      end if;
      if v_financial_payload ? 'householdAnnualIncome' then
        v_household_annual_income := (v_financial_payload ->> 'householdAnnualIncome')::numeric;
      elsif v_financial_payload ? 'household_annual_income' then
        v_household_annual_income := (v_financial_payload ->> 'household_annual_income')::numeric;
      end if;
      if v_financial_payload ? 'householdTotalAssets' then
        v_household_total_assets := (v_financial_payload ->> 'householdTotalAssets')::numeric;
      elsif v_financial_payload ? 'household_total_assets' then
        v_household_total_assets := (v_financial_payload ->> 'household_total_assets')::numeric;
      end if;
      if v_financial_payload ? 'householdTotalsAsOf' then
        v_household_totals_as_of := (v_financial_payload ->> 'householdTotalsAsOf')::date;
      elsif v_financial_payload ? 'household_totals_as_of' then
        v_household_totals_as_of := (v_financial_payload ->> 'household_totals_as_of')::date;
      end if;
    exception when invalid_text_representation or numeric_value_out_of_range then
      raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
    end;

    if v_financial_payload ? 'bankingSummaryCiphertext'
      or v_financial_payload ? 'banking_summary_ciphertext' then
      v_banking_summary_ciphertext := coalesce(
        v_financial_payload ->> 'bankingSummaryCiphertext',
        v_financial_payload ->> 'banking_summary_ciphertext'
      );
    end if;
    if v_financial_payload ? 'bankingSummaryHash'
      or v_financial_payload ? 'banking_summary_hash' then
      v_banking_summary_hash := coalesce(
        v_financial_payload ->> 'bankingSummaryHash',
        v_financial_payload ->> 'banking_summary_hash'
      );
    end if;

    insert into public.client_financial_profiles (
      client_id,
      workspace_id,
      annual_work_income,
      annual_other_income,
      household_annual_income,
      household_total_assets,
      household_totals_as_of,
      banking_summary_ciphertext,
      banking_summary_hash
    ) values (
      v_client_id,
      v_workspace,
      v_annual_work_income,
      v_annual_other_income,
      v_household_annual_income,
      v_household_total_assets,
      v_household_totals_as_of,
      v_banking_summary_ciphertext,
      v_banking_summary_hash
    )
    on conflict (client_id) do update set
      annual_work_income = excluded.annual_work_income,
      annual_other_income = excluded.annual_other_income,
      household_annual_income = excluded.household_annual_income,
      household_total_assets = excluded.household_total_assets,
      household_totals_as_of = excluded.household_totals_as_of,
      banking_summary_ciphertext = excluded.banking_summary_ciphertext,
      banking_summary_hash = excluded.banking_summary_hash;
    get diagnostics v_row_count = row_count;
    if v_row_count <> 1 then
      raise exception using errcode = 'P0001', message = 'CRM_NOT_FOUND';
    end if;
  end if;

  -- Addresses are append-only history: close active versions, validate any
  -- submitted IDs in this workspace, then insert the submitted snapshots.
  if p_payload ? 'addresses' then
    update public.client_addresses
    set valid_to = current_date
    where workspace_id = v_workspace
      and client_id = v_client_id
      and valid_to is null;

    for v_item in
      select value from jsonb_array_elements(v_addresses_payload)
    loop
      if jsonb_typeof(v_item) <> 'object' then
        raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
      end if;

      v_address_id_text := nullif(btrim(coalesce(v_item ->> 'id', '')), '');
      if v_address_id_text is not null then
        begin
          v_address_id := v_address_id_text::uuid;
        exception when invalid_text_representation then
          raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
        end;
        perform 1
        from public.client_addresses a
        where a.id = v_address_id
          and a.workspace_id = v_workspace
          and a.client_id = v_client_id
          and a.valid_to = current_date;
        if not found then
          raise exception using errcode = 'P0001', message = 'CRM_NOT_FOUND';
        end if;
      end if;

      v_address_type := coalesce(v_item ->> 'type', v_item ->> 'addressType', 'other');
      v_postal_code := case when v_item ? 'postalCode' then v_item ->> 'postalCode' else v_item ->> 'postal_code' end;
      v_city := case when v_item ? 'city' then v_item ->> 'city' end;
      v_district := case when v_item ? 'district' then v_item ->> 'district' end;
      v_address_ciphertext := coalesce(
        v_item ->> 'addressCiphertext',
        v_item ->> 'address_ciphertext'
      );
      v_address_hash := coalesce(
        v_item ->> 'addressHash',
        v_item ->> 'address_hash'
      );
      begin
        v_is_primary := coalesce((v_item ->> 'isPrimary')::boolean, (v_item ->> 'is_primary')::boolean, false);
        v_valid_from := coalesce((v_item ->> 'validFrom')::date, (v_item ->> 'valid_from')::date, current_date);
      exception when invalid_text_representation then
        raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
      end;

      insert into public.client_addresses (
        workspace_id,
        client_id,
        address_type,
        postal_code,
        city,
        district,
        address_ciphertext,
        address_hash,
        address_line,
        is_primary,
        valid_from
      ) values (
        v_workspace,
        v_client_id,
        v_address_type,
        v_postal_code,
        v_city,
        v_district,
        v_address_ciphertext,
        v_address_hash,
        null,
        v_is_primary,
        v_valid_from
      );
    end loop;
  end if;

  -- Assets upsert by ID, then archive active IDs omitted from the submitted
  -- array. Every ID is checked against both workspace and client scope.
  if p_payload ? 'assets' then
    for v_item in
      select value from jsonb_array_elements(v_assets_payload)
    loop
      v_item_id_text := nullif(btrim(coalesce(v_item ->> 'id', v_item ->> 'assetId', '')), '');
      v_item_id := null;
      if v_item_id_text is not null then
        begin
          v_item_id := v_item_id_text::uuid;
        exception when invalid_text_representation then
          raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
        end;
        v_submitted_asset_ids := array_append(v_submitted_asset_ids, v_item_id);
      end if;

      if v_item_id is not null then
        select * into v_asset_row
        from public.client_financial_assets a
        where a.id = v_item_id
          and a.workspace_id = v_workspace
          and a.client_id = v_client_id
          and a.deleted_at is null
        for update;
        if not found then
          raise exception using errcode = 'P0001', message = 'CRM_NOT_FOUND';
        end if;

        begin
          v_asset_kind := case when v_item ? 'assetKind' or v_item ? 'asset_kind'
            then coalesce(v_item ->> 'assetKind', v_item ->> 'asset_kind')::public.client_asset_kind
            else v_asset_row.asset_kind end;
          v_asset_type := case when v_item ? 'assetType' or v_item ? 'asset_type'
            then coalesce(v_item ->> 'assetType', v_item ->> 'asset_type')::public.client_asset_type
            else v_asset_row.asset_type end;
          v_estimated_value := case when v_item ? 'estimatedValue' or v_item ? 'estimated_value'
            then coalesce(v_item ->> 'estimatedValue', v_item ->> 'estimated_value')::numeric else v_asset_row.estimated_value end;
          v_ownership_share := case when v_item ? 'ownershipShare' or v_item ? 'ownership_share'
            then coalesce(v_item ->> 'ownershipShare', v_item ->> 'ownership_share')::numeric else v_asset_row.ownership_share end;
          v_loan_amount := case when v_item ? 'loanAmount' or v_item ? 'loan_amount'
            then (coalesce(v_item ->> 'loanAmount', v_item ->> 'loan_amount'))::numeric else v_asset_row.loan_amount end;
          v_loan_interest_rate := case when v_item ? 'loanInterestRate' or v_item ? 'loan_interest_rate'
            then (coalesce(v_item ->> 'loanInterestRate', v_item ->> 'loan_interest_rate'))::numeric else v_asset_row.loan_interest_rate end;
          v_loan_term_months := case when v_item ? 'loanTermMonths' or v_item ? 'loan_term_months'
            then (coalesce(v_item ->> 'loanTermMonths', v_item ->> 'loan_term_months'))::integer else v_asset_row.loan_term_months end;
          v_monthly_payment := case when v_item ? 'monthlyPayment' or v_item ? 'monthly_payment'
            then (coalesce(v_item ->> 'monthlyPayment', v_item ->> 'monthly_payment'))::numeric else v_asset_row.monthly_payment end;
          v_valuation_date := case when v_item ? 'valuationDate' or v_item ? 'valuation_date'
            then (coalesce(v_item ->> 'valuationDate', v_item ->> 'valuation_date'))::date else v_asset_row.valuation_date end;
        exception when invalid_text_representation or numeric_value_out_of_range then
          raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
        end;
        v_asset_name := case when v_item ? 'assetName' or v_item ? 'asset_name' then coalesce(v_item ->> 'assetName', v_item ->> 'asset_name') else v_asset_row.asset_name end;
        v_currency := case when v_item ? 'currency' then (v_item ->> 'currency')::char(3) else v_asset_row.currency end;
        v_institution_name_ciphertext := case when v_item ? 'institutionNameCiphertext' or v_item ? 'institution_name_ciphertext' then coalesce(v_item ->> 'institutionNameCiphertext', v_item ->> 'institution_name_ciphertext') else v_asset_row.institution_name_ciphertext end;
        v_institution_name_hash := case when v_item ? 'institutionNameHash' or v_item ? 'institution_name_hash' then coalesce(v_item ->> 'institutionNameHash', v_item ->> 'institution_name_hash') else v_asset_row.institution_name_hash end;
        v_address_ciphertext := case when v_item ? 'addressCiphertext' or v_item ? 'address_ciphertext' then coalesce(v_item ->> 'addressCiphertext', v_item ->> 'address_ciphertext') else v_asset_row.address_ciphertext end;
        v_address_hash := case when v_item ? 'addressHash' or v_item ? 'address_hash' then coalesce(v_item ->> 'addressHash', v_item ->> 'address_hash') else v_asset_row.address_hash end;
        v_loan_institution_ciphertext := case when v_item ? 'loanInstitutionCiphertext' or v_item ? 'loan_institution_ciphertext' then coalesce(v_item ->> 'loanInstitutionCiphertext', v_item ->> 'loan_institution_ciphertext') else v_asset_row.loan_institution_ciphertext end;
        v_loan_institution_hash := case when v_item ? 'loanInstitutionHash' or v_item ? 'loan_institution_hash' then coalesce(v_item ->> 'loanInstitutionHash', v_item ->> 'loan_institution_hash') else v_asset_row.loan_institution_hash end;
        v_notes_ciphertext := case when v_item ? 'notesCiphertext' or v_item ? 'notes_ciphertext' then coalesce(v_item ->> 'notesCiphertext', v_item ->> 'notes_ciphertext') else v_asset_row.notes_ciphertext end;
        v_notes_hash := case when v_item ? 'notesHash' or v_item ? 'notes_hash' then coalesce(v_item ->> 'notesHash', v_item ->> 'notes_hash') else v_asset_row.notes_hash end;

        update public.client_financial_assets
        set asset_kind = v_asset_kind,
            asset_type = v_asset_type,
            asset_name = v_asset_name,
            institution_name_ciphertext = v_institution_name_ciphertext,
            institution_name_hash = v_institution_name_hash,
            estimated_value = v_estimated_value,
            ownership_share = v_ownership_share,
            address_ciphertext = v_address_ciphertext,
            address_hash = v_address_hash,
            loan_amount = v_loan_amount,
            loan_institution_ciphertext = v_loan_institution_ciphertext,
            loan_institution_hash = v_loan_institution_hash,
            loan_interest_rate = v_loan_interest_rate,
            loan_term_months = v_loan_term_months,
            monthly_payment = v_monthly_payment,
            currency = v_currency,
            valuation_date = v_valuation_date,
            notes_ciphertext = v_notes_ciphertext,
            notes_hash = v_notes_hash,
            updated_by = v_actor
        where id = v_item_id
          and workspace_id = v_workspace
          and client_id = v_client_id
          and deleted_at is null;
        get diagnostics v_row_count = row_count;
        if v_row_count <> 1 then
          raise exception using errcode = 'P0001', message = 'CRM_NOT_FOUND';
        end if;
      else
        begin
          v_asset_kind := coalesce(v_item ->> 'assetKind', v_item ->> 'asset_kind', 'financial')::public.client_asset_kind;
          v_asset_type := coalesce(v_item ->> 'assetType', v_item ->> 'asset_type', 'other')::public.client_asset_type;
          v_estimated_value := coalesce(v_item ->> 'estimatedValue', v_item ->> 'estimated_value', '0')::numeric;
          v_ownership_share := coalesce(v_item ->> 'ownershipShare', v_item ->> 'ownership_share', '100')::numeric;
          v_loan_amount := (coalesce(v_item ->> 'loanAmount', v_item ->> 'loan_amount'))::numeric;
          v_loan_interest_rate := (coalesce(v_item ->> 'loanInterestRate', v_item ->> 'loan_interest_rate'))::numeric;
          v_loan_term_months := (coalesce(v_item ->> 'loanTermMonths', v_item ->> 'loan_term_months'))::integer;
          v_monthly_payment := (coalesce(v_item ->> 'monthlyPayment', v_item ->> 'monthly_payment'))::numeric;
          v_valuation_date := (coalesce(v_item ->> 'valuationDate', v_item ->> 'valuation_date'))::date;
        exception when invalid_text_representation or numeric_value_out_of_range then
          raise exception using errcode = '22023', message = 'CRM_INVALID_PAYLOAD';
        end;
        v_asset_name := coalesce(v_item ->> 'assetName', v_item ->> 'asset_name');
        v_currency := coalesce(v_item ->> 'currency', 'TWD')::char(3);
        v_institution_name_ciphertext := coalesce(v_item ->> 'institutionNameCiphertext', v_item ->> 'institution_name_ciphertext');
        v_institution_name_hash := coalesce(v_item ->> 'institutionNameHash', v_item ->> 'institution_name_hash');
        v_address_ciphertext := coalesce(v_item ->> 'addressCiphertext', v_item ->> 'address_ciphertext');
        v_address_hash := coalesce(v_item ->> 'addressHash', v_item ->> 'address_hash');
        v_loan_institution_ciphertext := coalesce(v_item ->> 'loanInstitutionCiphertext', v_item ->> 'loan_institution_ciphertext');
        v_loan_institution_hash := coalesce(v_item ->> 'loanInstitutionHash', v_item ->> 'loan_institution_hash');
        v_notes_ciphertext := coalesce(v_item ->> 'notesCiphertext', v_item ->> 'notes_ciphertext');
        v_notes_hash := coalesce(v_item ->> 'notesHash', v_item ->> 'notes_hash');

        insert into public.client_financial_assets (
          workspace_id,
          client_id,
          asset_kind,
          asset_type,
          asset_name,
          institution_name_ciphertext,
          institution_name_hash,
          estimated_value,
          ownership_share,
          address_ciphertext,
          address_hash,
          loan_amount,
          loan_institution_ciphertext,
          loan_institution_hash,
          loan_interest_rate,
          loan_term_months,
          monthly_payment,
          currency,
          valuation_date,
          notes_ciphertext,
          notes_hash,
          created_by,
          updated_by
        ) values (
          v_workspace,
          v_client_id,
          v_asset_kind,
          v_asset_type,
          v_asset_name,
          v_institution_name_ciphertext,
          v_institution_name_hash,
          v_estimated_value,
          v_ownership_share,
          v_address_ciphertext,
          v_address_hash,
          v_loan_amount,
          v_loan_institution_ciphertext,
          v_loan_institution_hash,
          v_loan_interest_rate,
          v_loan_term_months,
          v_monthly_payment,
          v_currency,
          v_valuation_date,
          v_notes_ciphertext,
          v_notes_hash,
          v_actor,
          v_actor
        ) returning id into v_item_id;
        v_submitted_asset_ids := array_append(v_submitted_asset_ids, v_item_id);
      end if;
    end loop;

    update public.client_financial_assets
    set deleted_at = statement_timestamp(),
        updated_by = v_actor
    where workspace_id = v_workspace
      and client_id = v_client_id
      and deleted_at is null
      and not (id = any(v_submitted_asset_ids));
  end if;

  return v_client_id;
end;
$$;

revoke all on function public.upsert_client_360(jsonb, timestamptz) from public, anon;
grant execute on function public.upsert_client_360(jsonb, timestamptz) to authenticated;

commit;
