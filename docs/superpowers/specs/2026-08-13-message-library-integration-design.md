# 保險話術庫整併 CRM 設計規格

日期：2026-08-13

狀態：使用者已確認設計，待使用者審閱書面規格

目標系統：`insurance_crm`

## 1. 目標

把既有保險訊息庫的 1,224 則話術完整導入 `insurance_crm`，讓使用者不必離開 CRM 即可：

1. 在完整話術庫搜尋、篩選、收藏、個人化與複製話術。
2. 在客戶詳情頁依客戶情境取得話術建議。
3. 在提醒與行程旁取得適合當下工作的話術建議。
4. 保留原始 A1～A9 分類、章節、標題、內容及 PDF 頁碼來源。
5. 將 A10 的完整內容保留為 CRM 使用指南，並從中建立經人工核准的推薦規則。
6. 維持 CRM 的工作區隔離、僅限擁有者存取、人工確認與稽核邊界。

本功能的成功標準不是單純「把檔案放進專案」，而是 1,224 則資料可在 CRM 內安全、可查、可追溯且可重複驗證地使用。

## 2. 已驗證來源

正式匯入來源：

`C:\Users\law67\OneDrive\文件\CRM客戶資料\網站資料庫交付包\insurance_messages.sqlite3`

交叉驗證來源：

- `messages.json`
- `messages.csv`
- 舊網站原始碼中的 `app/data/messages.json`
- `insurance-message-database-package.zip`

唯讀盤點結果：

| 驗證項目 | 結果 |
|---|---:|
| SQLite 訊息筆數 | 1,224 |
| JSON 訊息筆數 | 1,224 |
| CSV 訊息筆數 | 1,224 |
| 舊站原始碼 JSON 筆數 | 1,224 |
| 編號範圍 | `msg-0001`～`msg-1224` |
| 重複 ID | 0 |
| 重複話術內容 | 0 |
| 必填欄位空白 | 0 |
| SQLite／JSON／CSV 逐筆一致 | 通過 |
| ZIP／解壓交付包逐檔雜湊一致 | 通過 |

各話術包筆數固定為：A1 211、A2 152、A3 108、A4 129、A5 91、A6 124、A7 166、A8 121、A9 122，合計 1,224。

舊網站沒有啟用 Cloudflare D1；正式網站由伺服器端載入 `messages.json`。交付包中的 SQLite 是本次導入的標準化來源，JSON 與 CSV 作為逐筆校驗副本。

舊網站的收藏、最近使用與簽名只存在瀏覽器 `localStorage`，不在交付包內，因此不列入可搬移資料。CRM 內的收藏與最近使用會從空白狀態重新建立。

## 3. 範圍

### 3.1 本次包含

- A1～A9 共 1,224 則話術完整導入。
- Supabase/PostgreSQL 資料表、索引、RLS 與稽核規則。
- 可重複執行的預覽、人工核准、正式匯入 Workflow。
- CRM 內的完整話術庫頁面。
- 客戶詳情、提醒、行程三個使用入口。
- 收藏、最近使用及使用次數狀態。
- 無外部 LLM 依賴的規則式推薦。
- A10 使用手冊 14 頁完整內容的獨立指南入口、規則化與人工審核流程。

### 3.2 本次不包含

- 不把舊網站或 `line-sales-script-manager` 的後端直接併入 CRM。
- 不搬移舊瀏覽器的收藏、最近使用或簽名。
- 不自動傳送 LINE 訊息、不群發、不廣播。
- 不讓瀏覽器直接讀取 SQLite、JSON 或 Supabase service-role 金鑰。
- 不因來源少了某筆資料而自動刪除 CRM 既有話術。
- 不導入 A10 為一般話術；A10 只作使用指南與推薦規則來源。
- 不加入即時天災或新聞資料源；A5 由使用者選擇當前情境後使用。

## 4. 分階段交付

為降低一次性變更風險，完整目標拆成四個可獨立驗證的階段：

