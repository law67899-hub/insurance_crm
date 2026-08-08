# 公司 CRM 完整欄位建模目錄

本目錄依據 `mycrm/國泰CRM客戶資料.sqlite` 的 SQLite schema 建立，盤點 6 張表、81 個欄位。盤點只讀取表名、欄位定義與列數；不把任何客戶列值寫入專案、報告、測試或 demo。

## 建模原則

- `insurance_crm` 是正式主資料庫；舊 SQLite 只作唯讀來源。
- 身分證、保單號碼、電話、Email、姓名快照、原始 JSON 一律進入應用層加密／HMAC 或隔離 staging，不在 audit log 保留原文。
- `年齡` 是來源當時的快照 `clients.source_age`，目前年齡由 `birth_date` 計算，不把快照當成永久事實。
- `服務單位` 只產生去識別化企業候選 key；人工確認後才建立 `organizations`，不會自動把文字變成公司主檔。
- `原始資料JSON` 只允許寫入 `legacy_source_records.payload_ciphertext`，且需通過匯入審查；正式業務表只保存已拆解且受控的欄位。

## `客戶` → 個人客戶與企業候選

| 來源欄位 | 正式落點 | 處理方式 |
|---|---|---|
| 客戶ID | `legacy_source_records.source_record_key_hash`、`clients.source_key` | HMAC／來源 lineage key |
| 客戶編號 | `clients.client_code` | 工作區內唯一 |
| 姓名 | `clients.full_name` | 受權限保護的顯示欄位 |
| 客戶狀態 | `clients.status` | enum normalize |
| 備註 | `clients.notes` | 業務備註 |
| 建立時間 | `clients.source_created_at` | 保留來源時間；`created_at` 是新 CRM 寫入時間 |
| 更新時間 | `clients.source_updated_at` | 保留來源時間；`updated_at` 由觸發器維護 |
| 身分識別碼 | `clients.identity_ciphertext`、`clients.identity_hash` | 加密 envelope + keyed HMAC |
| 性別 | `clients.gender` | 標準化文字 |
| 生日 | `clients.birth_date` | 日期標準化 |
| 年齡 | `clients.source_age` | 來源快照，限制 0–150 |
| 婚姻狀態 | `clients.marital_status` | 標準化文字 |
| 職業代碼 | `clients.occupation_code` | 原始代碼保留 |
| 職業名稱 | `clients.occupation_name` | 原始顯示名稱；可再做分類 |
| 服務單位 | `organizations.source_candidate_key` | 以來源檔 hash 作 salt 的 pseudonymous key；人工確認後才建公司 |
| 學歷 | `clients.education` | 標準化文字 |
| 介紹人 | `clients.referrer_client_id` 或 `referrer_name_ciphertext`／`referrer_name_hash` | 能可靠匹配才建立關聯，否則只保留加密待審值 |
| 財務狀況JSON | `client_financial_profiles` + `source_payload_ciphertext`／hash | 拆解到受控欄位；完整原文只進加密 staging |
| 拒絕行銷JSON | `consent_records` + `source_payload_ciphertext`／hash | 轉成同意狀態與 scope；原文隔離 |
| 原始資料JSON | `legacy_source_records.payload_ciphertext` | 不進 canonical 業務表明文 |

## `聯絡資料` → `client_contacts`

| 來源欄位 | 正式落點 | 處理方式 |
|---|---|---|
| 聯絡資料ID | `legacy_source_records.source_record_key_hash` | HMAC／來源 lineage key |
| 客戶ID | `client_contacts.client_id` | 同工作區複合外鍵 |
| 聯絡類型 | `client_contacts.contact_type` | phone/email/LINE 等標準化 |
| 聯絡內容 | `contact_value_ciphertext`、`contact_value_hash` | 加密 + keyed HMAC；前端不直接拿原文 |
| 是否主要 | `client_contacts.is_primary` | boolean normalize |
| 是否同意聯絡 | `client_contacts.contact_consent` | boolean / consent flow |
| 備註 | `client_contacts.notes` | 業務備註 |
| 建立時間 | `client_contacts.source_created_at` | 來源時間 |
| 更新時間 | `client_contacts.source_updated_at` | 來源時間；CRM `updated_at` 由觸發器維護 |

## `保單` → `policies`、`policy_coverages`、`policy_parties`

