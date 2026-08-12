# CRM 核心營運版整合設計

- 日期：2026-08-12
- 狀態：整體設計已由使用者核准，等待書面規格複核
- 實作策略：策略 1，依垂直功能切片分波完成
- 工作分支：`codex/household-family-tree-implementation`

## 1. 文件定位

本文件是目前 CRM 網站核心功能整合的主要設計依據，涵蓋客戶 360、家戶與家族樹、保單群組、提醒、排程、理賠、企業客戶、設定、正式 Supabase adapter 與上線閘門。

以下既有文件仍保留作為子領域細節參考：

- `2026-08-12-household-family-tree-design.md`
- `2026-08-12-policy-coverage-groups-design.md`

若既有文件與本文件衝突，以本文件為準。既有的家族樹單項實作計畫不得直接執行；必須在本文件經使用者書面複核後，另建一份涵蓋全部垂直切片的整合實作計畫。

## 2. 目標與完成定義

### 2.1 目標

建立一套可在正式 Supabase/PostgreSQL 路徑運作的保險 CRM 核心營運網站，使使用者能在一致的介面中管理：

- 個人客戶與完整客戶 360 資料
- 家戶成員、親屬關係與每戶一棵傳統世代家族樹
- 主約、附約、關係人與保單群組
- 提醒與排程
- 理賠案件與 Google Drive 附件連結
- 企業客戶、聯絡人與企業保單
- 權限、LINE、通知與匯入檢視設定

### 2.2 本階段完成定義

「完成」必須同時包含資料結構、正式 API、Supabase adapter、畫面、權限、安全測試及瀏覽器操作驗證；只有畫面、demo 資料、靜態檢查或單一 API 200 均不視為完成。

### 2.3 本階段不做

- 不匯入任何真實客戶資料。
- Notion 僅能唯讀查核，不得修改。
- 不正式部署，不推送 GitHub；兩者都需另行取得使用者批准。
- 不啟用 LINE 對客戶回覆、主動推播或群發。
- 不連接 Google／Outlook 行事曆。
- 不建立正式理賠案件，也不批次整理既有 Google Drive 檔案。
- 不在本階段決定客戶代碼、理賠案件編號或 Drive 資料夾自動命名規則。

## 3. 整體架構

```mermaid
flowchart LR
    UI["React CRM 網站"] --> API["tRPC API"]
    API --> SVC["CRM 領域服務"]
    SVC --> REPO["Repository 介面"]
    REPO --> DEMO["Demo adapter"]
    REPO --> SUPA["Supabase adapter"]
    SUPA --> DB["PostgreSQL + RLS + RPC"]
    SVC --> DRIVE["Google Drive adapter"]
```

### 3.1 分層原則

- 頁面只使用 tRPC DTO，不直接知道目前是 demo 或 Supabase。
- 伺服器依 `CRM_DATA_PROVIDER` 選擇 adapter。
- Demo 與 Supabase 必須回傳相同 DTO；不得在頁面散布 provider 判斷。
- Staging 或 production 若 Supabase 設定不完整，系統必須停止並明確報錯，不得靜默退回 demo。
- 瀏覽器只持有 Supabase publishable key 與使用者 JWT，永遠不得取得 service role key、資料庫密碼或欄位加密金鑰。
- Google Drive 存取由獨立 adapter 負責；CRM 資料庫只保存 Drive ID 與案件關聯，不複製附件內容。

### 3.2 模組邊界

每個模組應具備可獨立理解與測試的：

1. DTO 與驗證規則
2. repository 介面
3. demo adapter
4. Supabase adapter
5. 領域服務與交易規則
6. tRPC router
7. React 畫面與狀態
8. 單元、契約、安全及瀏覽器測試

## 4. 交付策略與波次

採「策略 1：垂直切片」，每一波都完成資料、API、畫面與驗證，避免先做大量畫面後才補正式資料路徑。

### Wave 1：客戶 360 與儀表板

- 建立共用 repository／provider 邊界。
- 統一客戶清單、客戶新增／編輯與 Client 360 DTO。
- 接通基本資料、財務、資產、貸款與拜訪紀錄的正式 Supabase 路徑。
- 儀表板改用真實授權資料計算 KPI、近期工作與快捷操作。

