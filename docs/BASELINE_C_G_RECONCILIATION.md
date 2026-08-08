# C/G 工作副本基線對照

基線日期：2026-08-02  
執行緒：`019fad8c-cf3b-7e80-b29f-42fe96d7a716`

## 目的

在開始把 CRM 網站從 demo／Drizzle 路徑接到正式 Supabase／PostgreSQL 路徑前，先固定兩個工作副本的狀態。這份紀錄只描述版本與檔案差異，不會修改或匯入任何公司 CRM 資料。

## 工作副本

| 角色 | 路徑 | 目前定位 |
|---|---|---|
| C 槽 | `C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm` | 目前受控開發工作副本 |
| G 槽 | `G:\我的雲端硬碟\LINE BOT機器人\insurance_crm` | 雲端同步／備份副本；尚未與 C 槽完全同步 |

## Git 基線

- C 與 G 目前都在 `main`。
- 兩者 HEAD 都是 `8e24dfa068b189e96314e443d3dc69605595f38b`。
- HEAD 相同不代表工作樹相同；C 有較完整的未提交開發變更，G 只有部分同步內容。
- 本批不自動 `reset`、不覆蓋 G 槽、不把未確認的工作樹變更直接提交成正式版本。

## 已確認的差異

### C 槽已有、G 槽目前未完整讀到的內容

- 管理設定頁：`client/src/pages/SettingsPage.tsx`
- 本機合成資料 adapter：`server/_core/demoStore.ts`
- 公司 CRM mapping adapter：`server/_core/legacyMapping.ts`
- CRM 整合計畫與安全測試矩陣的最新版本
- 企業／來源完整度 Supabase migrations

### C 槽目前的工作樹狀態

C 槽包含先前已完成但尚未提交的網站、tRPC、demo、mapping、LLM provider、Supabase 與文件變更。這些變更先視為現有專案資產，不在本批任意刪除或重置。

### G 槽目前的工作樹狀態

G 槽可讀取，但仍接近 2026-07-30 基線；`package.json`、`.npmrc`、`docs/`、`scripts/`、`supabase/` 有同步痕跡，部分最新檔案與 C 槽不一致或尚未同步完成。

## 基線決策

1. C 槽暫定為本批開發的唯一修改來源。
2. G 槽只作同步／備份檢查，不直接覆蓋或反向合併。
3. 在 C/G 差異 manifest 與 checkpoint 完成前，不宣稱兩份專案已同步。
4. 正式資料只允許進入 Supabase／PostgreSQL；舊 SQLite 維持唯讀來源。
5. `CRM_DEMO_MODE=true` 才能使用本機 demo adapter；正式模式不得靜默 fallback 到 demo 或舊 MySQL。
6. 本批不執行真實資料匯入、不連接正式 LINE／Drive Token、不進行正式部署。

## 接線完成條件

- 核心網站 API 有明確的 Supabase adapter 與錯誤邊界。
- demo adapter 與正式 adapter 可由環境旗標清楚切換。
- Supabase migration、RLS、索引與欄位映射均有合成資料測試。
- C 槽可重跑型別、單元、Schema/RLS 與瀏覽器流程驗證。
- 完成後重新產生 C/G hash manifest，再決定是否同步 G 槽。

