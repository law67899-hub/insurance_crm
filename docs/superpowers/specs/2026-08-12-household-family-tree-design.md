# 家戶家族樹與家戶人物模型設計規格

日期：2026-08-12
狀態：書面規格已由使用者確認，進入逐檔案實作計畫階段
適用專案：`insurance_crm`

## 1. 目標

將目前 `/households` 的單向家戶關係清單升級為可安全維護的傳統世代家族樹，並同時支援：

- 每個家戶各自一棵樹。
- 父母、配偶、手足、子女、祖父母與孫子女。
- 已是 CRM 客戶的人物。
- 尚未成為 CRM 客戶、只保存最小資料的家戶人物。
- 有效、已離婚、已終止與涉及已故人物的歷史關係。
- 未來非客戶人物轉為正式客戶時保留原有關係。
- 正式 Supabase／PostgreSQL、RLS、稽核與安全寫入流程。

本功能先在本機與 staging 使用合成資料完成，不匯入真實客戶資料，也不直接部署正式環境。

## 2. 現況與問題

目前系統有兩條家戶資料路徑：

1. 本機 demo／Drizzle 的 `familyRelations`：以 `primaryClientId`、`relatedClientId` 與單一 `relationship` 表示方向性關係。
2. 正式 Supabase 的 `households`、`household_members` 與 `client_relations`：可以表示家戶、戶長、成員與人物關係，但所有關係人物都必須先是 `clients`。

目前 `/households` 只會依主要保戶分組顯示關係卡片，尚未處理：

- 多代世代排列。
- 非客戶家人。
- 關係的正反方向一致性。
- 關係歷史與封存。
- 世代循環、重複關係及交易完整性。
- 家族樹節點詳情與轉正式客戶流程。

因此不能只把現有清單改成樹的外觀；資料模型、API、驗證與權限必須一起補齊。

## 3. 已批准的產品決策

### 3.1 家族樹範圍

- 每個家戶一棵樹，以戶長作為預設焦點。
- 第一版不建立跨家戶的整體宗族網絡。
- 未來可透過同一 `client_id` 或明確的跨戶連結擴充，不在本次實作範圍。

### 3.2 視覺形式

採用「A：傳統世代樹」：

- 長輩在上。
- 戶長、配偶與手足位於中層。
- 子女與孫子女依世代向下排列。
- 正式客戶、非客戶人物、目前焦點及歷史／已故人物使用不同節點樣式。
- 桌面支援縮放、置中與橫向捲動。
- 手機使用精簡節點及橫向捲動，不改成無關聯的平面清單。

### 3.3 安全操作

- 點選節點後開啟右側詳情抽屜。
- 新增或修改關係必須使用表單。
- 不允許拖曳節點直接改變親屬關係。
- 封存關係或移除家戶人物前需要再次確認。
- 非客戶人物可從詳情抽屜轉為正式客戶。

### 3.4 歷史保留

- 離婚、分戶或關係終止不直接刪除人物與關係。
- 關係保存生效日、終止日與狀態。
- 家族樹預設只顯示目前有效關係。
- 「顯示歷史關係」開啟後，以淡色或虛線呈現。
- 人物已故狀態由人物資料保存；相關關係仍可作為歷史顯示。

## 4. 資料架構

採用已批准的「方案 2：擴充現有家戶模型」。

### 4.1 保留 `households`

`households` 繼續作為家戶主檔，保存：

- `id`
- `workspace_id`
- `name`
- `head_client_id`（相容欄位）
- `head_person_id`（新家族樹的正式戶長節點，可指向非客戶人物）
- `notes`
- 建立與更新時間

新的家族樹讀取以 `head_person_id`、家戶人物及人物關係為主。Migration 建立 `household_people` 後再將 `head_person_id` 外鍵加入 `households`，避免建表循環；`head_client_id` 保留作為既有資料相容欄位。當戶長已連結正式客戶時，兩個欄位必須指向同一人物語意；若戶長是非客戶人物，只有 `head_person_id` 有值。

