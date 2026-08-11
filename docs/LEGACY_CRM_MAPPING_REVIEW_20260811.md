# 國泰 CRM Mapping 人工審核清單

> 本文件只記錄 schema、筆數與流程閘門，不包含客戶姓名、身分證字號、電話、Email、地址或其他原始資料值。

## 審核狀態

- 預覽版本：`legacy-crm-mapping-preview.v2`
- 預覽模式：唯讀（`read_only=true`）
- 真實資料匯入：尚未執行
- Notion：僅讀取，未寫入
- 下一閘門：人工確認 mapping，並明確核准後才可建立 dry-run import manifest；未取得核准不得匯入。

## 來源完整性

- 來源檔案：`國泰CRM客戶資料.sqlite`
- 檔案大小：9,084,928 bytes
- 預覽時 SHA-256：`4df3c84e9aa0e0b9ce8cda4b25f81926c3274f0b5895108428a6270f5dd83bba`
- 來源表數：6
- 已 mapping 表數：6
- 需要人工重做 mapping 的表數：0
- 總列數：15,062
- 組織候選數：305（僅輸出不可逆 pseudonymous key，不輸出組織值）

## 來源到正式實體

| 來源表 | 列數 | 正式目標實體 | 目前狀態 | 審核重點 |
|---|---:|---|---|---|
| 保單 | 1,288 | `policies` | mapped | 保單主檔、保費、效力日期、重複檢查 |
| 保單關係人 | 2,644 | `policy_parties` | mapped | 要保人／被保險人／受益人關係，不攤平成單一客戶 |
| 客戶 | 1,473 | `clients` | mapped | 先進 staging，不直接寫入正式客戶表 |
| 家戶關係 | 2,403 | `client_relations` | mapped | 先建立關係圖，再解析家戶與家族樹 |
| 聯絡資料 | 2,979 | `client_contacts` | mapped | 電話、Email、主要聯絡與同意狀態 |
| 讀取紀錄 | 4,275 | `source_access_events` | mapped | 僅作來源稽核證據，不回填成拜訪或互動紀錄 |

## 預覽安全檢查

- SQLite 以唯讀模式開啟：通過
- 未輸出未核准的列值：通過
- 未輸出敏感值：通過
- 未輸出組織候選原值：通過
- 預期來源表完整：通過
- 未發現非預期來源表：通過
- 預覽後來源檔案大小、修改時間與 SHA-256 未變更：通過

## 人工確認項目

請在允許任何匯入前確認下列事項：

1. `clients` 的識別與去重規則符合公司 CRM 使用方式。
2. `client_relations` 的關係類型足以支援家戶與家族樹，不將關係誤當成拜訪紀錄。
3. `policy_parties` 的角色（要保人／被保險人／受益人）保留正確，且不以單一 `client_id` 取代多方關係。
4. `source_access_events` 僅保留稽核用途，不轉成客戶互動或拜訪紀錄。
5. 敏感欄位的加密、遮罩、RLS 與 secure write RPC 規則符合 staging 安全矩陣。
6. 先產生 `importedRows=0` 的 dry-run manifest，人工檢查後才可另行提出正式匯入核准。

## 明確邊界

本 checkpoint 不代表已完成匯入，也不代表已完成正式部署。下一步只能是 mapping review 與 dry-run manifest；除非取得明確的正式匯入核准，否則不得寫入 staging 或 production 的客戶資料表。
