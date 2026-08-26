# Vector Runtime Evidence（2026-08-26）

## 範圍

- 目標：本機 Supabase synthetic runtime
- 不包含真實客戶資料、不代表正式環境已部署

## 結果

執行 `scripts/check-vector-runtime.ps1`（warm-up 2 秒、health timeout 30 秒、poll 3 秒）結果：

```text
Vector runtime gate passed: Vector healthy, no restart, Analytics healthy, no recent sink connection errors.
```

這表示本機 Vector container 健康、沒有在檢查期間重啟、Analytics 健康，且最近沒有 sink connection error。正式環境仍需在目標部署環境用相同腳本或等效檢查重新驗證。
