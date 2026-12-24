---
title: Git 工程實踐：SSH 憑據、日常工作流與發佈流程
description: 用 1Password 管理 SSH 密鑰、gh CLI 管理倉庫、worktree 並行開發，以及 release 分支到打 tag 的發佈基線
date: 2026-07-16
updated: 2026-08-29
topic: engineering
tags:
  - git
status: evergreen
draft: false
---

> 整理自 2025-06 至 2025-10 的實踐筆記，覆蓋 macOS 與 WSL 兩種環境。

圍繞 Git 的日常問題集中在四類：SSH 私鑰怎麼存才安全又能多機同步、多倉庫/組織倉庫的操作怎麼做高效、主分支開發中途要緊急修復怎麼避免 stash 來回倒、版本發佈在哪個分支做版本號在哪打 tag。這篇按這四條線整理已驗證的做法。

## 私鑰進 1Password，不裸存磁盤

私鑰文件放在普通目錄裡，容易被其他進程、備份或同步工具讀到。1Password SSH Agent 把私鑰保存在加密庫中，簽名操作在 Agent 內完成，終端和 IDE 通過 socket 請求籤名，不需要直接讀取私鑰文件。`~/.ssh/config` 一段配置即可接入：

```text
Host *
  IdentityAgent "~/Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock"
  IdentitiesOnly yes
```

GitHub 側同一把 ed25519 公鑰**雙上傳**：Settings → SSH keys 中分別選 **Authentication Key** 與 **Signing Key**，同時解決登錄與提交簽名；Git 簽名用 1Password 的 `op-ssh-sign`。驗證：`ssh -T git@github.com`。

## WSL 下直接用 SSH key

WSL 下走 HTTPS + libsecret helper 需要 `dbus-x11`、`libsecret`，而且要手動編譯 helper；實測裝完仍未生效，最終結論是直接生成 SSH key 最省事：

```bash
ssh-keygen -t ed25519 -C "you@example.com"
eval "$(ssh-agent -s)" && ssh-add ~/.ssh/id_ed25519
cat ~/.ssh/id_ed25519.pub | clip.exe   # 複製到 GitHub
ssh -T git@github.com
```

臨時場景可用憑據緩存：`git config --global credential.helper 'cache --timeout=604800'`。

## 倉庫日常操作交給 gh CLI

`gh repo clone` + 瀏覽器登錄，比網頁操作和手動 Token 都高效；clone 前先 `cd` 到目標目錄。

```bash
gh repo clone <org>/<repo>            # 先 cd 到目標目錄再執行
git remote -v                          # 查看遠程地址
git remote set-url origin git@github.com:<org>/<repo>.git   # 轉移/改名後同步
```

三個實踐要點：倉庫轉移到組織需目標組織先接受/邀請協作者，否則 CLI 報 422；解壓覆蓋項目目錄可能連 `.git` 一起覆蓋導致歷史丟失，重要倉庫操作前應備份 `.git`，否則只能重新 init 並關聯遠程；`.gitignore` 調整後讓已跟蹤文件生效：

```bash
git rm -r --cached .
git add .
git status --short
git commit -m "chore: refresh .gitignore"
```

## 開源 License 速查

| 許可證 | 傳播性 | 商用 | 專利授權 | 適用場景 |
|--------|--------|------|----------|----------|
| MIT | 寬鬆 | 允許 | 無 | 庫、腳手架 |
| Apache-2.0 | 寬鬆 | 允許 | 有 | 企業項目 |
| GPL-3.0 | 強傳播 | 允許 | 有 | 保證衍生品開源 |
| BSD-3-Clause | 寬鬆 | 允許 | 無 | 學術項目 |
| MPL-2.0 | 文件級 | 允許 | 有 | 插件類項目 |
| CC0 | 公共領域 | 允許 | 無 | 數據集、示例 |

選擇前還要結合項目依賴與分發方式核對許可證條款，細分場景可參考文末的 Choose a License。

## worktree 替代 stash 切換

`git worktree` 為同一倉庫檢出多個工作目錄，共享 `.git` 對象庫。主分支開發中途來緊急修復，另開一個 worktree 即可，兩邊工作區互不干擾：

```bash
git worktree add -b hotfix ./hotfix master   # 基於 master 檢出 hotfix 到 ./hotfix
git worktree list
git worktree remove ./hotfix
```

## 發佈基線：release 分支 → main 打 tag

tag 指向一個確定的 Git 對象，發佈流程需要讓它指向最終進入 main 的提交。如果 PR 使用 squash 或 rebase 合併，release 分支上的提交 SHA 會在合併後變化；即使使用普通 merge，等 main 合併完成再打 tag，也更容易讓 tag、CI 產物和回滾點保持一致。流程可以寫進 `RELEASING.md`：

```text
release/x.y.z 分支：提版本號 + 更新 CHANGELOG.md
  → PR 合併 main
  → main 上：git tag -a vX.Y.Z -m "vX.Y.Z"
  → git push origin vX.Y.Z
  → 生成 Release Notes，記錄回滾點
  → release 合回 dev（解決衝突後 push）
```

提交信息用 Conventional Commits：`feat` 新功能 / `fix` 修復 / `docs` 文檔 / `style` 格式 / `refactor` 重構 / `perf` 性能 / `test` 測試 / `chore` 構建與工具 / `revert` 回滾。

## 代理環境下的 Git

- 單倉庫禁用代理：`git -C <repo> config --local --unset http.proxy`（`https.proxy` 同步）；
- 臨時跳過：`env http_proxy= https_proxy= git clone <url>`；
- IDEA 關閉 "Use IDE proxy settings for Git"，保持 IDE 與終端行為一致。

## 適用範圍

1Password SSH Agent 的 socket 路徑為 macOS 下的默認值，Windows/Linux 路徑不同，以官方文檔為準。發佈基線適用於「release 分支 + main + dev」的分支模型；trunk-based 團隊直接在 main 打 tag。WSL libsecret 的失敗結論是 2025-06 在 Ubuntu 22.04 上的實測，新版本可能已改善，但 SSH key 方案始終更簡單。

## 參考資料

- [1Password SSH Agent](https://developer.1password.com/docs/ssh/)
- [git-worktree 文檔](https://git-scm.com/docs/git-worktree)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Choose a License](https://choosealicense.com/)
