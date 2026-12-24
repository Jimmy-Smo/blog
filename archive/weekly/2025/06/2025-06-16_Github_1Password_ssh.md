# TIL: GitHub 與 1Password SSH 實踐精要

> 歸檔說明：這是舊版按日期記錄的學習筆記，內容未按當前發佈標準重新核驗。

## 1. GitHub CLI 操作與工程目錄管理

- 學會用 `gh repo clone` 快速從 GitHub 組織克隆倉庫，理解 clone 的本地目錄規則，以及遇到同名目錄時如何處理。
- 掌握了 Git 遠程倉庫地址（origin）的查看、替換與自定義操作方式，便於本地與雲端倉庫同步。
- 瞭解了 VS Code Git 面板、命令面板常用快捷鍵與操作流程（如切換面板、推送、拉取、提交等）。
- 體驗到命令行工具與現代編輯器的高效協同，極大提升了日常工程效率。

## 2. SSH 密鑰管理與 1Password 集成

- 認識到安全管理 SSH 私鑰、避免裸存本地磁盤的重要性。
- 學習如何在 1Password 中生成、存儲和管理 SSH 密鑰，確保私鑰受控且便於多機同步。
- 理解了用 1Password SSH Agent 代替傳統 `~/.ssh/id_rsa`，實現無密碼安全認證與 GitHub SSH 登錄。
- 掌握瞭如何將公鑰添加到 GitHub 賬戶，配合 1Password 實現“無縫+安全”的 SSH Push/Pull。
- 熟悉了 1Password 插件、Agent 後臺服務在終端/IDE 中的具體調用方式，以及常見問題排查方法。

## 3. 實戰體會與工程化觀點

- 理解到工具鏈（如 1Password + GitHub + VS Code）組合能顯著提升開發效率與賬戶安全。
- 意識到 SSH Key 與 Token、密碼等認證方式的對比優勢，特別是在多設備和企業場景下。
- 學會在 TIL 項目裡及時記錄和總結新知，為後續積累知識資產和團隊共享做準備。
- 在多次初始化、clone、push 過程中，遇到目錄、身份、歷史覆蓋等問題，能及時定位並採取修復措施。

---

# 2025-06-16 -2- WSL 安裝與網絡優化實踐記錄

今天通過 ChatGPT 的指引，完成了 Windows 子系統 WSL 的手動安裝與網絡配置優化，構建了初步開發環境並解決 GitHub 連接緩慢的問題。

---

## ✅ 安裝 WSL 並導入 Ubuntu 22.04

* 沒有使用 Microsoft Store，而是手動下載Ubuntu安裝包；
* 利用 `wsl --import` 命令自定義安裝路徑並導入 Ubuntu 22.04：

  ```bash
  wsl --import Ubuntu-22.04 D:\WSL\Ubuntu2204 ubuntu2204.appx
  ```
* 創建新用戶，完成基本初始化；
* 參考資料：[Spencer Woo 的博客指南](https://dowww.spencerwoo.com/)

---

## 🛠 安裝 zsh 與 Oh My Zsh

* 安裝 zsh 後使用 `chsh -s $(which zsh)` 設置默認 shell；
* 安裝 [Oh My Zsh](https://ohmyz.sh/) 以提升交互體驗；
* 尚未補充插件，計劃後續引入 `zsh-autosuggestions` 與 `zsh-syntax-highlighting`。

---

## 🌐 解決 GitHub 網絡訪問問題（WSL2 網絡優化）

* 遇到 GitHub 鏈接緩慢問題；
* 參考資料：[lmk123 博客 Issue #89](https://github.com/lmk123/blog/issues/89)；
* 沒有采用破壞性做法（如 `sudo rm /etc/resolv.conf`）；
* 而是通過設置 WSL 網絡為“鏡像宿主機（mirrored）”方式，自動繼承 Windows 的 DNS；

---

## 📌 總結

* 搭建了一個乾淨且受控的 Ubuntu 開發環境；
* 網絡設置完成代理，設置鏡像倉庫等；
* 下一步計劃補充命令行工具和 Git 配置，逐步打磨 WSL 使用體驗。