### Wave 2：家戶與家族樹

- 完成家戶 CRUD、家戶成員與親屬關係。
- 完成每個家戶一棵傳統世代樹。
- 支援父母、配偶、手足、子女、祖父母與孫子女關係。

### Wave 3：保單群組、主約與附約

- 完成保單群組建立流程。
- 完成主約與多筆附約的巢狀呈現。
- 鎖定同群組的保險公司與要保人，保留被保險人及核准欄位的例外覆寫能力。

### Wave 4：提醒、排程與理賠

- 完成提醒生命週期及自動提醒去重。
- 完成排程新增、修改、狀態與日／週／月檢視。
- 完成理賠案件狀態流程及 Google Drive Picker 連結。

### Wave 5：企業客戶、企業保單與設定

- 完成企業客戶、聯絡人與企業保單。
- 完成權限、LINE、通知與匯入檢視設定頁。
- 本波不建立企業被保險人完整名冊。

### Wave 6：整合品質與發布前驗證

- 響應式版面、鍵盤操作、焦點與可及性。
- 跨模組整合、安全矩陣與 staging synthetic smoke test。
- 完成所有正式部署閘門，但不在未獲批准時部署或匯入資料。

## 5. 頁面與使用流程

### 5.1 儀表板

- 顯示授權範圍內的真實客戶、有效保單、待辦、近期排程及理賠 KPI。
- 顯示即將到期保單、生日、應拜訪客戶、待處理理賠與逾期事項。
- 提供新增客戶、建立保單、建立提醒及建立排程快捷操作。
- 每個數字必須能追溯至 API 查詢，不能使用前端硬編碼。

### 5.2 客戶清單與 Client 360

客戶首頁統一為四個主要分頁：

1. 基本資料／財務狀況／資產與貸款
2. 家戶關係／家族樹
3. 名下保單
4. 拜訪與服務紀錄

基本資料與表單規則：

- 身份證字號排列在生日之前。
- 生日在畫面顯示民國年，送入 API 前轉為 ISO 西元日期；資料庫只保存 ISO 日期。
- 新增公司電話欄位。
- 保留手機、信箱、家電、住家地址、公司地址、服務單位、職稱、工作內容、學歷與兵役。
- 職業類別與職業職級在畫面合併為一個可搜尋選擇器；資料仍拆存職業代碼、名稱與職級。
- 財務資料涵蓋婚姻、工作年收入、其他年收入、金融資產、不動產、個人總資產、家庭年所得、家庭總資產及往來銀行。
- 資產明細可記錄地址、類型、估值、貸款金額、貸款銀行、利率、期限與備註。
- 個人總資產由金融資產與不動產加總，不能由前端任意覆寫；家庭總資產保留為客戶申報值，並清楚標示其統計日期，避免把尚未完整建檔的家人資產誤當成可自動加總資料。
- 敏感拜訪內容只透過受控 RPC 加密寫入。

### 5.3 家戶與傳統家族樹

- 每個家戶只顯示一棵樹，世代由上往下排列。
- 可從客戶或家戶頁新增已存在客戶、待建檔人物或外部家屬。
- 新增父母、配偶或子女關係時，同一交易建立其反向關係。
- 由基本關係推導手足、祖父母與孫子女，不重複保存可推導邊。
- 禁止自己連自己、重複關係、跨 workspace 關係與會造成祖先循環的關係。
- 未知或尚未確認的關係標示為待確認，不自行猜測。
- 關係變更採歷史保留／封存，不直接抹除稽核軌跡。

### 5.4 保單管理

新增保單採三步驟：

1. 建立保單群組：保險公司、要保人、保單號碼、投保日期及共用資料。
2. 建立主約：險種、被保險人、保額／計劃、保費、年期、繳別及價值資料。
3. 視需要新增一筆或多筆附約。

呈現規則：

