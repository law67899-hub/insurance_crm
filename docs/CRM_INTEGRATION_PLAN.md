# CRM 整合開發計畫

狀態：MVP-0 已完成（本機合成資料驗證）

本批驗證：工作總覽、客戶搜尋、客戶詳情、聯繫待辦建立／回讀；公司 CRM 原始資料未寫入。

## 產品主體

`insurance_crm` 是正式產品主專案。舊 `mycrm` 保留為：

- 舊版客戶工作台 UX 參考
- 公司 CRM 匯出資料的唯讀來源
- 欄位映射與匯入驗證的 legacy adapter 來源

不把兩個資料夾直接拼接，也不讓舊 SQLite 與新資料庫雙向寫入。

## MVP-0 交付範圍

第一批先完成可操作的日常 CRM 工作台：

- 工作總覽與今日服務節奏
- 客戶列表、搜尋、建立、編輯
- 客戶詳情與顧問備註
- 聯繫待辦建立與查詢
- 新版 Dashboard 導航
- 開發合成資料模式

開發合成資料模式只能在非 production 且同時設定：

```text
CRM_DEMO_MODE=true
VITE_CRM_DEMO_MODE=true
```

此模式不讀取公司 CRM、不連接正式資料庫、不繞過正式部署的權限邏輯。

## 舊版流程對應

| 舊 mycrm 流程 | MVP-0 新版落點 |
|---|---|
| 工作總覽 | `Home.tsx` |
| 客戶搜尋／列表 | `ClientsPage.tsx` |
| 客戶摘要／備註 | `ClientDetailPage.tsx` + `clients.notes` |
| 待辦任務 | `schedules` router，暫以聯繫待辦呈現 |
| 活動紀錄 | 下一批拆成 `interactions`／`service_cases` |
| 保障機會 | 下一批接入保單與保障缺口模型 |

## 範圍決策：個人、家戶與企業資料一起建模

保單、家戶、企業客戶與企業保單不是後續可任意加上的附屬功能；它們會影響客戶 ID、保單關係人、權限與匯入去重。因此在正式 PostgreSQL schema 與 mapping preview 階段必須同時納入：

- 個人客戶：`person`／`client_contacts`。
- 家戶：獨立 `household` 與成員關係，不只用兩人 pair 代替。
- 企業客戶：獨立 `organization`、公司聯絡人與角色；`clients.company` 只能當過渡文字，不能當企業主檔。
- 個人與企業保單：共用 `policies`，透過 `policy_parties`／`policy_members` 表達要保人、被保險人、付款人、受益人與企業員工保障關係。

現有公司 CRM 來源有 `客戶.服務單位`，但沒有獨立企業主檔；因此不能把服務單位文字自動當成正式企業，必須先產生企業候選清單、去重與人工確認。現有 `保單`／`保單關係人` 可作為個人與企業保單的來源映射，但目前仍只是 preview，尚未匯入。

## 正式匯入流程

```text
公司 CRM 唯讀副本
  -> schema/欄位盤點
  -> staging
  -> identity resolution / 去重
  -> mapping preview
  -> 人工確認
  -> idempotent commit
  -> audit receipt
```

正式匯入前必須完成：

1. 原始副本 SHA-256 基準。
2. 客戶、保單、關係人、家戶、聯絡資料的欄位映射。
3. 同名、缺少識別資料、關係衝突與重複保單報告。
4. 小批次匯入、筆數核對與抽樣人工核對。
5. 回復演練與 audit log readback。

## Legacy adapter 0.2（schema-only + full field catalog）

本批已加入 `scripts/legacy_crm_mapping_preview.py`：

- 以 SQLite `mode=ro` 開啟來源。
- 只讀取表名、欄位定義、列數與檔案 SHA-256；企業候選摘要只在本機聚合 `客戶.服務單位`，輸出來源檔加鹽後的 pseudonymous key，不輸出原始值。
- 對身分識別碼、保單號碼、聯絡內容與原始 JSON 標記加密、雜湊或隔離要求。
- 缺少欄位或未定義來源表會標記 `needs_review`，不允許直接匯入。
- 六張表的 81 個來源欄位都有明確落點或隔離規則，詳見：[LEGACY_CRM_FIELD_CATALOG.md](./LEGACY_CRM_FIELD_CATALOG.md)。
- 正式資料模型 migration：[202608020001_organizations_and_source_completeness.sql](../supabase/migrations/202608020001_organizations_and_source_completeness.sql)。
- 報告：[LEGACY_CRM_MAPPING_PREVIEW.json](./LEGACY_CRM_MAPPING_PREVIEW.json)。

目前公司 CRM schema-only preview 已確認 6 張來源表、15,062 列；企業候選只提供去識別化 key。這只是映射審查證據，不是匯入核准。

## 本機 PostgreSQL／RLS runtime gate

本機 Docker Supabase `insurance-crm-local` 已套用 `202608020001` 與 `202608020002` migration，並已將版本寫入本機 `supabase_migrations.schema_migrations`。新增的 48 個 same-workspace constraint 目前全部 `validated=true`。以下兩套 synthetic matrix 都通過，測試最後會 rollback：

- `supabase/tests/0003_security_hardening_test.sql`
- `supabase/tests/0004_organization_source_completeness_test.sql`

其中 `202608020002_validate_organization_source_constraints.sql` 是為了把第一版新增的 `NOT VALID` 複合外鍵完成正式驗證，避免只測到「拒絕錯誤」卻漏掉 constraint 尚未 validated 的部署風險。

可用 [run-local-supabase-tests.ps1](../scripts/run-local-supabase-tests.ps1) 重跑。新矩陣涵蓋企業工作區隔離、企業聯絡人、企業保單關係人、`policy_members`、個人聯絡資料、owner／advisor／read_only／ai_service 權限、跨 workspace 複合外鍵、敏感資料 envelope、來源 staging owner-only 與企業 hard delete 防護。

這仍是本機 synthetic runtime 證據；尚未對正式 Supabase project 或正式客戶資料執行 migration。

## 下一批次

1. 將 `interactions`、`service_cases` 與 `client_tags` 接到網站。
2. 以完整欄位目錄將公司 CRM 六張來源表映射到正式 PostgreSQL 模型；先做 staging，再做 identity resolution。
3. 完成保單主檔、主附約、保單關係人與家戶頁面。
4. 將目前 MySQL/Drizzle 開發路徑替換為正式 PostgreSQL/Supabase adapter。
5. 以合成資料完成 App API IDOR 與瀏覽器流程測試。
6. 再接網站內 AI，最後接 LINE owner-only webhook。

## 不可違反的開發規則

- 不修改公司 CRM 原始資料。
- 不把真實個資放進 demo seed、fixture、截圖或測試輸出。
- 不讓前端直接取得原始敏感欄位。
- 不用 AI 回覆代替權限判斷。
- 每次正式匯入與業務寫入都要有 audit receipt。
- build 通過不等於功能完成；必須有瀏覽器互動證據。
