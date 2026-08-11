# Staging Mapping Dry-Run Evidence

## Gate result

- Status: `READY_FOR_HUMAN_REVIEW`
- Mode: `dry-run`
- Real customer data imported: `false`
- `importedRows`: `0`
- Notion writes: `0`（Notion 維持唯讀）
- Next gate: `explicit_import_approval`

## Source verification

- Source: `國泰CRM客戶資料.sqlite`
- Size: `9,084,928` bytes
- SHA-256: `4df3c84e9aa0e0b9ce8cda4b25f81926c3274f0b5895108428a6270f5dd83bba`
- Mapping preview fingerprint matches current source: pass
- SQLite opened read-only: pass
- Source file remained unchanged after the dry-run: pass

## Validation summary

- Source tables: `6`
- Mapped tables: `6`
- Tables requiring structural review: `0`
- Total source rows inspected by count only: `15,062`
- Blank/null primary keys: `0`
- Duplicate primary keys: `0`
- Row values emitted into the manifest: `0`
- Sensitive values emitted into the manifest: `0`

## Target mapping

| Source | Target | Rows | Validation | importedRows |
|---|---|---:|---|---:|
| 保單 | `policies` | 1,288 | pass | 0 |
| 保單關係人 | `policy_parties` | 2,644 | pass | 0 |
| 客戶 | `clients` | 1,473 | pass | 0 |
| 家戶關係 | `client_relations`（再解析 `households`／`household_members`） | 2,403 | pass | 0 |
| 聯絡資料 | `client_contacts` | 2,979 | pass | 0 |
| 讀取紀錄 | `source_access_events` | 4,275 | pass | 0 |

## Artifacts

- [Mapping preview JSON](<C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\docs\LEGACY_CRM_MAPPING_PREVIEW_20260811.json>)
- [Dry-run import manifest JSON](<C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\docs\LEGACY_CRM_IMPORT_DRY_RUN_20260811.json>)
- [人工審核清單](<C:\Users\law67\Documents\Codex\LINE BOT機器人\insurance_crm\docs\LEGACY_CRM_MAPPING_REVIEW_20260811.md>)

## 絕對停止線

這份證據只代表 mapping 與結構驗證完成，並不代表已獲得正式匯入授權。下一步必須由人工確認欄位、去重、家戶關係與保單角色；在取得明確核准前，不得執行任何真實資料匯入或正式部署。
