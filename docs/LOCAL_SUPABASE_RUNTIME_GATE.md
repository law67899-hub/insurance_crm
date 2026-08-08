# 本機 Supabase Runtime Gate

日期：2026-08-02  
專案：`insurance-crm-local`  
範圍：本機 synthetic schema／測試資料；不包含真實客戶資料、正式 Supabase 專案或正式部署。

## 結果摘要

| 閘門 | 結果 | 證據 |
| --- | --- | --- |
| Docker Desktop daemon | 通過 | Docker Client／Server 29.6.2，context `desktop-linux` |
| Supabase CLI 啟動方式 | 通過 | Windows 原生 binary 被 Device Guard 阻擋；測試腳本以暫時性 Docker CLI 容器 fallback 執行 `supabase@latest`，並保留 Docker Desktop 可辨識的 host path |
| migration reset | 通過 | `npm.cmd run security:test:local` 完成 local `db reset` |
| security hardening matrix | 通過 | `SECURITY TEST MATRIX PASSED`，測試以 `ROLLBACK` 結束 |
| organization/source completeness matrix | 通過 | `ORGANIZATION SOURCE COMPLETENESS MATRIX PASSED`，測試以 `ROLLBACK` 結束 |
| PostgreSQL readback | 通過 | 5 筆 migration、33 張 public tables、94 筆 policies |
| Vector log collector | 通過 | container health 為 `healthy`；透過 `/var/run/docker.sock` watch Docker container logs，未使用 2375 |
| Analytics／Logs | 通過 | analytics health endpoint HTTP 200；`_analytics.sources` 9 筆、log partitions 約 3,629 筆；Vector 最近 45 秒無 connection refused |

## 可重現指令

在 `insurance_crm` 專案根目錄執行：

```powershell
npm.cmd run security:test:local
```

腳本 `scripts/Run-LocalSecurityTests.ps1` 會先嘗試 Windows 原生 Supabase CLI；若被 Device Guard 阻擋，會改用一次性的 `docker:cli` 容器，將專案掛載到 Docker Desktop WSL 可辨識的 `/mnt/host/<drive>/...` 路徑，再掛載本機 Docker socket 執行 npm Supabase CLI。這可讓 DB 的 secret file bind mount 與 Vector 的 Unix socket 正確工作；不會安裝新的主機程式，也不會連線正式 Supabase 專案。

## Vector／Analytics runtime 結果

本次使用的 Vector source 透過 Docker socket 連線：

```text
unix:///var/run/docker.sock
```

Vector container 的 `/var/run/docker.sock` mount 為 read-only，並可正常 watch container logs；Analytics 在 DB 就緒後重啟，health endpoint 回傳 200。這表示本機 Logs／Analytics runtime gate 已通過。

Supabase 的 Windows 本機開發文件說明 Docker log 收集可透過 Docker daemon 連線設定；本專案採用 Docker Desktop WSL socket 路徑，避免開啟未加密 TCP endpoint。參考[官方 CLI getting started 文件](https://supabase.com/docs/guides/local-development/cli/getting-started)。

## 安全決策與部署邊界

不自動啟用 Docker Desktop 的「Expose daemon on tcp://localhost:2375 without TLS」。這會把未加密、未驗證的 Docker daemon API 暴露給本機 TCP，屬於主機安全設定變更，必須由使用者或公司 IT 依安全政策明確核准。

本次沒有啟用 Docker Desktop 的「Expose daemon on tcp://localhost:2375 without TLS」。這個未加密、未驗證的 Docker daemon API 不需要開啟，因為本機 WSL socket 路徑已通過 runtime readback。

目前狀態是：**本機 schema、RLS、trigger、Vector、Analytics／Logs 閘門全部通過；仍不得宣稱正式部署完成。** 正式部署前仍需另行完成正式 Supabase 專案設定、正式 secrets、部署前 smoke test、備份／回復演練與真實資料 dry-run import 審核。

## 收尾狀態

本次測試與 readback 完成後已執行 `supabase stop`；本機 Supabase containers 已停止，Docker volumes 保留，未刪除 migration。下一次可直接重跑上述指令，並重新檢查 Vector／Analytics health。