1. **資料基礎**：資料表、RLS、稽核、匯入預覽、人工核准及 1,224 則正式導入。
2. **完整話術庫**：搜尋、階層篩選、收藏、最近使用、個人化與複製。
3. **CRM 情境入口**：客戶詳情、提醒及行程的規則式推薦。
4. **A10 與 LINE 閘門**：A10 完整內容以指南形式導入，候選規則經人工審核後啟用；直接 LINE 傳送維持停用，直到 A15/A16 等執行期安全測試通過。

每個階段通過測試後才進入下一階段。所有階段完成才算「完整整併」，但不代表 LINE 直接傳送已獲准上線。

## 5. 資料模型

### 5.1 `message_scripts`

每列代表一則可使用的話術：

| 欄位 | 用途 |
|---|---|
| `id` | CRM UUID 主鍵 |
| `workspace_id` | 工作區隔離鍵 |
| `source_system` | 固定為 `insurance_message_library_v1` |
| `source_record_id` | 原始 `msg-0001`～`msg-1224` |
| `source_book_code` | A1～A9 |
| `category` | 原始分類 |
| `display_icon` | 原始圖示 |
| `chapter` | 原始章節 |
| `section` | 原始小節 |
| `title` | 話術標題 |
| `body` | 話術全文 |
| `source_page` | 對應 PDF 頁碼，需與書冊代碼一起解讀 |
| `sort_order` | 由原始訊息編號推導的穩定排序 |
| `content_hash` | 正規化內容 SHA-256，用於差異判斷 |
| `is_active` | 是否在 UI 顯示，預設 `true` |
| `created_at`／`updated_at` | CRM 時間戳記 |
| `archived_at` | 軟封存時間；匯入流程不得自動設定 |

唯一鍵為 `(workspace_id, source_system, source_record_id)`，確保重複匯入不會新增第二份資料。

搜尋索引涵蓋 `title`、`body`、`category`、`chapter` 與 `section`。階層篩選索引涵蓋 `(workspace_id, source_book_code, chapter, section, is_active)`。

### 5.2 `message_script_user_state`

保存 CRM 內重新建立的個人狀態：

- `workspace_id`
- `user_id`
- `message_script_id`
- `is_favorite`
- `last_used_at`
- `use_count`
- `created_at`／`updated_at`

唯一鍵為 `(workspace_id, user_id, message_script_id)`。收藏與最近使用不再依賴單一瀏覽器的 `localStorage`。

### 5.3 `message_script_import_runs`

保存每次匯入的可稽核收據：

- 來源檔案 SHA-256 與來源格式。
- 預覽時的來源筆數、新增、更新、不變、拒絕及警告數量。
- 各 A1～A9 筆數與驗證結果。
- `previewed`、`approved`、`applied` 或 `failed` 狀態。
- 核准人、核准時間、套用人、套用時間及錯誤摘要。

核准只對當次來源雜湊有效。來源檔案若有任何變動，舊核准立即失效，必須重新預覽。

### 5.4 `message_library_guides`

保存不應混入一般話術搜尋結果的 A10 完整使用手冊：

- `workspace_id`
- `guide_code`，固定為 `A10`
- `source_section_id`
- `title`
- `body`
- `source_page`
- `sort_order`
- `content_hash`
- `is_active`
- `created_at`／`updated_at`

唯一鍵為 `(workspace_id, guide_code, source_section_id)`。A10 PDF 共 14 頁，導入前需將每頁內容依標題切成穩定章節；頁首、頁尾等版面雜訊不得成為指南內容。所有可辨識正文都要進入指南，不能只保留被選為推薦規則的部分。

### 5.5 `message_script_recommendation_rules`

保存可解釋、可停用的推薦規則：

- `workspace_id`
- `source_reference`，A10 規則固定標示 `A10`
- `trigger_type`：`client`、`reminder`、`schedule`、`claim`、`organization` 或 `manual_event`
- `conditions`：版本化 JSON 條件，不保存客戶敏感值
- `book_code`、`chapter`、`section` 等目標篩選
- `priority`、`reason_template`、`is_active`
- 人工審核者與審核時間

