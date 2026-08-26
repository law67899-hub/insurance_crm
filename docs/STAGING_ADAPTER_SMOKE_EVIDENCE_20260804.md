# Staging Adapter and Website Smoke Evidence

- Status: PASSED
- Environment: staging
- Project reference: bzzvawjszhcqtpfvqzxd
- Generated at (UTC): 2026-08-26T12:57:14.2254927Z
- Data mode: pre-authenticated staging test JWT, synthetic workspace, clients, and household only
- No anonymous signup, email address, password, or other PII is used
- Notion: read-only; no Notion operation is invoked
- Real customer data: not used

## Checks

- Pre-authenticated Supabase Auth JWT used without exposing it in output
- Formal Supabase adapter listClients/getClient/getClient360: PASS
- Formal Supabase household list/get tree: PASS
- Website root HTTP 200: PASS
- Public system.health and auth.me routes: PASS
- Authenticated households.list returned the synthetic household: PASS
- Unauthenticated clients.list rejected with 401/403: PASS

The synthetic staging rows are retained for repeatable staging verification; they contain no real customer data.
