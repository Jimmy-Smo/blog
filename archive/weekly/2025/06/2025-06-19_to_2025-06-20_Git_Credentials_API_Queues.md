
---
title: 📝 學習筆記（2025‑06‑19 ~ 2025‑06‑20）
date: 2025‑06‑20
status: archived
description: Git 憑據與 SSH、API 密鑰分類、Spring Retry + 分佈式鎖、RabbitMQ 重試、Gradle 鏡像及雲服務對比
---

> **時間窗口**：2025‑06‑19 00:00 — 2025‑06‑20 01:00  
> **與前日區別**：本筆記聚焦新的疑難與配置

## 1. Git 憑據與密鑰管理（WSL）

### 1.1 解決 GDBus/Secrets 報錯
```bash
sudo apt-get install -y dbus-x11   libsecret-1-0 libsecret-1-dev

# 重新編譯 Git libsecret helper（如需）
cd /usr/share/doc/git/contrib/credential/libsecret
sudo make
git config --global credential.helper /usr/share/doc/git/contrib/credential/libsecret/git-credential-libsecret
```
> **效果**：沒生效，最後是刪除了，使用SSH Key

### 1.2 SSH Key 流程（ed25519）
```bash
ssh-keygen -t ed25519 -C "jimmy@example.com"
eval "$(ssh-agent -s)" && ssh-add ~/.ssh/id_ed25519
cat ~/.ssh/id_ed25519.pub | clip.exe   # WSL
ssh -T git@github.com
```
- 建議同時設置 **簽名密鑰** 與 **登錄密鑰**，保持提交可信。

### 1.3 常用 Git Alias
| Alias | 命令 | 用途 |
|-------|------|------|
| `gf`  | `git fetch` | 快速拉取 |
| `gs`  | `git status -sb` | 精簡狀態 |
| `gco` | `git checkout` | 切分支 |

## 2. .gitignore 與目錄遷移

- 調整忽略規則後執行  
  ```bash
  git rm -r --cached .
  git add . && git commit -m "fix: refresh .gitignore"
  ```
- 本地項目移動至 `/sandlight-studio`。

---

## 3. API 密鑰類型速覽

| 類型 | 典型載體 | 特徵 | 適用場景 |
|------|----------|------|---------|
| **Basic** | `Authorization: Basic ...` | 明文編碼 | 內部系統 |
| **Bearer** | `Authorization: Bearer ...` | Opaque | OAuth2 |
| **JWT** | 三段式 Token | 自含聲明 | 微服務鑑權 |
| **HMAC** | Header/Query + HMAC | 單次簽名 | 金融 |
| **Signed URL** | URL 簽名+過期 | 無 Header | CDN |

---

## 4. Spring Retry × Redis 鎖

- 私有方法事務失效 → 需通過接口層調用或拆分成新 Bean。
- `RetryTemplate` + `LockComponent.doInLockBy` 組合：在重試前拿業務鎖，保證冪等。

---

## 5. RabbitMQ Listener 重試

- 手動 ack / nack，結合 Redis 鎖做 idempotent。
- 考慮延遲插件或死信隊列管理重試次數。

---

## 6. Gradle 鏡像與 Nexus

- 在 `settings.gradle.kts` 配置公司 Nexus 源及憑據。
- 對插件倉庫使用代理，減少外網依賴。

---

## 7. 海外雲服務對比要點

| 雲廠商 | 免費額度 | 網絡延遲 (🇨🇳→SG) | AI 服務 | 個人註冊難度 |
|--------|----------|------------------|---------|--------------|
| Google Cloud | \$300/90d | 60‑80 ms | Vertex AI / Gemini | 嚴 |
| AWS | 12 mo 免費層 | 50‑70 ms | Bedrock/SageMaker | 中 |
| Azure | \$200/30d | 60‑80 ms | OpenAI | 中 |
| 阿里雲 | 試用券 | 30‑40 ms | 百鍊/PAI | 易 |

---

## 8. 下一步待辦

- Python學習
- 熟練 Cursor + Claude Code 基本流
- Google Cloud 繼續調研

---

**Break assumptions. Build reliably.** 🚀