A10 規則必須先產生預覽清單並經人工確認；未確認規則不得參與推薦。

## 6. 來源欄位映射

| 舊站欄位 | CRM 欄位 |
|---|---|
| `id` | `source_record_id` |
| `book` | `source_book_code` |
| `category` | `category` |
| `icon` | `display_icon` |
| `chapter` | `chapter` |
| `section` | `section` |
| `title` | `title` |
| `message` | `body` |
| `sourcePage`／`source_page` | `source_page` |

`workspace_id`、`source_system`、`sort_order`、`content_hash` 與 CRM 時間戳記由匯入器產生，不信任來源檔案提供這些控制欄位。

A10 不使用上述訊息欄位映射。它以原始 PDF 及含來源頁碼的正規化 Markdown 為雙重來源，映射至 `message_library_guides`；候選推薦規則則由指南章節衍生，必須另經人工核准。

## 7. 匯入 Workflow

### 7.1 預覽

匯入器以唯讀模式開啟 SQLite，先執行：

1. `PRAGMA integrity_check`。
2. 資料表與欄位白名單檢查。
3. 必填欄位、A1～A9 書冊代碼、ID 格式及頁碼範圍檢查。
4. 1,224 總筆數與各書冊固定筆數檢查。
5. ID 唯一、內容非空及正規化內容雜湊檢查。
6. 與 JSON、CSV 校驗副本逐筆比對。
7. 與 CRM 現況比較，產出新增、更新、不變、拒絕及警告清單。

A10 指南另行驗證 PDF 為 14 頁、正規化內容保留來源頁碼、章節 ID 唯一且正文非空。A10 指南預覽與 A1～A9 話術預覽分開計數，但可在同一審核頁呈現。

預覽不得寫入 `message_scripts`。只可新增一筆 `message_script_import_runs` 預覽收據及必要的遮罩後統計。

### 7.2 人工核准

CRM 的匯入審核頁顯示：來源雜湊、總筆數、各書冊筆數、差異統計與錯誤摘要。只有工作區擁有者可以核准。

若存在以下任一情況，不提供核准按鈕：

- SQLite 完整性檢查失敗。
- 三種格式內容不一致。
- 必填欄位缺漏、ID 重複或書冊代碼超出 A1～A9。
- 總筆數或各書冊筆數與已驗證基準不符。
- 來源雜湊與預覽時不同。

### 7.3 正式套用

正式套用在單一資料庫交易內完成：

- 以唯一鍵進行 idempotent upsert。
- `content_hash` 相同者記為不變，不更新時間戳記。
- 內容不同者更新並寫入遮罩後 audit。
- 來源中缺少但 CRM 已存在者只列為警告，不自動刪除或封存。
- 任一筆失敗即整批回滾，匯入收據標示失敗及錯誤摘要。
- 成功後必須回讀並確認 1,224 筆、各書冊筆數及內容雜湊。

來源 SQLite、JSON、CSV、ZIP 與舊網站均不得被修改。

## 8. API 邊界

API 使用現有受保護的 tRPC／資料存取模式，所有查詢都從伺服器端解析目前使用者與工作區，不接受前端自行指定任意 `workspace_id`。

### 話術查詢

- `messageScripts.list`：分頁、書冊、章節、小節及收藏篩選。
- `messageScripts.search`：關鍵字搜尋與階層篩選。
- `messageScripts.get`：取得單筆完整內容。
- `messageScripts.setFavorite`：設定或取消收藏。
- `messageScripts.markUsed`：在成功複製或開啟編輯器後更新最近使用狀態。
- `messageScripts.recommend`：依受控情境回傳推薦清單與推薦原因。
- `messageLibraryGuides.list`：取得 A10 指南目錄。
- `messageLibraryGuides.get`：取得指定 A10 指南章節。

### 匯入管理