| 來源欄位 | 正式落點 | 處理方式 |
|---|---|---|
| 保單ID | `legacy_source_records.source_record_key_hash`、`policies.source_key` | HMAC／來源 lineage key |
| 保單號碼 | `policies.policy_number_ciphertext`、`policy_number_hash` | 加密 + keyed HMAC |
| 保險公司 | `insurers` → `policies.insurer_id` | 先去重，再建立同工作區外鍵 |
| 險種 | `policies.policy_kind`、`policy_coverages.coverage_kind` | enum normalize |
| 保單狀態 | `policies.policy_status` | 標準化狀態 |
| 生效日 | `policies.effective_date` | 日期標準化 |
| 到期日 | `policies.expiry_date` | 日期標準化 |
| 幣別 | `policies.currency` | ISO 4217 3 碼 |
| 保費 | `policies.contract_premium` | numeric(18,2) |
| 備註 | `policies.notes` | 業務備註 |
| 建立時間 | `policies.source_created_at` | 來源時間 |
| 更新時間 | `policies.source_updated_at` | 來源時間；CRM `updated_at` 由觸發器維護 |
| 資料來源 | `policies.source_system` | source lineage |
| 商品代碼 | `policy_coverages.product_code` | 主約／附約保障資料 |
| 商品名稱 | `policy_coverages.product_name` | 主約／附約保障資料 |
| 主附約類型 | `policy_coverages.coverage_kind` | main/rider normalize |
| 要保人身分識別碼 | `policy_parties`（role=`policyholder`） | 以 identity HMAC 解析 client；不保留明文 |
| 被保險人身分識別碼 | `policy_parties`（role=`insured`）或 `policy_members` | 個人／企業團體分流 |
| 保額 | `policy_coverages.sum_assured` | numeric(18,2) |
| 保額單位 | `policy_coverages.sum_assured_unit` | 單位標準化 |
| 繳費年期 | `policies.payment_term_years` | numeric normalize |
| 繳別 | `policies.payment_frequency` | enum normalize |
| 繳費方式 | `policies.payment_method` | 標準化文字 |
| 累計保費 | `policies.total_premium` | numeric(18,2) |
| 原始資料JSON | `legacy_source_records.payload_ciphertext` | 加密隔離，待人工核准 |

企業保單仍使用同一個 `policies` 主檔；以 `policy_parties.organization_id` 表達企業要保人／付款人，以 `policy_members` 表達員工或被保險成員，避免另造一套互不相容的企業保單表。

## `保單關係人` → `policy_parties`

| 來源欄位 | 正式落點 | 處理方式 |
|---|---|---|
| 保單關係人ID | `legacy_source_records.source_record_key_hash` | HMAC／來源 lineage key |
| 保單ID | `policy_parties.policy_id` | 同工作區複合外鍵 |
| 客戶ID | `policy_parties.client_id` | identity resolution 後建立 |
| 關係人角色 | `policy_parties.role` | policyholder/insured/premium_payer/beneficiary 等 |
| 受益比例 | `policy_parties.beneficiary_share` | numeric normalize |
| 備註 | `policy_parties.notes` | 業務備註 |
| 建立時間 | `policy_parties.source_created_at` | 來源時間 |
| 姓名 | `policy_parties.external_name_ciphertext` | 尚未匹配時加密快照，可與已匹配 client 並存 |
| 身分識別碼 | `policy_parties` 的匹配 hash／加密 envelope | 不保留明文 |
| 原始資料JSON | `legacy_source_records.payload_ciphertext` | 加密隔離 |

## `家戶關係` → `client_relations`、`households`、`household_members`

| 來源欄位 | 正式落點 | 處理方式 |
|---|---|---|
| 家戶關係ID | `legacy_source_records.source_record_key_hash` | HMAC／來源 lineage key |
| 客戶ID | `client_relations.from_client_id` | 同工作區複合外鍵 |
| 關係客戶ID | `client_relations.to_client_id` | 同工作區複合外鍵 |
| 關係類型 | `client_relations.relation`、`household_members.relation_to_head` | relation normalize |
| 是否同戶 | `client_relations.same_household` | true 時再建立 household membership |
| 備註 | `client_relations.notes` | 業務備註 |
| 建立時間 | `client_relations.source_created_at` | 來源時間 |
| 關係人姓名 | `client_relations.related_name_ciphertext` | 加密待匹配快照 |
| 關係人身分識別碼 | `client_relations.related_identity_hash` | keyed HMAC |
| 原始資料JSON | `legacy_source_records.payload_ciphertext` | 加密隔離 |

## `讀取紀錄` → `source_access_events`

| 來源欄位 | 正式落點 | 處理方式 |
|---|---|---|
| 讀取紀錄ID | `source_access_events.source_event_key_hash` | keyed HMAC |
| 讀取者 | `source_access_events.reader_hash` | keyed HMAC |
| 資料表名稱 | `source_access_events.source_table` | allowlist／schema metadata |
| 資料識別碼 | `source_access_events.source_record_key_hash` | keyed HMAC |
| 讀取目的 | `source_access_events.purpose` | 業務目的 |
| 讀取結果 | `source_access_events.result` | success/denied/error normalize |
| 讀取時間 | `source_access_events.occurred_at` | timestamptz |

## 執行檔與安全邊界

- 正式 migration：[202608020001_organizations_and_source_completeness.sql](../supabase/migrations/202608020001_organizations_and_source_completeness.sql)
- 外鍵驗證 migration：[202608020002_validate_organization_source_constraints.sql](../supabase/migrations/202608020002_validate_organization_source_constraints.sql)
- 唯讀映射預覽：[legacy_crm_mapping_preview.py](../scripts/legacy_crm_mapping_preview.py)
- 預覽報告：[LEGACY_CRM_MAPPING_PREVIEW.json](./LEGACY_CRM_MAPPING_PREVIEW.json)
- 目前完成的是 schema／欄位覆蓋與候選摘要，不是正式匯入；正式匯入仍需 identity resolution、人工核准、筆數核對、回復演練與 audit readback。
