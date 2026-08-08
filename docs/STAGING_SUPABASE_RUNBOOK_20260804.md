# Staging Supabase 執行手冊

## 目的

本手冊把目前已通過的本機 CRM 安全流程推進到隔離的 staging Supabase。staging 只使用 synthetic seed，不包含真實客戶資料；Notion 維持 search/fetch 唯讀，不執行任何寫入。

## 安全閘門

遠端 staging 指令必須同時滿足：

- `CRM_ENV=staging`
- `CRM_DATA_PROVIDER=supabase`
- `SUPABASE_PROJECT_REF`、`SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_ACCESS_TOKEN` 已在本機 secret manager 或 process environment 設定
- `CRM_FIELD_ENCRYPTION_KEY` 是 32 bytes，以 64 位 hex 或 32-byte base64 表示
- `SUPABASE_URL` 是 HTTPS 且不是 localhost、127.0.0.1 或其他本機位址

任何一項不符合，腳本都會 fail-closed；腳本只會輸出 project reference、URL host 與 secret presence，不會輸出 secret 值。

## 1. 執行 preflight

```powershell
$env:CRM_ENV = "staging"
$env:CRM_DATA_PROVIDER = "supabase"
powershell -ExecutionPolicy Bypass -File scripts/check-staging-supabase.ps1
```

預期輸出是單行 JSON，包含 `environment=staging`、`provider=supabase`、`projectRef`、`urlHost` 與各 secret 的 presence；不應出現任何完整 key/token。

## 2. Migration gate

Migration runner 必須再要求明確的 `-ConfirmStaging`，且只允許 `db push --linked`。不可使用 `db reset`、seed、import，也不可呼叫 Notion API。

```powershell
powershell -ExecutionPolicy Bypass -File scripts/apply-staging-migrations.ps1 -Preview
powershell -ExecutionPolicy Bypass -File scripts/apply-staging-migrations.ps1 -ConfirmStaging
```

只有在確認 project reference 是隔離 staging 專案後，才可執行第二行。

## 3. 驗證順序

1. migration readback：確認所有正式 migration 已套用。
2. role matrix：驗證 anon、owner、advisor、read_only、ai_service。
3. secure write RPC：驗證拜訪紀錄與敏感欄位寫入。
4. adapter smoke：確認 `CRM_DATA_PROVIDER=supabase` 時不會回退 demo store。
5. website smoke：確認 dashboard、客戶、家戶、保單、企業、理賠、提醒、排程與設定頁。
6. mapping dry-run：確認 `importedRows=0` 後停在人工審核。

## 禁止事項

- 不把任何 API key、service-role key、access token 或 encryption key 寫進 Git、文件、截圖或對話。
- 不修改 Notion database。
- 不匯入 `國泰CRM客戶資料.sqlite` 的真實 rows。
- 不在此流程執行正式部署。
- 本機 Vector 的 Docker `2375` 無 TLS 設定只供本機驗證；正式環境需改用 TLS、受保護 socket 或隔離 CI/Linux runner。
