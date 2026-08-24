# 保險話術庫匯入 Runbook

1. 本機建立並驗證 manifest，記錄來源與 manifest hash。
2. 執行 schema、型別、單元測試與本地 Supabase 安全矩陣。
3. 使用既有 guarded migration workflow 套用 staging migration。
4. 僅在 server 設定 `MESSAGE_LIBRARY_IMPORT_MANIFEST_PATH`，不可由瀏覽器輸入路徑。
5. 開啟 `/imports`，確認 1,224 筆與 A1-A9/A10 分開計數後，人工核准。
6. 套用後記錄 receipt ID，執行 staging security matrix 與 readback。
7. 驗證 `/message-library`、客戶、提醒、排程、收藏、最近使用、A10 指南、個人化與複製流程。
8. 確認沒有 LINE 傳送、群發或主動外呼按鈕。
9. A15/A16 維持未完成，直到另行完成 runtime gate。

本 runbook 不授權正式環境匯入；`-Preview` 永遠是唯讀，`-ConfirmStaging` 需人工憑證與批准。
