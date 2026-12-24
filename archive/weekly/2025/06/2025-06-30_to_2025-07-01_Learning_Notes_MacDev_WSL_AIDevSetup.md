---
title: 🧠 學習筆記（2025‑06‑30 ~ 2025‑07‑01）
date: 2025‑07‑01
status: archived
description: Mac 開發環境配置、WSL 性能分析、Claude Code 與 VSCode 整合、Node.js 與 nvm 管理
---

> **時間窗口**：2025‑06‑30 00:00 — 2025‑07-01 23:59  
> **關鍵詞**：Mac M4 性能評估、WSL 效率瓶頸、Node/npm 版本管理、Claude Code 實戰接入

---

## 1. Mac mini (M4) 開發環境體驗評估

### 1.1 編譯性能測試對比
- 項目對比測試顯示：Mac mini M4 編譯同一 Java 項目僅需 **1 分鐘內**，而 Windows AMD 6800H 需 **5 分鐘以上**
- 體現 Apple Silicon 架構在代碼編譯、熱啟動場景下對 Java/Kotlin 的原生性能優勢

### 1.2 設備購入判斷
- **參考價格**：M4+32G+512G 版，教育優惠+國補下來，6500
- **評估邏輯**：
  - 用於夜間 Cursor + Claude 學習、寫作場景最優
  - 不建議升級 M4 Pro / 48G RAM，理由：價格增幅過大（接近 2 萬）且任務未飽和

---

## 2. WSL 開發環境瓶頸分析

### 2.1 性能問題定位
- 發現 VSCode 打開 Windows Java 項目，通過 WSL2 編譯時：
  - WSL 佔用高達 **5G 內存 + 50% CPU**
  - 即使關閉 Cursor 後，資源未自動釋放
- 原因可能包括：
  - 項目在掛載路徑（/mnt/c/...）下 I/O 性能差
  - WSL 線程常駐、未按預期回收

### 2.2 解決建議
- 項目建議 clone 到 WSL 內部，如 `~/code`
- 用 VSCode Remote WSL 打開，避免 Windows↔WSL 文件系統穿透開銷
- Gradle 緩存也應設在 Linux 目錄下

---

## 3. Claude Code + VSCode 實戰連接調試

### 3.1 安裝流程梳理
```bash
npm install -g @anthropic-ai/claude-code
```
- 已確認 VSCode 可打開 WSL 項目併成功接入 Claude Code 後端
- 安裝路徑統一在 WSL 內部 Node 環境下管理

### 3.2 問題解決：
- WSL 中普通用戶權限問題已排查；
- 通過使用 `nvm` 成功安裝 Node 22.17.0 + npm 10.9.2，並準備升級至 npm 11.4.2

---

## 4. Node.js / npm / nvm 管理最佳實踐

### 4.1 安裝步驟（WSL 環境）
```bash
nvm install --lts
nvm use --lts
```
- Node 路徑驗證：
```bash
which node
which npm
node -v
npm -v
```
- 默認路徑：`~/.nvm/versions/node/...`

### 4.2 升級 npm 到最新版
```bash
npm install -g npm@11.4.2
```
> **建議**：如遇 `npm fund` 提示可忽略，主要關注版本升級即可

---

## 5. 其他要點 & 工具碎片
- `WSL git config --global credential.helper` 建議使用 cache + timeout：
  ```bash
  git config --global credential.helper 'cache --timeout=604800'
  ```

---

## 6. 下一步行動計劃（Next Steps）

- [ ] 完成 Claude Code 的 Java + Python 實戰測試（單文件/多文件/目錄處理）
- [ ] 調研 VSCode AI 插件與 Claude Code 的配合能力（Context 深度 / 插件支持）
- [ ] Python 基礎知識學習，JVM 內容學習

---

**Embrace performance. Optimize flow. Simplify systems.** ⚙️
