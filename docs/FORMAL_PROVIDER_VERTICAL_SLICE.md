# CRM 正式資料路徑與 UX 垂直切片

日期：2026-08-02  
工作副本：C（`G:\我的雲端硬碟\LINE BOT機器人\insurance_crm` 為同步／備份副本）

## 本批完成

- 新增明確的 `CRM_DATA_PROVIDER` gate：`demo`、`supabase`、`legacy_mysql`。
- `supabase` 模式下，客戶清單、單筆查詢、新增、編輯與封存走 Supabase PostgREST。
- 正式 UUID 以字串一路傳遞，不再透過 `parseInt` 轉成舊 Drizzle 數字 ID。
- 正式 adapter 只回傳非敏感相容 DTO；身分證號與尚未完成正式加密／交易映射的欄位會阻擋寫入，不會靜默遺失。
- 沒有 Supabase 設定時，正式模式會 fail closed，不會自動退回 MySQL。
- 共用工作台完成第一輪 UX 強化：內容區 `min-w-0` 防止水平溢出、工作台容器寬度治理、統計卡片／快捷操作 hover 層次、客戶清單卡片的可點擊回饋與共用字體基線。
- 客戶詳情頁新增四個固定分頁：`總覽`、`家戶關係`、`名下保單`、`互動／拜訪`；總覽只放基本資料、摘要與下一步，完整互動放在時間軸。
- 新增 `interactions` tRPC 讀寫介面與 synthetic demo fixtures；拜訪明細包含地點類型、目的、需求、建議、決策與同意狀態。
- 正式 Supabase adapter 已可讀取互動主時間軸與非敏感拜訪摘要；地址、與會者、需求等加密欄位不會以明文回傳，尚未接通加密寫入服務時會 fail closed。
- 新增 `client_financial_assets` 與 `interaction_visit_details` 正式表、資產彙總 trigger、workspace/RLS/audit 規則；本機 0005 client 360 security matrix 已通過。

## 尚未宣稱完成

- 目前尚未匯入真實客戶資料。
- 目前尚未正式部署。
- 目前尚未把 Supabase Auth JWT 綁定到每一個登入請求；`SUPABASE_ACCESS_TOKEN` 僅是本機／staging 暫時 bridge，正式上線前必須移除靜態 token。
- 保單、家戶、企業、理賠、排程、提醒的正式 adapter 尚未全部接通；客戶詳細頁在正式 UUID 下會明確標示關聯資料「待接通」，不會把空陣列誤呈現成沒有資料。互動主時間軸已先接上正式讀取，但拜訪敏感欄位寫入仍需加密服務。

## 下一個垂直切片順序

1. 接 `policies` 讀取（只回傳遮罩識別資料；禁止明文保單號寫入）。
2. 接 `households`／`organization` 讀取與 workspace scope。
3. 接理賠、排程、提醒的查詢／狀態轉換，全部加上 RLS 與 audit readback。
4. 完成拜訪明細加密寫入服務，並以 owner-only policy 驗證 readback。
5. 建立 Supabase Auth request JWT bridge，移除靜態 `SUPABASE_ACCESS_TOKEN`。
6. 以 synthetic fixtures 跑 UI、RLS、trigger、audit matrix；通過後才進入 dry-run import。

## UX 設計原則

- 先讓業務員知道「下一個要做什麼」，再呈現完整資料欄位。
- 危險動作使用封存／狀態轉換語意，不把硬刪除放成一般操作。
- 正式資料未接通時顯示明確狀態，不用空白卡片或 `0` 掩蓋系統邊界。
- 導覽依工作流程分組：工作台 → 客戶與保障 → 管理設定；設定集中為可展開子選單。
- 所有正式寫入都要求可追蹤、可回滾或可補償，並以 readback 作為完成證據。