### 4.2 新增 `household_people`

每筆代表某一個家戶中的人物節點。第一版規格欄位：

- `id uuid`
- `workspace_id uuid`
- `household_id uuid`
- `client_id uuid null`：連結正式客戶；非客戶人物為 `null`
- `display_name text`
- `gender text null`
- `birth_date date null`
- `deceased_on date null`
- `person_status text`：`active`、`deceased`、`archived`
- `notes_ciphertext text null`
- `created_at timestamptz`
- `updated_at timestamptz`

約束：

- 同一家戶中的同一個非空 `client_id` 只能有一個有效人物節點。
- `client_id` 若存在，必須與人物及家戶屬於同一 workspace。
- 非客戶人物只保存建立家族樹所需的最小資料，不要求身分證、手機或完整財務資料。
- 人物連結 `client_id` 後，姓名、性別與生日以 `clients` 為正式來源；`household_people` 的同名欄位作為家戶顯示快照及非客戶人物資料來源，API 必須使用一致的來源優先順序，不能由前端自行決定。

### 4.3 新增 `household_relationships`

每筆代表有方向性的人物關係。第一版規格欄位：

- `id uuid`
- `workspace_id uuid`
- `household_id uuid`
- `from_person_id uuid`
- `to_person_id uuid`
- `relation relation_kind`
- `relationship_status text`：`active`、`divorced`、`ended`
- `valid_from date null`
- `valid_to date null`
- `pair_id uuid`：連結同一次交易建立的正向與反向關係
- `notes_ciphertext text null`
- `created_at timestamptz`
- `updated_at timestamptz`

約束：

- `from_person_id` 不得等於 `to_person_id`。
- 關係兩端、關係本身及家戶必須屬於同一 workspace 與 household。
- 同一方向、同一關係類型不得有重複的有效紀錄。
- `valid_to` 不得早於 `valid_from`。
- 封存正向關係時必須同時封存相同 `pair_id` 的反向關係。

### 4.4 關係反向規則

| 正向關係 | 反向關係 |
|---|---|
| `parent` | `child` |
| `child` | `parent` |
| `grandparent` | `grandchild` |
| `grandchild` | `grandparent` |
| `spouse` | `spouse` |
| `sibling` | `sibling` |
| `other` | `other` |

系統只自動建立可確定的反向關係，不推測傳遞關係。例如「父親的配偶」不會自動判定為「母親」。

### 4.5 已故與歷史語意

- 「已故」是人物狀態，由 `household_people.deceased_on`／`person_status` 表示。
- 「已離婚」是配偶關係狀態，由 `household_relationships.relationship_status = divorced` 表示。
- 「已終止」由 `relationship_status = ended` 與 `valid_to` 表示。
- UI 可將涉及已故人物的關係標示為歷史，但資料庫不把 `deceased` 混入關係狀態。

## 5. 家族樹領域模組

建立獨立、可測試的家族樹領域模組，責任限於：

- 將人物及關係資料轉成圖形結構。
- 建立正反向關係配對。
- 計算人物世代層級。
- 偵測父母／子女與祖孫循環。
- 過濾或顯示歷史關係。
- 將無法安全排列的資料放入「待確認關係」。

UI 不自行解釋資料庫關係；API 與前端共用明確的 DTO／schema，避免頁面各自實作不同規則。

## 6. API 設計

以下名稱代表現有 CRM tRPC router 中的內部 API 操作，不是對外公開服務。

### 6.1 讀取

- `households.list`：列出目前 workspace 可見的家戶摘要。
- `households.getTree`：回傳單一家戶、人物節點、有效／歷史關係及待確認項目。

`households.getTree` 不直接回傳資料表原始列，而是回傳已整理的家族樹 DTO，包括：

