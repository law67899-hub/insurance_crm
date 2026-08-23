# CRM Wave 2 家戶傳統世代家族樹實作計畫

## 目標

將現有家戶關聯清單升級為「每個家戶一棵」的傳統世代家族樹，先完成唯讀讀取流程，使用與 Wave 1 相同的正式 CRM session、工作區隔離與 Demo／Supabase repository 邊界。

## 已確認規格

- 一個 household 對應一棵 tree。
- 顯示祖父母／父母、配偶／手足、子女／孫子女等世代關係。
- 關係以 `household_members.relation_to_head` 為第一階段資料來源；`client_relations` 保留為未來跨家戶延伸，不在本波自行推導跨家戶關係。
- 本波為唯讀樹狀檢視；不開放新增、刪除或修改關係，避免再寫入舊 Drizzle familyRelations 路徑。
- Demo 資料為合成資料；Supabase 讀取必須帶 request bearer 與 workspace filter。
- 不修改 Notion、不連 staging、不匯入真實客戶資料、不部署、不推送 GitHub。

## 任務

### Task 1：家戶樹契約、repository、service 與 API

建立嚴格 Zod DTO、Demo／Supabase repository、`households.list` read-only tRPC router 與測試。不得讓 API 讀取舊 `familyRelations.listByUser` 或接受任意 workspaceId。

驗收：

- Demo 回傳每個家戶一筆 tree，節點包含 head、spouse、child 等合成關係。
- Supabase request 帶 `Authorization: Bearer <request token>`、`workspace_id=eq.<session workspace>`，只讀 `households`、`household_members`、必要的 `clients` 欄位。
- 不存在或跨 workspace 的 household 不回傳。
- malformed upstream row 以 repository error 拒絕，不默默補假資料。
- focused tests、full tests、TypeScript、schema、build、Prettier、diff check 通過。

### Task 2：家族樹 view model、元件與頁面

將 `HouseholdsPage` 改為呼叫 `trpc.households.list`，顯示每個 household 一棵傳統世代樹；以「上一代／核心／下一代」三層及配偶／手足區塊呈現，保留既有側邊欄與路由，不再呼叫舊 `familyRelations` API。

驗收：

- loading、permission/error、空資料、正常資料狀態清楚。
- 同一 household 不被拆成多張平面卡片。
- 每個 node 顯示姓名與關係，使用合成資料驗證父母、配偶、手足、子女、祖孫分類。
- focused UI/view-model、full tests、TypeScript、build、Prettier、diff check 通過。

## Wave 2 完成條件

- 家戶頁面已 repository-backed，Demo／Supabase 使用同一 DTO。
- 舊 Drizzle `familyRelations.listByUser/create/delete` 不再是新頁面資料來源。
- Supabase RLS runtime readback、瀏覽器 Supabase smoke、Vector log source 與正式部署仍另列為 release gates。
