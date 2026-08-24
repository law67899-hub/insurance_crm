# Staging Security Evidence

- Status: PASSED
- Environment: staging
- Project reference: bzzvawjszhcqtpfvqzxd
- Generated at (UTC): 2026-08-24T20:47:22.4007494Z
- Data mode: synthetic test rows only; each matrix ends with ROLLBACK
- Notion: read-only; no Notion operation is invoked

## Checks

- Migration dry-run: remote database is up to date
- SQL transport: db query --linked
- Synthetic identities: owner, advisor, read_only, ai_service
- 0003_security_hardening_test.sql: PASS
- 0004_organization_source_completeness_test.sql: PASS
- 0005_client_360_security_test.sql: PASS
- 0006_client_360_secure_write_rpc_test.sql: PASS
- 0007_advisor_security_hardening_test.sql: PASS
- 0008_advisor_private_rpc_boundaries_test.sql: PASS
- 0009_client360_operational_test.sql: PASS