- 清單先顯示保單群組及主約摘要，附約以可展開的下拉區域呈現。
- 同一群組的保險公司與要保人固定一致，附約不重複輸入。
- 附約通常繼承群組／主約預設值；被保險人可以不同，險種、保額／計劃、保費本來就是各保障項目的獨立資料。
- 附約可例外覆寫投保／生效日期、年期及繳別；保險公司、要保人與保單號碼永遠不能在附約覆寫。畫面必須清楚標示已覆寫的欄位。
- 主約刪除、封存或變更時，系統必須顯示對附約的影響並要求確認。

### 5.5 提醒

- 支援新增、編輯、完成、延後及取消。
- 支援保單續期、生日、應拜訪與理賠追蹤等來源型提醒。
- 自動提醒以 workspace、來源類型、來源 ID、提醒日期形成去重鍵。
- 正式狀態只有 `pending`、`completed`、`cancelled`；「延後」是修改到期時間並寫入稽核，不新增另一個模糊狀態。
- 本階段只提供站內提醒，不寄信、不推 LINE。

### 5.6 排程

- 支援清單、日、週、月檢視。
- 支援新增、編輯、取消、完成及改期。
- 可連結個人客戶或企業客戶。
- 正式狀態只有 `scheduled`、`completed`、`cancelled`；改期保留原時間與操作者稽核。
- 完成排程可在同一交易建立對應互動／拜訪摘要，避免排程與服務紀錄不一致。

### 5.7 理賠

- 正式案件資料使用 `service_cases`、`claim_details` 與 `case_status_history`。
- 狀態轉換透過受控 RPC，狀態與歷史紀錄必須在同一交易完成。
- 正式狀態為 `draft`、`submitted`、`supplement_required`、`under_review`、`approved`、`partially_approved`、`rejected`、`paid`、`closed`。允許的主流程是草稿送件、送件／補件進入審核、審核要求補件或作成結果、核准案件給付後結案、拒賠案件直接結案；已結案案件只有 owner 能在填寫原因後重新開啟為審核中。
- 附件繼續存放在使用者的 Google Drive；CRM 只保存 Drive 檔案／資料夾 ID、檔案類型、案件關聯及稽核資訊。
- 個人理賠根目錄為 `02.保戶資料/01理賠案例/保戶`。
- 企業理賠根目錄為 `02.保戶資料/01理賠案例/企業客戶理賠`。
- `同業協助代送案件` 與 `學團理賠` 本輪不納入自動管理。
- 使用者透過 Google Drive Picker 選取既有檔案或資料夾；開啟前仍需重新確認 CRM workspace 權限。
- 不建立公開分享連結，OAuth refresh token 只能在伺服器端加密保存。
- 目前只能把已確認的列出／讀取能力當成設計依據；執行任何 live synthetic 上傳前，必須另外驗證所連接帳號對指定「我的雲端硬碟」資料夾具有新增與編輯權限。
- 開發期間 Drive 維持唯讀並使用 mock adapter；若要執行 synthetic 上傳測試，必須另行取得明確批准。

### 5.8 企業客戶與企業保單

- 企業頁包含基本資料、統編、地址、產業、主要聯絡人、往來摘要及企業保單。
- 聯絡人與企業分離保存，可標示角色與主要聯絡人。
- 企業保單沿用正式保單模型並連回 organization。
- 本階段不建立企業團險完整被保險人名冊，只保留未來擴充的 `policy_members` 邊界。

### 5.9 管理設定

側邊欄以可展開「管理設定」統整：

- 權限：顯示角色與能力矩陣；本輪不提供隨意改權限的 UI。
- LINE：只有 owner 可見整合狀態；對外發送保持關閉。
- 通知：只管理站內通知偏好。
- 匯入設定：顯示 SQLite／Notion mapping preview 與 dry-run 結果，不執行正式寫入。

### 5.10 共用 UX 原則

- 延續現有設計語言並統一間距、標題、表單、卡片與狀態色。
- 桌面使用表格／分欄，窄螢幕自動改為卡片與單欄表單。
- 刪除或封存放入動作選單，並顯示影響範圍與二次確認。
- 每個頁面都有 loading、empty、error、permission denied 狀態。
- 未儲存表單離開前提醒。
- 所有主要操作可使用鍵盤，焦點狀態清楚可見。

