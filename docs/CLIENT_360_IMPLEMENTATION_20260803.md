# 客戶 360 本批實作紀錄

## 已完成

- 客戶首頁：基本資料、經歷／學歷、財務 KPI、地址集合、金融資產／房屋土地明細。
- 年齡由生日即時計算，不另存容易過期的 age 欄位。
- Notion 對齊欄位已採唯讀稽核：保戶、企業、壽險、產險、團險、事務紀錄。
- demo provider 可完整編輯合成客戶 360；不含真實身分證號。
- Supabase adapter `getClient360` 已讀取 clients、client_addresses、client_financial_profiles、client_financial_assets、households、household_members、policy_parties、policies、policy_coverages 與 insurers。
- 正式 adapter 對保單號碼與資產／銀行敏感欄位預設遮罩，不把 ciphertext 解密後送到前端。
- 面談明細寫入改用 `create_visit_interaction` owner-only、security-invoker RPC；位置、與會者、需求、建議、決策使用 AES-GCM envelope 與 HMAC lookup hash。

## 欄位決策

- `住家／公司／帳單／其他地址` 用多筆 `client_addresses`，不再把所有地址塞進單一欄位。
- `股票／定存／基金／債券／現金／房屋／土地／車位／其他` 使用資產明細；保留估值、持有比例、貸款金額、貸款機構、利率、年期、月付金與估值日。
- `個人金融資產`、`個人不動產`、`個人總資產` 由明細 trigger 重新計算；家庭年收入／家庭總資產由顧問輸入。
- `身分證字號`、往來銀行與拜訪明細只接受加密寫入；缺少加密金鑰時 fail closed。
- Notion 的壽險主約／附約與要保／被保關係對應正式 `policies`、`policy_coverages`、`policy_parties`，不以文字欄位取代關聯。

## 驗證證據

- `npm.cmd test`：19 tests passed。
- `npm.cmd run check`：TypeScript passed。
- `npm.cmd run build`：Vite + server bundle passed；仍有 analytics 未設定與 bundle >500 kB 的提醒。
- `npm.cmd run schema:validate`：schema validation passed。
- `npm.cmd run security:test:local`：0003、0004、0005、0006 全部通過；0006 輸出 `CLIENT 360 SECURE WRITE RPC MATRIX PASSED`。
- Docker runtime 中 Supabase Vector、Analytics 與其餘服務皆完成 health check；正式部署前仍需再於目標環境重跑。
- `scripts/check-vector-runtime.ps1` 已加入部署前閘門：檢查 Vector／Analytics health、Vector restart count 與最近的 sink connection refused。

## 明確邊界

- 目前沒有匯入真實客戶資料。
- 目前沒有正式部署。
- Notion 只做 search/fetch 欄位稽核，沒有建立、更新、刪除或匯入任何 Notion 資料。
- 真實資料匯入仍需先完成 mapping preview、人工審核、備份與可回復流程。
