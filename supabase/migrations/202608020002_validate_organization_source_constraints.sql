-- Validate every additive cross-workspace foreign key after the source and
-- enterprise tables have been created. This is a separate migration so an
-- existing database can be repaired without rewriting migration history.

begin;

alter table public.policy_parties
  validate constraint policy_parties_organization_same_workspace;
alter table public.interactions
  validate constraint interactions_organization_same_workspace;
alter table public.schedules
  validate constraint schedules_organization_same_workspace;
alter table public.service_cases
  validate constraint service_cases_organization_same_workspace;
alter table public.documents
  validate constraint documents_organization_same_workspace;
alter table public.reminders
  validate constraint reminders_organization_same_workspace;
alter table public.organization_contacts
  validate constraint organization_contacts_organization_same_workspace;
alter table public.organization_contacts
  validate constraint organization_contacts_client_same_workspace;
alter table public.policy_members
  validate constraint policy_members_policy_same_workspace;
alter table public.policy_members
  validate constraint policy_members_coverage_same_workspace;
alter table public.policy_members
  validate constraint policy_members_client_same_workspace;
alter table public.client_contacts
  validate constraint client_contacts_client_same_workspace;

commit;
