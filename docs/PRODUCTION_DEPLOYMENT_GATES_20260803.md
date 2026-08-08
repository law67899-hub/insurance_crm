# 正式部署前閘門

本文件是本批 CRM 開發的部署門檻。未全部通過前，不進行正式部署，也不匯入真實客戶資料。

## 已完成的本機驗證

- 客戶 360：基本資料、經歷／學歷、財務、地址、金融資產、不動產與貸款欄位。
- 正式 Supabase adapter：客戶、家戶、保單與保單關係資料的唯讀讀取路徑。
- 拜訪／互動紀錄：透過安全 RPC 寫入；敏感明細使用 AES-GCM 加密與 HMAC 查找雜湊。
- SQL/RLS：0003、0004、0005、0006 矩陣均已通過；所有測試資料均為 synthetic 並在交易中 rollback。
- Mapping preview：read-only dry-run，15,062 筆候選資料，實際匯入 0 筆；後續必須人工審核並明確批准。
- Notion：只做 search/fetch 欄位比對，未對任何 Notion 資料庫執行建立、更新、刪除或查詢寫入。

## 部署前仍需通過

1. 在目標 Supabase 專案套用 migration，使用正式登入角色重跑 RLS、owner-only RPC、audit log 與 fail-closed 矩陣。
2. 設定並驗證 `CRM_FIELD_ENCRYPTION_KEY`；不得把明文個資或金鑰放進程式碼、log、Git 或前端 bundle。
3. 在 Windows Docker Desktop 完成 Vector 的 Docker log source 連線設定。Supabase CLI 的本機 Vector 需要 Docker daemon socket；目前 `127.0.0.1:2375` 未開放，因此 Vector 會反覆重啟並無法讀取 Docker logs。啟用前須由管理者確認 Docker Desktop 的安全設定，或提供等效的受保護 socket；完成後重新執行 `scripts/check-vector-runtime.ps1`。
4. 設定正式 Analytics endpoint／website id，並處理前端 bundle code-splitting 警告。
5. 部署後執行 HTTP/API、登入權限、客戶 360、家戶、保單、互動／拜訪、提醒、排程、理賠、企業與設定頁 smoke test。
6. 由業務負責人對 mapping preview 結果做人工審核，另行明確批准後才可執行真實資料匯入。

## 執行順序

```text
本機測試與 schema
  -> 目標 Supabase migration/RLS
  -> 加密與權限 readback
  -> Vector/Analytics runtime
  -> build/package/deploy
  -> 部署後 smoke test
  -> 人工批准後才可 import
```