- 家戶資訊與焦點人物。
- 人物節點及是否連結正式客戶。
- 人物世代。
- 關係線及狀態。
- 可安全顯示的警告，不包含內部錯誤或其他 workspace 資訊。

### 6.2 人物操作

- `householdPeople.create`
- `householdPeople.update`
- `householdPeople.archive`
- `householdPeople.convertToClient`

轉正式客戶前執行重複候選檢查；有疑似相同客戶時停止自動轉換，交由人工選擇連結既有客戶或建立新客戶。

### 6.3 關係操作

- `householdRelationships.create`
- `householdRelationships.update`
- `householdRelationships.archive`

正式 Supabase 寫入透過受保護 RPC／交易完成，正向關係、反向關係與 audit log 必須全部成功才提交。

## 7. 主要資料流程

### 7.1 讀取家族樹

1. 前端送出 `householdId`。
2. API 驗證登入、workspace 與讀取權限。
3. Adapter 讀取家戶、人物與關係。
4. 領域模組建立世代樹、歷史關係及待確認清單。
5. API 回傳家族樹 DTO。
6. 前端渲染傳統世代樹。

### 7.2 新增親屬

1. 使用者從某人物節點選擇「新增家人」。
2. 選擇既有客戶或建立最小非客戶人物。
3. 選擇關係、生效日與必要備註。
4. API 驗證重複、自我關係、同 workspace／household 及世代循環。
5. 交易內建立正向關係、反向關係與 audit log。
6. 成功後重新取得家族樹；失敗則整筆回復。

### 7.3 非客戶人物轉正式客戶

1. 從人物詳情抽屜啟動轉換。
2. API 依已授權的識別資料查找重複候選。
3. 若有候選，要求人工決定連結或新增。
4. 建立或連結 `clients` 後，只更新 `household_people.client_id`。
5. 原人物節點、關係、保單／拜訪關聯脈絡保持不變。
6. 寫入 audit log。

## 8. UI 結構

### 8.1 全域家戶頁 `/households`

- 頁首與家戶統計摘要。
- 家戶搜尋及切換區。
- 家族樹工具列：置中、縮放、顯示歷史關係、新增家戶人物。
- 傳統世代樹畫布。
- 待確認關係區。
- 右側人物詳情抽屜。

### 8.2 客戶詳情的家戶分頁

- 讀取該客戶目前可見的家戶樹。
- 預設將該客戶設為焦點並置中。
- 使用與全域家戶頁相同的節點、關係線及詳情抽屜元件。
- 不另寫一套不同的家族樹規則。

### 8.3 節點狀態

- 目前焦點：品牌主色外框。
- 正式客戶：實線白色卡片。
- 非客戶人物：黃色或中性色虛線卡片。
- 已故人物：低彩度並顯示已故標記。
- 歷史關係：淡色虛線。
- 待確認人物：警示色標籤，不強行放入錯誤世代。

### 8.4 詳情抽屜

顯示：

- 人物最小基本資料。
- 與焦點人物及戶長的關係。
- 正式客戶連結狀態。
- 經授權的保單與拜訪摘要。
- 編輯、封存及轉正式客戶操作。

## 9. 錯誤處理

- 讀取中顯示家族樹骨架，不顯示空白頁。
- 無家戶資料時提供建立或加入家戶的引導。
- 不完整或衝突關係放入「待確認關係」，不靜默忽略。
- 重複關係、自我關係及世代循環由表單與 API 雙層阻止。
- 交易中任何一筆關係或 audit log 失敗時全部回復。
- 疑似重複客戶時停止自動轉換，不自動合併。
- 權限不足時回傳不洩漏資源存在性的通用錯誤。
- 前端顯示可採取下一步的中文錯誤訊息，不顯示 SQL、堆疊或內部識別資訊。

## 10. 安全與稽核