## 6. 正式資料模型

### 6.1 沿用與擴充的資料表

- 客戶：`clients`、`client_addresses`、`client_financial_profiles`、`client_financial_assets`
- 服務：`interactions`、`interaction_visit_details`
- 家戶：`households`，新增 `household_people`、`household_relationships`
- 保單：`insurers`、`policies`、`policy_coverages`、`policy_parties`
- 工作：`reminders`、`schedules`
- 理賠：`service_cases`、`claim_details`、`case_status_history`、`documents`
- 企業：`organizations`、`organization_contacts`、`policy_members`
- 管理：`workspace_members`、`integration_connections`
- 稽核：`audit_logs`、`source_access_events`

### 6.2 共用資料規則

- 正式主鍵使用 UUID；所有 workspace 資料都必須帶可驗證的 workspace 外鍵。
- 日期在 API 與資料庫使用 ISO 日期／時間。
- 金額在 API 使用十進位字串，避免 JavaScript 浮點誤差。
- 職業選擇器 DTO 可回傳單一顯示字串，但正式欄位保留 code、name、grade。
- 敏感身份、財務、資產、貸款與拜訪欄位依既有加密機制保存。
- 業務資料預設採封存／軟刪除；稽核資料 append-only。

### 6.3 保單群組的正式表示

- `policies` 保存保單群組與共用資料。
- `policy_coverages` 保存主約與附約，附約以 `parent_coverage_id` 指向主約。
- `policy_parties` 保存要保人、被保險人、受益人等角色。
- Demo 現有的 `additionalCoverages` JSON 僅由 demo adapter 轉成統一 DTO；正式 Supabase 不以 JSON 取代正規化的 `policy_coverages`。
- Demo 既有理賠狀態 `pending` 在統一 DTO 中映射為 `under_review`；`approved`、`rejected`、`paid` 保持同義映射，避免前端同時維護兩套狀態語意。

### 6.4 本階段必要 migration

- 家戶人物、關係、反向關係與循環檢查。
- 保單群組＋主約＋附約的交易 RPC。
- 理賠狀態轉換與歷史紀錄 RPC。
- 提醒來源與去重欄位。
- Google Drive 文件 metadata 欄位與案件關聯；不建立 Supabase Storage bucket。
- workspace 外鍵、查詢索引、稽核 trigger 與明確 Data API GRANT。

## 7. API 與交易設計

### 7.1 tRPC 模組

- `dashboard`
- `clients`
- `client360`
- `households`
- `householdPeople`
- `householdRelationships`
- `policies`
- `reminders`
- `schedules`
- `claims`
- `organizations`
- `enterprisePolicies`
- `settings`

### 7.2 重要契約

- workspace 必須從已驗證 JWT／server context 推導，不能接受前端任意指定。
- ID 不存在與跨 workspace 資源一律回應 404，避免洩漏資源存在性。
- 新增或修改時由 Zod 驗證 DTO，領域服務再驗證跨資料規則。
- 重要寫入帶 `expectedUpdatedAt`；版本不同回傳 409，要求使用者重新載入後合併。

### 7.3 交易邊界

以下操作必須原子完成：

- 客戶＋基本／財務／資產資料
- 家戶關係＋反向關係
- 保單群組＋主約＋附約＋關係人
- 排程完成＋互動／拜訪摘要
- 理賠狀態＋狀態歷史
- 自動提醒建立＋去重

## 8. 權限與安全

### 8.1 角色矩陣

| 角色 | 讀取 CRM | 一般寫入 | 管理設定／稽核 | 基礎資料表直接存取 |
| --- | --- | --- | --- | --- |
| owner | 是 | 是 | 是 | 依 RLS |
| admin | 是 | 否 | 否 | 依 RLS |
| advisor | 是 | 否 | 否 | 依 RLS |
| read_only | 是 | 否 | 否 | 依 RLS |
| ai_service | 否 | 僅核准 RPC | 否 | 否 |
| 未登入 | 否 | 否 | 否 | 否 |

