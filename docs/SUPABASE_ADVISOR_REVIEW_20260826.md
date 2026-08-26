# Supabase Advisor Review（2026-08-26）

## 範圍

- 專案：`insurance-crm-dev`
- Project ref：`bzzvawjszhcqtpfvqzxd`
- 環境：staging；只使用合成資料
- 本次沒有修改 Notion、沒有發送 LINE、沒有部署正式環境

## 最新讀取結果

Supabase Advisor 回報 5 個 SECURITY 警示：

1. `create_message_script_import_preview(...)`
2. `approve_message_script_import(...)`
3. `apply_message_script_import(...)`
4. `fail_message_script_import(...)`
5. Auth 的 leaked-password protection 尚未啟用

另有 163 個 PERFORMANCE `INFO` 項目（未建立索引的 foreign key 與尚未使用的 index）。這些是後續效能整理項目，不是本輪 staging 匯入失敗。

## 四個 SECURITY DEFINER 警示的判定

這四個函式是訊息庫匯入的原子操作：需要一次完成預覽、核准、套用或失敗標記，並在資料庫內重新驗證目前登入者與 workspace owner。它們目前具備以下限制：

- `search_path` 固定為 `public, pg_temp`
- 函式內明確驗證 `auth.uid()` 與 workspace owner
- `public`、`anon` 不可執行；只有 `authenticated` 可呼叫
- 匯入 receipt 不提供直接的 authenticated INSERT／UPDATE／DELETE
- `0003`–`0010` 全部安全測試通過

使用者已批准**方案 A：staging 保留目前的 owner-only RPC 設計**。因此不撤銷 `authenticated` 的 EXECUTE，也不把函式改成 invoker；那會破壞目前已驗證的匯入 API 契約。

這不是把警示隱藏，而是將它列為「有明確 owner 驗證、已批准的 staging 刻意例外」。正式環境仍需重新檢視是否要設計替代的伺服器端私有通道並新增回歸測試：

- 保留此設計，完成正式安全審查並將例外納入正式風險登錄；或
- 改為未暴露於 PostgREST 的私有 schema／伺服器端通道，再重新跑完整安全矩陣。

批准範圍：staging synthetic message-library import；不延伸為正式部署或真實資料匯入授權。

官方說明：[Supabase database linter（0029）](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)。

## Leaked-password protection

此項仍未處理。它是 Supabase Auth 專案設定，需在 Dashboard 的 Authentication／賬戶安全設定中由管理者開啟；目前沒有透過程式或 migration 自動修改。開啟前應確認 staging 測試帳號的密碼符合新規則，再重新讀取 Advisor 確認警示消失。

官方說明：[Password strength and leaked password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)。

## 結論

- Advisor 已完成讀取與分類；沒有做未經批准的權限放寬或收緊。
- Staging 訊息庫仍維持已驗證的 1,224 筆、A10 14 節、9 個未啟用規則。
- 這份文件不是「正式部署通過」證明；正式環境仍需完成安全決策、Auth 設定、登入後網站 smoke test、備份／回復與正式 release gate。
