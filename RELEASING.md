# 發佈流程

本倉庫使用 `dev` 準備發佈，通過 PR 合併到 `main`。版本號採用語義化版本（若本輪需要打標籤）。

本倉庫以公開 Markdown 內容為主，**可以沒有**根目錄 `VERSION` 文件。若打標籤：

- 標籤名為純版本號（如 `0.3.0`），**不加** `v` 前綴
- 在 PR / Release 說明裡寫清本版包含的 `content/` 變化

## 分支約定

| 分支 | 角色 |
|------|------|
| `dev` | 日常整理與發佈準備；可領先 `main` |
| `main` | 已合併的穩定公開內容 |

發佈或任意 `dev → main` PR 合併後，`dev` 應**接上** `main` tip（behind 為 0）。默認 **merge `main` → `dev`**，不要默認 force 用 `main` 覆蓋遠端 `dev`。

發版之後繼續寫在 `dev` 上的內容屬於下一輪發布，不要回改已打標籤 Release 的說明。

## 發佈步驟

1. 在 `dev` 完成內容整理；正式文檔 frontmatter 完整（`title`、`date`/`updated`、`tags`、`status`、`draft: false` 等）。
2. 若本輪要打版本標籤：準備 CHANGELOG 式說明（Release notes 或單獨記錄），版本號前後一致。
3. 自檢：無密鑰與未脫敏隱私；內部鏈接可解析；`draft` 不為公開誤開。
4. 推送 `dev`，創建從 `dev` 到 `main` 的 PR。
5. 確認檢查通過後合併 PR。
6. （可選）在合併後的 `main` 上打標籤併發布 GitHub Release：

   ```bash
   git checkout main
   git pull origin main
   git tag <version>          # 例：0.3.0，無 v 前綴
   git push origin <version>
   gh release create <version> --generate-notes --title "<version> 簡短中文標題"
   # 或：--notes-file / GitHub UI；勿留草稿
   ```

   若本輪只合內容、不打點版本，可跳過本步，但仍須做步驟 7。

7. **把 `main` 回灌進 `dev`**，避免 `dev` behind `main`。

   ```bash
   # 回灌前：工作區乾淨；該 push 的提交已 push
   git checkout dev
   git pull origin dev
   git merge origin/main
   git push origin dev
   ```

   確認 `dev` 相對 `origin/main`：**behind 為 0**（可以 ahead）。

8. （可選）本地 `dev` 指針混亂時：

   ```bash
   git checkout main
   git branch -D dev
   git checkout -b dev origin/dev
   ```

   **不要**默認 force 重置遠端 `dev` 到 `main`。

## 發佈核對

- [ ] 公開文檔非 draft；鏈接與 frontmatter 抽查通過
- [ ] 若打標籤：標籤 / Release 版本一致，無 `v` 前綴；Release 非草稿
- [ ] `main` 與 `dev` 均已推送；`dev` 相對 `main` **behind 為 0**（允許 ahead）
- [ ] 無密鑰、未脫敏隱私
