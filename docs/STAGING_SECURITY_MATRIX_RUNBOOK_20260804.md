# Staging Supabase 安全矩陣執行說明

## 為什麼不能使用 `supabase test db --linked`

Supabase CLI 的 `test db` 只接受 pgTAP 測試；本專案目前的四個安全 SQL 是以 `psql` assertion 撰寫，使用 `begin`、`raise exception` 與檔案尾端 `rollback`。直接使用 `test db` 會得到 `No plan found in TAP output`，不代表 RLS 測試失敗。

測試檔已改成使用 session-local 的 `pg_temp` helper，不再要求 hosted staging database role 建立永久 `test` schema。實際執行使用 `supabase db query --linked`。

## 執行方式

先執行非變更預覽：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.ps1 -Preview
```

確認預覽中的 `projectRef` 是隔離的 staging 專案後，才執行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-staging-security-matrix.ps1 -ConfirmStaging
```

runner 會先確認 migration dry-run 顯示 `Remote database is up to date`，再逐一執行：

- `0003_security_hardening_test.sql`
- `0004_organization_source_completeness_test.sql`
- `0005_client_360_security_test.sql`
- `0006_client_360_secure_write_rpc_test.sql`

每個檔案只使用 synthetic identities／synthetic rows，並以 `ROLLBACK` 結束；不會讀取 SQLite、不會呼叫 Notion，也不會進行正式部署。成功結果會寫入遮罩後的 `docs/STAGING_SECURITY_EVIDENCE_20260804.md`。

## 成功條件

必須同時看到以下四個 PASS marker：

```text
SECURITY TEST MATRIX PASSED
ORGANIZATION SOURCE COMPLETENESS MATRIX PASSED
CLIENT 360 SECURITY MATRIX PASSED
CLIENT 360 SECURE WRITE RPC MATRIX PASSED
```