- `messageScriptImports.preview`：建立唯讀預覽收據。
- `messageScriptImports.get`：讀取預覽與驗證結果。
- `messageScriptImports.approve`：擁有者核准指定雜湊。
- `messageScriptImports.apply`：套用已核准且未過期的預覽。

匯入 API 不接受任意本機路徑。來源路徑由伺服器受控設定或一次性管理指令提供，避免路徑穿越與任意檔案讀取。

## 9. CRM 使用介面

### 9.1 完整話術庫 `/message-library`

- 左側或手機可見的主要導覽新增「話術庫」。
- 預設顯示全部 1,224 則。
- 篩選順序固定為：書冊 → 章節 → 小節，再搭配關鍵字搜尋。
- 支援全部、收藏、最近使用三種檢視。
- 話術卡顯示分類、章節、小節、標題、內容摘要及來源。
- 開啟話術後可套用客戶稱呼與業務署名；個人化結果預設為暫存草稿，不覆寫原始話術。
- 主要動作為「複製」，成功後才更新最近使用。
- 提供「使用指南」入口查看 A10 完整內容；指南不計入 1,224 則話術搜尋結果。

### 9.2 客戶詳情頁

新增「推薦話術」區塊：

- 顯示最多 3～5 則，並標示推薦原因。
- 僅使用 CRM 內已授權的客戶資料計算情境。
- 個人化在 CRM 內完成，不把姓名、生日、性別、保單或理賠資料傳回舊網站。
- 使用者可展開完整話術庫並保留目前客戶為個人化對象。

### 9.3 提醒與行程

每筆提醒或行程提供「建議話術」動作：

- 依提醒類型、行程標題、關聯客戶及日期情境推薦。
- 若情境不足，顯示可解釋的通用建議，不由模型猜測敏感屬性。
- A5 天災時事話術只能在使用者選擇事件類型後出現，不自動判定災情。

## 10. 推薦規則 v1

v1 採確定性規則，不呼叫外部 LLM：

| 情境 | 優先話術包 |
|---|---|
| 節慶、月份或年度關懷 | A1 |
| 生日與年齡情境 | A2 |
| 理賠案件階段 | A3 |
| 保單服務、繳費、到期與變更 | A4 |
| 使用者手動選定的天災或時事情境 | A5 |
| 轉介紹或既有客戶經營 | A6 |
| 潛在客戶或陌生開發 | A7 |
| 企業、團險或組織客戶 | A8 |
| 已確認的女性客戶情境 | A9 |

推薦結果必須附上規則命中的原因。缺少資料時不推論年齡、性別、婚姻、健康或財務狀況。

A10 的完整正文會保留在使用指南，並另外轉為候選規則清單。候選規則經人工逐條核准後才補充上述規則；A10 原文不作一般話術結果顯示。

## 11. 權限、安全與 LINE 邊界

- `message_scripts`、使用狀態、推薦規則及匯入收據均帶 `workspace_id`。
- 所有資料表啟用並強制 RLS；目前只允許工作區 `owner` 讀取及操作。
- 匿名、其他工作區成員及非擁有者必須得到 0 筆或明確拒絕。
- 前端不得取得 service-role／secret key，也不得直接查詢來源檔案。
- 原始話術不是客戶敏感資料，但仍屬私人商業內容，不對外公開。
- audit 只記錄來源 ID、欄位名、雜湊與遮罩摘要，不複製整段話術或客戶資料。
- 個人化草稿不得永久寫回 `message_scripts`。
- 客戶 `marketing_opt_out` 必須在未來任何外送流程中強制檢查。

本次不接入舊專案的 `broadcast.send`、`pushMessage` 或任意收件者功能。CRM 內可先提供複製與人工貼入 LINE；直接 LINE 傳送按鈕維持停用。只有在 owner-only LINE 執行期測試、A15/A16、安全稽核與人工確認流程全部通過後，才能另案啟用單一客戶傳送。

## 12. 錯誤處理

