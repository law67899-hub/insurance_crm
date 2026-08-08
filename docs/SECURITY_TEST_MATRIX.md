# Supabase 安全測試矩陣

本矩陣只使用合成假資料。遠端 Project Ref、真實客戶資料、Database
password、service role 與 LINE Token 均不屬於此階段。

| ID | 測試 | 預期結果 | 階段 |
|---|---|---|---|
| A01 | anon 查詢／新增／修改任一 CRM 表 | 無資料或拒絕；不得取得任何列 | 本機 Supabase runtime |
| A02 | owner A 操作 workspace A | 查詢、新增、修改與 soft-delete 成功 | 本機 Supabase runtime |
| A03 | owner B／非成員存取 workspace A | 查詢為空；新增、修改失敗 | 本機 Supabase runtime |
| A04 | advisor、read_only、ai_service 直接修改 | 全部失敗；僅 owner 可異動 | 本機 Supabase runtime |
| A05 | ai_service 直接讀 base tables | 失敗；只能呼叫白名單 RPC | 本機 Supabase runtime |
| A06 | workspace A 子列關聯 workspace B 父列 | 複合 FK 拒絕 INSERT／UPDATE | 本機 Supabase runtime |
| A07 | INSERT／UPDATE／soft-delete | 每次各產生一筆 append-only audit | 本機 Supabase runtime |
| A08 | 修改／刪除 audit_logs | 拒絕；audit 不含原始敏感值 | 本機 Supabase runtime |
| A09 | 更新有 updated_at 的業務表 | updated_at 自動增加 | 本機 Supabase runtime |
| A10 | 兩位同名客戶只用姓名查詢 | 無此 RPC；不得回傳客戶詳情 | 靜態＋runtime |
| A11 | 客戶 UUID＋生日或電話末四碼 | 僅驗證相符者回傳最小欄位 | 本機 Supabase runtime |
| A12 | 明文身分證、健康資料、Token、LINE 訊息 | CHECK constraint 拒絕 | 本機 Supabase runtime |
| A13 | DELETE 客戶、家戶、保單、文件 | hard delete 拒絕，改走狀態／時間欄位 | 本機 Supabase runtime |
| A14 | `pnpm db:push` | fail closed，不執行 MySQL Drizzle | 靜態／本機 |
| A15 | 非 owner LINE user 傳入 webhook | 不查 CRM、不回敏感資訊、不發送客戶 | 尚未實作，阻擋部署 |
| A16 | 任意 outbound LINE 目標不是 owner | 403／不呼叫 Messaging API | 尚未實作，阻擋部署 |

## Gate 順序

1. `pnpm schema:validate`
2. `pnpm db:push` 必須以非零狀態拒絕
3. `npm run security:test:local` 啟動 Supabase、重建 DB 並執行
   `supabase/tests/0003_security_hardening_test.sql`
4. SQL／REST 身分矩陣：anon、owner A、owner B、advisor、read_only、ai_service
5. App API IDOR 測試
6. Mock LINE signature、owner allowlist 與 outbound target 測試

LINE webhook 與 owner allowlist 尚未有 runtime 實作，因此 A15、A16
必須維持 `NOT IMPLEMENTED / FAIL`，不得視為安全測試通過。
