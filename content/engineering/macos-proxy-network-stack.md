---
title: macOS 代理工具棧：Surge + AdGuard 組合與網絡排錯
description: 在 macOS 上搭建穩定的代理與廣告過濾組合，理解代理鏈路衝突的成因，並掌握一套網絡診斷命令
date: 2026-07-15
updated: 2026-08-29
topic: engineering
tags:
  - proxy
status: versioned
draft: false
---

> 整理自 2025-06 至 2025-10 的筆記，驗證環境為 macOS 15.5 到 26、Surge 5、AdGuard for macOS。

macOS 上同時需要「流量分流」和「系統級廣告過濾」，會遇到一串連帶問題：代理工具怎麼選、Surge 與 AdGuard 同開後出站行為不可預期怎麼定位、終端/IDE/Git 的代理怎麼與 GUI 工具對齊、網絡不通時用什麼命令組合排查。這篇把選型、衝突根因和一套排錯流程放在一起。

## 選型：Surge、Stash 還是 Clash 系

需要複雜策略、腳本與調試時，我會選 **Surge**；只需要基礎代理時，**Stash** 的配置更簡單。2025 年在同一臺 Mac 上觀察到 Stash 穩態約 230 MB，Clash Verge 雙進程常駐峰值超過 800 MB，這組數據只用於比較當時的版本，不能代表其他機器和後續版本。

## TUN 與系統代理/PAC 為什麼會打架

先分清三個概念：

- **系統代理**：應用自願遵守的 HTTP/SOCKS 設置，CLI 工具默認不讀；
- **PAC**：按腳本決定每個請求走哪個代理，同樣依賴應用配合；
- **TUN（增強模式）**：創建虛擬網卡接管**所有** IP 流量，不依賴應用配合。

TUN 已經在 IP 層接管流量，再疊加系統代理、PAC 或另一套 DNS 重定向時，兩套工具可能同時改路由和解析結果。TUN 與系統代理並非必然衝突，但出問題後很難判斷流量經過了哪一層。我的處理原則是只留一個流量入口，再把另一個工具接到它的上游或下游。

## HTTPS 過濾依賴 MITM 證書

AdGuard 開啟 HTTPS 過濾後，需要由官方應用安裝過濾證書並讓系統信任。證書只從應用內安裝，出現警告時先檢查證書狀態與排除列表。啟用證書固定（certificate pinning）的應用不能被這類方式過濾，需要加入排除列表。

## 代理鏈配置：兩條鏈路不要交叉

需要同時保留 AdGuard 系統過濾和 Surge 分流時，可以讓 AdGuard 做流量入口，把 Surge 配成它的出站代理。終端與 IDE 不需要廣告過濾，可以直接指向 Surge HTTP 代理 `127.0.0.1:6152`。配置步驟如下：

1. Surge：關閉增強模式，確認 HTTP 端口 6152、SOCKS5 端口 6153；
2. AdGuard：保持保護開啟，在 Network 的 Outbound proxy 中填 Surge SOCKS5 `127.0.0.1:6153`；
3. 不再手動疊加系統代理或 PAC，讓 AdGuard 負責系統流量入口；
4. 終端/IDE：

   ```bash
   export http_proxy=http://127.0.0.1:6152
   export https_proxy=http://127.0.0.1:6152
   ```

5. 驗證：`curl http://whatismyip.akamai.com/` 看出口 IP；訪問廣告密集站點看過濾效果。

> 若改用 **TUN 模式**，不要沿用上面的代理鏈配置。先只開啟 Surge 增強模式，確認網絡正常後，再逐項啟用 AdGuard 的功能；一旦出現路由、DNS 或證書異常，就回到單一流量入口。不同 macOS 與應用版本的 Network Extension 行為可能變化，選項名稱以當時界面為準。

## 精細分流與例外

按進程繞過代理（規則需放在通用規則之前，用實時日誌驗證）：

```text
PROCESS-NAME,"Microsoft Edge Helper",DIRECT
```

Git 側單倉庫禁用代理 / 臨時跳過：

```bash
git -C <repo> config --local --unset http.proxy
env http_proxy= https_proxy= git clone <url>
```

IDEA 中關閉 "Use IDE proxy settings for Git"，避免 IDE 與終端行為不一致。

## 網絡診斷速查

排錯按這個組合走：`ping`（連通性）→ `traceroute`（路徑）→ `nc/telnet`（TCP 可達）→ `curl -v`（HTTP 細節）→ `dig +trace`（DNS 鏈路）。兩個容易誤讀的現象：traceroute 的星號只表示中間節點不回 ICMP 或報文被過濾，**不必然是端到端丟包**；Surge 增強模式裡出現 `198.18.x.x`，通常是它為域名分配的 fake IP，`198.18.0.0/15` 本身也是 IANA 預留的網絡設備基準測試地址段。

| 目的 | 命令 |
|------|------|
| 連通性/抖動 | `ping <host>` |
| 路徑追蹤 | `traceroute <host>` |
| TCP 端口可達 | `nc -vz <host> <port>`；`telnet` 逃逸鍵 `^]`（Ctrl+]） |
| HTTP 細節 | `curl -v <url>` |
| DNS 解析鏈路 | `dig <domain> +trace`，對比 `resolv.conf`/網絡偏好設置 |
| 本機監聽端口 | macOS 用 `lsof -iTCP:<port> -sTCP:LISTEN -n -P`（`ss` 是 Linux 工具） |

## 適用範圍

端口 6152/6153 是 Surge 默認值，改過配置以實際為準。結論基於 Surge 5 與 2025 年版本的 AdGuard/Stash，GUI 選項名稱可能隨版本調整。MITM 過濾對啟用證書固定（certificate pinning）的應用無效。「明確定義哪條鏈路用哪個出口」比追求全自動更可維護，VPN/多代理並存時尤其如此。

## 參考資料

- [Surge 官方手冊](https://manual.nssurge.com/)
- [Surge DNS 與 fake IP](https://manual.nssurge.com/dns/advanced.html)
- [AdGuard for Mac 文檔](https://adguard.com/kb/adguard-for-mac/overview/)