- 找不到工作區或目前使用者不是 owner：拒絕請求，不回傳話術內容。
- 來源檔案不存在或損壞：預覽失敗，不寫入正式資料。
- 預覽後來源雜湊改變：核准失效，要求重新預覽。
- 搜尋無結果：提供清除篩選，不自動放寬至其他客戶屬性。
- 推薦規則無命中：回傳空結果或通用話術入口，不製造虛構理由。
- 正式匯入任一列失敗：整批回滾，保留失敗收據。
- LINE 閘門未通過：只允許複製，不嘗試外送。

## 13. 測試策略

### 13.1 資料與匯入測試

- SQLite `PRAGMA integrity_check` 通過。
- SQLite、JSON、CSV 與舊站 JSON 均為 1,224 筆且逐筆一致。
- 固定驗證 A1～A9 各包筆數。
- 缺欄、重複 ID、未知書冊、內容空白或雜湊改變時預覽必須失敗。
- 同一來源重跑兩次，第二次應為 1,224 筆不變、0 新增、0 更新。
- 模擬單筆內容變更時只更新該筆；模擬套用失敗時整批回滾。
- A10 的 14 頁來源可追溯，所有正文章節均已導入指南且章節 ID 唯一。

### 13.2 RLS 與 API 測試

- owner 可讀、搜尋、收藏與匯入。
- 同工作區非 owner、其他工作區使用者、匿名使用者均不可讀取話術。
- 前端偽造 `workspace_id` 無法跨工作區讀取。
- 匯入只能套用同一來源雜湊且已核准的預覽。
- audit 記錄不含完整客戶資料或整段個人化草稿。

### 13.3 UI 與 Workflow 測試

- 桌面與手機可從主要導覽進入話術庫。
- 書冊、章節、小節級聯篩選及關鍵字搜尋正確。
- 收藏與最近使用跨裝置登入後可回讀。
- 客戶、提醒、行程入口顯示可解釋的建議。
- 個人化不修改原始話術，複製成功才記錄最近使用。
- 頁面不存在任何自動傳送、廣播或繞過確認的入口。

### 13.4 上線驗證

- schema validation、型別檢查、單元測試及建置通過。
- 本機 Supabase RLS 測試矩陣通過。
- staging 套用 migration、匯入與回讀驗證通過。
- 產生人工作業核准的 dry-run 收據。
- A15/A16 未通過前，直接 LINE 外送仍為部署阻擋項目，但不阻止唯讀話術庫與複製功能的獨立驗證。

## 14. 驗收條件

完成整併需同時符合：

1. CRM 正式資料庫正好存在 1,224 筆有效來源話術，各書冊數量正確。
2. 原始 SQLite、JSON、CSV、ZIP 與舊網站未被修改。
3. 相同來源可安全重跑，不產生重複資料。
4. 完整話術庫、客戶詳情、提醒及行程皆能使用同一份資料。
5. 搜尋、級聯篩選、收藏、最近使用、個人化與複製通過測試。
6. 所有資料存取遵守 owner-only、workspace RLS 與稽核要求。
7. A10 的 14 頁完整正文可在使用指南查閱；推薦規則須經人工核准，且不混入 A1～A9 話術筆數。
8. 系統沒有自動傳送、群發或任意收件者功能。
9. 正式匯入有可追溯的預覽、核准、套用及回讀收據。

## 15. 實作順序

後續實作計畫必須依下列順序拆解：

1. migration、RLS、稽核與安全測試。
2. 唯讀匯入器、差異預覽與資料完整性測試。
3. 人工核准、原子套用及回讀收據。
4. server adapter 與 tRPC API。
5. 完整話術庫 UI。
6. 客戶詳情推薦入口。
7. 提醒與行程推薦入口。
8. A10 完整指南、規則候選、人工核准與啟用。
9. 全套建置、RLS、staging 與回歸驗證。

任何階段不得用靜態檢查取代執行期 RLS、匯入回讀或人工核准證據。
