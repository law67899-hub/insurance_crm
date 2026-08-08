-- Client 360 protected writes.  The RPC is intentionally owner-only and
-- security-invoker so normal Supabase RLS remains part of the authorization
-- path.  No plaintext visit detail is accepted by this function.

begin;

create or replace function public.create_visit_interaction(
  p_workspace_id uuid,
  p_client_id uuid,
  p_occurred_at timestamptz,
  p_subject text,
  p_content text,
  p_outcome text,
  p_next_action text,
  p_next_contact_at timestamptz,
  p_location_kind public.visit_location_kind,
  p_location_ciphertext text,
  p_location_hash text,
  p_attendee_names_ciphertext text,
  p_attendee_names_hash text,
  p_purpose text,
  p_key_needs_ciphertext text,
  p_key_needs_hash text,
  p_recommendation_ciphertext text,
  p_recommendation_hash text,
  p_decision_ciphertext text,
  p_decision_hash text,
  p_consent_confirmed boolean
)
returns setof public.interactions
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  new_interaction public.interactions;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'authentication required';
  end if;

  if not public.has_workspace_role(
    p_workspace_id,
    array['owner']::public.app_role[]
  ) then
    raise exception 'owner role required for protected visit write';
  end if;

  if not exists (
    select 1 from public.clients c
    where c.id = p_client_id
      and c.workspace_id = p_workspace_id
      and c.deleted_at is null
  ) then
    raise exception 'client is not in the requested workspace';
  end if;

  if nullif(btrim(coalesce(p_purpose, '')), '') is null then
    raise exception 'visit purpose is required';
  end if;
  if coalesce(p_consent_confirmed, false) is not true then
    raise exception 'visit consent is required';
  end if;

  if p_location_ciphertext is not null and p_location_ciphertext !~ '^enc:v[0-9]+:' then raise exception 'invalid location ciphertext envelope'; end if;
  if p_attendee_names_ciphertext is not null and p_attendee_names_ciphertext !~ '^enc:v[0-9]+:' then raise exception 'invalid attendee ciphertext envelope'; end if;
  if p_key_needs_ciphertext is not null and p_key_needs_ciphertext !~ '^enc:v[0-9]+:' then raise exception 'invalid needs ciphertext envelope'; end if;
  if p_recommendation_ciphertext is not null and p_recommendation_ciphertext !~ '^enc:v[0-9]+:' then raise exception 'invalid recommendation ciphertext envelope'; end if;
  if p_decision_ciphertext is not null and p_decision_ciphertext !~ '^enc:v[0-9]+:' then raise exception 'invalid decision ciphertext envelope'; end if;
  if p_location_hash is not null and p_location_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then raise exception 'invalid location hash'; end if;
  if p_attendee_names_hash is not null and p_attendee_names_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then raise exception 'invalid attendee hash'; end if;
  if p_key_needs_hash is not null and p_key_needs_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then raise exception 'invalid needs hash'; end if;
  if p_recommendation_hash is not null and p_recommendation_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then raise exception 'invalid recommendation hash'; end if;
  if p_decision_hash is not null and p_decision_hash !~ '^hmac:v[0-9]+:[A-Za-z0-9_-]{32,}$' then raise exception 'invalid decision hash'; end if;

  insert into public.interactions (
    workspace_id, client_id, channel, occurred_at, subject, content,
    outcome, next_action, next_contact_at, created_by
  ) values (
    p_workspace_id, p_client_id, 'visit', p_occurred_at, p_subject, p_content,
    p_outcome, p_next_action, p_next_contact_at, current_user_id
  ) returning * into new_interaction;

  insert into public.interaction_visit_details (
    workspace_id, interaction_id, location_kind,
    location_ciphertext, location_hash,
    attendee_names_ciphertext, attendee_names_hash,
    purpose, key_needs_ciphertext, key_needs_hash,
    recommendation_ciphertext, recommendation_hash,
    decision_ciphertext, decision_hash, consent_confirmed,
    created_by, updated_by
  ) values (
    p_workspace_id, new_interaction.id, p_location_kind,
    p_location_ciphertext, p_location_hash,
    p_attendee_names_ciphertext, p_attendee_names_hash,
    btrim(p_purpose), p_key_needs_ciphertext, p_key_needs_hash,
    p_recommendation_ciphertext, p_recommendation_hash,
    p_decision_ciphertext, p_decision_hash, true,
    current_user_id, current_user_id
  );

  return next new_interaction;
end;
$$;

revoke all on function public.create_visit_interaction(
  uuid, uuid, timestamptz, text, text, text, text, timestamptz,
  public.visit_location_kind, text, text, text, text, text, text, text,
  text, text, text, text, boolean
) from public, anon;
grant execute on function public.create_visit_interaction(
  uuid, uuid, timestamptz, text, text, text, text, timestamptz,
  public.visit_location_kind, text, text, text, text, text, text, text,
  text, text, text, text, boolean
) to authenticated;

commit;