本輪維持現有嚴格政策，不放寬 admin 或 advisor 寫入能力；未來若需調整，必須另立規格與安全測試。

### 8.2 Supabase 安全要求

- 所有 workspace 表啟用 RLS，並使用明確 GRANT；不能只依賴前端隱藏功能。
- 優先使用 security invoker；只有跨表交易確有必要時才使用 SECURITY DEFINER。
- SECURITY DEFINER 函式放在 private schema、固定 `search_path`、撤銷 public execute，並在函式內重新驗證使用者、角色與 workspace。
- service role、資料庫密碼、欄位加密金鑰與 OAuth refresh token 不得進入瀏覽器、版本控制或日誌。
- audit log 不得由一般角色修改或刪除。
- LINE 整合狀態只供 owner 查看，對外訊息保持 fail-closed。

## 9. 錯誤處理

API 錯誤統一映射：

- 401：未登入或 JWT 無效
- 403：角色不允許該操作
- 404：不存在或不屬於目前 workspace
- 409：資料版本衝突、重複關係或去重衝突
- 422：欄位格式或領域規則不合法
- 503：Supabase、Drive 或必要整合暫時不可用

表單發生錯誤時保留使用者已輸入內容；多表寫入失敗必須回滾，不得留下半套資料。外部 Drive 連線失敗不能改變案件交易結果，只將附件操作標記為待重試。

## 10. 測試與驗證

每一波至少執行：

1. DTO／領域服務單元測試
2. Demo 與 Supabase adapter contract tests
3. migration dry-run 與 schema validation
4. pgTAP／staging RLS、跨 workspace、RPC 與 audit 測試
5. React 元件與互動測試
6. 瀏覽器 happy path、空狀態、錯誤狀態與權限狀態
7. 響應式、鍵盤與焦點檢查
8. TypeScript check、完整測試與 production build

測試資料一律為 synthetic。任何測試成功都要說明驗證層級，不得將靜態檢查或單項 smoke test稱為正式上線完成。

## 11. Agent Workflow 與版本控制

- Root agent 負責架構、共用契約、migration 順序、整合與最終驗證。
- 子任務只在邊界清楚時分派，並明定檔案所有權與驗收條件。
- 同一時間不得由多個 agent 修改同一個共用檔案。
- 每一波採測試先行：先寫失敗測試，再做最小實作，最後重構與完整回歸。
- 每一波完成後建立本機 Git checkpoint，先檢查 secrets 與變更範圍。
- 未經使用者批准，不 push GitHub、不 merge 回主工作分支、不正式部署。

## 12. 正式發布閘門

正式部署前必須全部通過：

- 六個垂直波次的功能與回歸測試。
- staging migration、RLS runtime matrix、secure RPC 與跨 workspace 測試。
- 敏感拜訪／資產欄位的加密寫入與授權讀回。
- Google Drive OAuth 權限、Picker 讀取與另行批准的 synthetic 上傳驗證。
- Vector Docker log source 健康，且能從 Supabase Logs／Analytics 讀回測試事件。
- production build、部署後 API 與瀏覽器 smoke test。
- SQLite／Notion mapping dry-run 報告；Notion 全程唯讀。
- 使用者人工核准 dry-run 後，才可另行批准真實資料匯入。
- GitHub 推送、正式部署與真實資料匯入各自需要獨立批准，不能互相推定。

## 13. 明確延後的決策

以下項目已由使用者決定延後，不得在本輪自行實作：

- 新客戶代碼格式與自動產生規則
- 理賠案件編號／`case_code`
- Google Drive 資料夾自動建立、重新命名與檔名規則
- 既有附件批次整理或代碼對資料夾的正式 mapping

現階段使用 UUID 作內部識別，保險公司受理編號保留為獨立欄位；Drive 只透過 Picker 連結既有檔案／資料夾並保存其 ID。

## 14. 書面規格驗收條件

本文件經使用者複核後，下一步只能呼叫 `superpowers:writing-plans` 建立詳細整合實作計畫。未完成書面複核前，不修改資料庫、API 或網站程式。
