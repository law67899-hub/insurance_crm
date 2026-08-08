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
requires `SUPABASE_AUTH_JWT`, a pre-authenticated JWT for a staging test user,
and keeps that JWT in process memory only. No anonymous signup, email address,
password, or other PII is used.

For the current Supabase key format, the `sb_publishable_...` key is sent in
the `apikey` header. The pre-authenticated staging JWT is used as the
`Authorization: Bearer ...` value for workspace-scoped PostgREST requests.
Anonymous Sign-Ins are intentionally disabled in staging and production-like
environments.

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

The script uses the supplied staging test identity to create one owner
workspace and one synthetic client. It then runs `listClients`, `getClient`, and `getClient360`
through the formal adapter, starts the local website on port 3210, checks the
root and public health routes, and confirms that unauthenticated
`clients.list` is rejected. It does not perform a client write through the
website and does not deploy.

On success, review:

`docs/STAGING_ADAPTER_SMOKE_EVIDENCE_20260804.md`

The synthetic rows are intentionally retained in staging for repeatable
verification. They contain no real customer data and are separate from the
later SQLite/Notion dry-run import.
