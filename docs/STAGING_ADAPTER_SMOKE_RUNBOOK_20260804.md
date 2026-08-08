# Staging adapter and website smoke runbook

This gate runs only against the isolated staging Supabase project. It does not
read SQLite, Notion, or any real customer record.

## Why this gate exists

The Supabase security matrix proves database policies and protected RPCs. This
gate proves that the application-side formal adapter can actually read a
workspace-scoped synthetic client and that the website process starts with the
formal provider selected.

`SUPABASE_ACCESS_TOKEN` is the Supabase CLI/Management API token used by the
guarded migration scripts. It is not a PostgREST bearer token. The smoke script
obtains a short-lived Supabase Auth JWT for a new anonymous synthetic user and
keeps that JWT in process memory only. No email address, password, or other PII
is used.

For the current Supabase key format, the `sb_publishable_...` key is sent in
the `apikey` header only during anonymous Auth signup. The returned user JWT is
used as the `Authorization: Bearer ...` value for workspace-scoped PostgREST
requests. Anonymous Sign-Ins must already be enabled in the staging project;
the script does not change that project setting.

If the smoke reports `anonymous_provider_disabled`, open the staging project
in Supabase Dashboard, go to Authentication settings (the exact tab may be
labelled Providers in the current dashboard), turn on Anonymous Sign-Ins, and
save. Then rerun the guarded command. Do not change the production project.

## Preview first

From the `insurance_crm` directory, with the staging variables already loaded:

```powershell
powershell -ExecutionPolicy Bypass `
  -File .\scripts\run-staging-adapter-smoke.ps1 `
  -Preview
```

Review that the project reference is `bzzvawjszhcqtpfvqzxd` (or the currently
approved staging reference), `syntheticOnly` is true, and `realCustomerData`
is false.

## Execute the guarded smoke

```powershell
powershell -ExecutionPolicy Bypass `
  -File .\scripts\run-staging-adapter-smoke.ps1 `
  -ConfirmStaging
```

The script creates one anonymous synthetic Auth user, one owner workspace, and
one synthetic client. It then runs `listClients`, `getClient`, and `getClient360`
through the formal adapter, starts the local website on port 3210, checks the
root and public health routes, and confirms that unauthenticated
`clients.list` is rejected. It does not perform a client write through the
website and does not deploy.

On success, review:

`docs/STAGING_ADAPTER_SMOKE_EVIDENCE_20260804.md`

The synthetic rows are intentionally retained in staging for repeatable
verification. They contain no real customer data and are separate from the
later SQLite/Notion dry-run import.
