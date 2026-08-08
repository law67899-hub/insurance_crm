-- Safe baseline seed. The 2,000-client demo dataset is generated separately
-- by scripts/generate-demo-seed.mjs and must never contain real client data.

insert into public.insurers (id, workspace_id, name, code, is_internal)
select
  '10000000-0000-0000-0000-000000000001'::uuid,
  '00000000-0000-0000-0000-000000000001'::uuid,
  '示範人壽',
  'DEMO',
  false
where exists (
  select 1
  from public.workspaces
  where id = '00000000-0000-0000-0000-000000000001'::uuid
)
on conflict (workspace_id, name) do nothing;

