# 2025-06-22 \~ 2025-06-23 學習筆記

> 歸檔說明：這是舊版按日期記錄的學習筆記，內容未按當前發佈標準重新核驗。

## 網絡工具實踐總結：Stash（iOS）、Surge+AdGuard（macOS）

---

### 1. Stash for iOS 使用要點

- **規則導入與廣告過濾**
  - 主要通過 *Override* 功能導入自定義規則，例如可莉去廣告腳本：[Remove\_ads\_by\_keli](https://clashios.app/stoverride/lodepuly_vpn_tool/Remove_ads_by_keli)。
  - 完成證書安裝，實現中間人（MITM）過濾 HTTPS 廣告。
- **機場訂閱管理**
  - 使用 [DuangKS 在線訂閱轉換](https://a.duangks.com/) 將機場訂閱批量轉換為 Stash 格式，一鍵導入。
- **Script Hub 摘要**
  - 暫未深度使用磁貼，僅導入，以備後續本地自動化需求。

---

### 2. Surge + AdGuard for macOS 實踐

- **總體方案**：Surge 負責流量分流與科學上網，AdGuard 負責系統級廣告與隱私過濾。

#### 代理鏈路與端口

- AdGuard 接管系統代理，上游設置為 Surge 的 SOCKS5 127.0.0.1:6153。
- 終端與開發環境使用 Surge 的 HTTP 代理 127.0.0.1:6152，避免 AdGuard 重複攔截。

#### 配置步驟

1. **安裝與檢查 Surge**
   - 下載並安裝 Surge macOS，首次啟動完成激活。
   - 打開 Surge 設置，確認 **HTTP Proxy Port**（默認 6152）與 **SOCKS5 Proxy Port**（默認 6153）。
2. **安裝與配置 AdGuard**
   - 下載 AdGuard for macOS 並打開。
   - 在 **Settings → Network** 中啟用 “Enable Proxy”，填寫 **127.0.0.1:6153**（Surge SOCKS5）。
   - 在 **Settings → HTTPS** 中安裝根證書，並在“鑰匙串訪問”中設為“始終信任”。
3. **系統代理調整**
   - macOS 系統偏好 → 網絡 → 當前網絡 → 高級 → 代理
     - 勾選 HTTP、HTTPS 代理，填寫 **127.0.0.1:6152**。
     - 不要同時指向 AdGuard 端口，保持代理鏈清晰。
4. **終端及 IDE 配置**
   - 在 shell 配置中：
     ```bash
     export http_proxy=http://127.0.0.1:6152
     export https_proxy=http://127.0.0.1:6152
     ```
   - 在 IntelliJ/VSCode 等 IDE 網絡設置，填寫 HTTP 代理 127.0.0.1:6152。
5. **驗證與故障排查**
   - 訪問 `http://whatismyip.akamai.com/`，檢測出口 IP 是否為科學上網節點。
   - 訪問廣告密集網站，確認 AdGuard 過濾效果。
   - 出現證書警告時，回到鑰匙串檢查 AdGuard 證書是否被信任。

---

## 個人實踐要點

- **Stash**：以 Override + 機場訂閱為主，腳本功能按需深入。
- **macOS 網絡**：Surge+AdGuard 組合最佳，Surge 分流，AdGuard 淨化。
- **證書鏈**：HTTPS 廣告過濾依賴根證書完全信任，必要時重新安裝或信任。

---

## 參考與工具鏈接

- [Remove\_ads\_by\_keli](https://clashios.app/stoverride/lodepuly_vpn_tool/Remove_ads_by_keli)
- [DuangKS 機場訂閱轉換](https://a.duangks.com/)