- 所有新表啟用 RLS。
- 所有查詢必須受 `workspace_id` 限制。
- 跨 workspace 的人物、家戶或關係外鍵由資料庫約束阻止。
- 寫入權限區分 owner、advisor、read_only 與服務角色。
- 未登入者及 read_only 不得建立、修改、轉換或封存。
- 敏感備註使用現有欄位加密服務／安全 RPC 處理。
- Audit log 採 append-only，不允許一般角色更新或刪除。
- Audit payload 只保存必要識別與操作摘要，不複製不必要的敏感欄位。

## 11. 舊資料相容與遷移

- 不刪除既有 `household_members` 或 `client_relations`。
- 新 adapter 可讀取新模型；對尚未轉換的舊資料提供相容組裝。
- staging migration 只建立新表、索引、約束、RLS、RPC 與必要相容視圖／轉換函式。
- 本機 demo 可透過 adapter 將既有 `familyRelations` 轉成家族樹 DTO，避免先修改或匯入真實資料。
- 真實 SQLite／Notion 資料仍只允許 mapping dry-run；未取得明確匯入核准前不得寫入。

## 12. 測試設計

### 12.1 單元測試

- 每種關係的反向映射。
- 世代計算與傳統世代排列。
- 父母／子女及祖孫循環偵測。
- 重複關係與自我關係拒絕。
- 歷史關係預設隱藏與切換顯示。
- 不完整關係進入待確認區。
- 舊 demo／正式資料轉家族樹 DTO。

### 12.2 API／資料庫測試

- owner、advisor、read_only、未登入及服務角色矩陣。
- 跨 workspace 讀寫拒絕。
- 正反向關係與 audit log 原子交易。
- 關係封存及歷史讀取。
- 非客戶轉正式客戶與重複候選阻擋。
- Audit log 不可任意更新或刪除。

### 12.3 UI 測試

- 傳統世代樹節點與關係線。
- 正式客戶、非客戶、焦點、已故及歷史樣式。
- 人物詳情抽屜。
- 新增／編輯／封存表單。
- 顯示歷史關係開關。
- 空資料、讀取、錯誤及待確認狀態。
- 桌面、手機與鍵盤操作。

### 12.4 Staging smoke test

以合成資料完成：

1. 建立家戶及戶長。
2. 新增配偶、父母、手足、子女與祖孫。
3. 新增非客戶人物。
4. 將非客戶人物轉為正式測試客戶。
5. 封存配偶關係並切換顯示歷史。
6. 登出、重新登入並重新讀取。
7. 驗證 RLS、audit log 與交易結果。

最後執行 TypeScript、單元／整合測試、正式 build、Supabase security matrix 與瀏覽器 smoke test。

## 13. 非本次範圍

- 跨家戶整體宗族網絡。
- 自動推測未確認的親屬關係。
- 以拖曳改變人物關係。
- 自動合併疑似重複客戶。
- 真實客戶資料匯入。
- 正式部署或 GitHub 推送。

## 14. 驗收條件

- 每個家戶可獨立顯示一棵傳統世代樹。
- 父母、配偶、手足、子女及祖孫可正確排列。
- 正式客戶與非客戶人物可清楚區分。
- 點擊節點可開啟詳情抽屜。
- 新增關係會原子地建立正向、反向與 audit log。
- 重複、自我關係及世代循環會被阻止。
- 歷史與已故人物可保留並切換顯示。
- 非客戶人物可在人工重複確認後轉為正式客戶。
- RLS、workspace 隔離及角色權限測試通過。
- 舊家戶資料可相容讀取，不因新功能被破壞。
- 全程只使用合成資料，直到另行取得真實資料匯入核准。

## 15. 交付與版本邊界

本規格提交只代表家族樹設計已形成可追蹤的本機 Git checkpoint。它不代表網站功能已實作、不代表 Supabase migration 已套用，也不代表正式部署完成。

使用者書面複核本規格後，下一階段才使用 `superpowers:writing-plans` 產生逐檔案、逐測試的實作計畫。
