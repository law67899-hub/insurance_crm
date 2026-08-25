begin;
create or replace function public.review_message_script_rule(p_workspace_id uuid, p_rule_id uuid, p_activate boolean)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare current_user_id uuid := (select auth.uid()); reviewed_rule public.message_script_recommendation_rules;
begin
  if current_user_id is null or not (select public.has_workspace_role(p_workspace_id, array['owner']::public.app_role[])) then raise exception 'not authorized'; end if;
  update public.message_script_recommendation_rules set reviewed_by=current_user_id, reviewed_at=now(), is_active=p_activate, updated_at=now() where id=p_rule_id and workspace_id=p_workspace_id returning * into reviewed_rule;
  if not found then raise exception 'rule not found'; end if;
  return to_jsonb(reviewed_rule);
end; $$;
revoke all on function public.review_message_script_rule(uuid,uuid,boolean) from public, anon;
grant execute on function public.review_message_script_rule(uuid,uuid,boolean) to authenticated;
commit;
