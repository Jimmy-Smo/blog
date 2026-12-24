# 學習筆記（2025‑06‑18 ~ 2025‑06‑19 凌晨）

> 歸檔說明：這是舊版按日期記錄的學習筆記，內容未按當前發佈標準重新核驗。
> **主題**：主題涵蓋 Git Worktree、多賬戶 GitHub 配置、Python venv/pyenv 管理、WSL2 踩坑排查
## 1. Git & GitHub 進階
### 1.1 `git worktree` 多分支並行
- **核心命令**  
  ```bash
  # 基於 master 創建並檢出 hotfix 分支到 ./hotfix 目錄
  git worktree add -b hotfix ./hotfix master
  
  # 查看所有工作樹
  git worktree list
  
  # 刪除工作樹
  git worktree remove ./hotfix
  ```
- **適用場景**：主分支開發途中需緊急修復；減少 `stash`/切分支往返。

### 1.2 倉庫轉移後本地同步
```bash
# 更新 origin
git remote set-url origin git@github.com:sandlight-studio/til.git
# 若需重命名目錄
mv ~/code/til ~/code/sandlight-til
```
> 🎯 提醒：確保 GitHub 組織已接受轉移，否則 CLI 報 422。

### 1.3 “Choose a license” 速覽

| 許可證 | 傳播性 | 商用 | 專利許可 | 適用建議 |
|--------|--------|------|---------|---------|
| MIT | 寬鬆 | ✅ | ❌ | 庫、腳手架 |
| Apache‑2.0 | 寬鬆 | ✅ | ✅ | 企業友好 |
| GPL‑3.0 | 傳染 | ✅ | ✅ | 保證衍生品開源 |
| BSD‑3 | 寬鬆 | ✅ | ❌ | 學術項目 |
| MPL‑2.0 | 文件級 | ✅ | ✅ | 瀏覽器插件 |
| CC0 | 公共領域 | ✅ | ❌ | 數據集/示例 |

---

## 2. Python 開發環境（WSL）

### 2.1 venv 創建失敗 (`ensurepip`)
- 解決：`sudo apt install python3.10-venv` ➜ 重新 `python3 -m venv .venv`.

### 2.2 VS Code 連接 WSL 提示 “Permission denied”
- 原因：`code` 可執行位於 NTFS；`/tmp` 權限衝突。  
  解決：  
  ```bash
  sudo chown $USER:$USER /tmp
  # 或將 VS Code 安裝至 C:\Users\Jimmy\AppData\
  ```

### 2.3 升級項目 Python 版本
- 使用 **pyenv** 創建全局 3.12.3  
  ```bash
  pyenv install 3.12.3 && pyenv global 3.12.3
  ```
- 在 `pyproject.toml` 中調整  
  ```toml
  [project]
  requires-python = ">=3.12"
  ```
- 觸發 CI 改用新解釋器。

---

## 3. WSL 用戶 & Node 環境

| 任務 | 命令 |
|------|------|
| 設置默認登錄用戶 | `ubuntu config --default-user jimmy` |
| 臨時以 root 登陸 | `wsl -u root` |
| 安裝 `nvm` | `curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash` |
| 切換 Node 版本 | `nvm use 20` |

---

## 4. 即戰行動計劃（未來 7 天）

1. **公開項目** – 將 `ai-testcase-gen` 初始化並寫首篇 README；
2. **LeetCode x Python** – 每日 2 題並彙總至 `til/leetcode`.
3. **反饋循環** – 每晚 22:30 回顧當天 commit log，寫 3 行 retro。

---
