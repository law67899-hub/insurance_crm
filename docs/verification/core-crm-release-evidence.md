# Core CRM Release Evidence

更新日期：2026-08-26  
分支：`codex/crm-line-sales-integration`  
環境：staging／本機 synthetic；沒有正式部署

這份索引把「已驗證」和「尚未執行／尚未授權」分開記錄，不把單一測試結果當成正式上線證明。

## 目前已通過

| 層級 | 狀態 | 證據 |
| --- | --- | --- |
| 本機單元與整合測試 | `passed` | 41 個 test files、153 個 tests 通過 |
| TypeScript 型別檢查 | `passed` | `npm.cmd run check` |
| Schema／RLS 靜態檢查 | `passed` | `npm.cmd run schema:validate`；27 tables，RLS baseline present |
| Production build | `passed` | `npm.cmd run build`；頁面已產生 route chunks |
| 本機 security matrix | `passed` | release gate run mode 內的 `npm.cmd run security:test:local` |
| 本機 Vector／Analytics | `passed` | `scripts/check-vector-runtime.ps1`；healthy、無重啟、無近期 sink error |
| staging 訊息庫匯入 | `passed` | [MESSAGE_LIBRARY_STAGING_EVIDENCE.md](../MESSAGE_LIBRARY_STAGING_EVIDENCE.md) |

## 仍然阻擋正式部署

| 項目 | 狀態 | 原因 |
| --- | --- | --- |
| Supabase 四個 SECURITY DEFINER Advisor 警示 | `accepted_staging_exception` | 使用者已批准 staging 保留 owner-only 原子匯入 RPC；正式環境仍需風險登錄與安全審查 |
| Leaked Password Protection | `not_configured` | 需由管理者在 Supabase Dashboard 的 Auth 安全設定開啟 |
| 登入後網站／message-library smoke | `not_run` | 需要新鮮 staging JWT；過期 token 不得重複使用 |
| Bundle budget 與 Playwright E2E | `not_run` | 目前分支尚未建立對應 runner，不能把一般 build 當作 E2E 證明 |
| Hosted Supabase Logs／Analytics synthetic readback | `not_run` | 目前只讀到空的 API/Auth log 結果；尚未完成專用合成事件回讀 |
| 正式部署 | `not_authorized` | 使用者尚未另行批准 |
| 真實客戶資料匯入 | `not_authorized` | 使用者明確限制為 staging／合成資料 |

## Release gate preview

執行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-core-crm-release-gate.ps1 -Preview
```

Preview 只列出檢查計畫，不執行命令；輸出固定保留：

- `staging.status = not_run`
- `deployment = not_authorized`
- `realImport = not_authorized`
- `readyForDeployment = false`

完整執行模式：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\run-core-crm-release-gate.ps1 -Run
```

若任何本機必要檢查失敗，腳本會以 `RELEASE_GATE_LOCAL_GATE_FAILED` 結束；Vector 不健康時會以 `RELEASE_GATE_VECTOR_UNHEALTHY` fail-closed。

## 變更邊界

- 沒有修改 Notion。
- 沒有寫入真實客戶資料。
- 沒有發送 LINE、廣播或主動外送。
- 沒有執行正式部署。
