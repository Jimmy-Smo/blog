# 內容目錄

博客文章和可以公開查看的草稿都在這裡，長期維護。

## 本地目錄

`content/` 下的子目錄只給寫作時歸類文件，站點不按目錄做導航。讀者從時間線和標籤進文章。

現有分法（有文章再開新目錄，不要用空目錄佔位）：

- `java/`：Java 語言、併發、業務開發與工程實踐
- `jvm/`：JVM 原理、GC、診斷和性能分析
- `ai-tools/`：AI 編程工具、Agent 與開發者工作流
- `engineering/`：數據庫、消息隊列、網絡、構建和交付實踐
- `business/`：商業判斷、戰略、產品和長期生存，材料來自公開演講與報道
- `reading/`：書的解讀，一本一篇，索引頁是 `hacker-news-book-list`
- `life/`：年度總結、旅行和日常好物
- `weekly/`：不定期發佈的精選週刊（尚未納入站點集合）

公開分類分兩層，都寫在 frontmatter 裡。站點只認這兩層，不認目錄。

**主題 `topic`**：一級分類，每篇必須有且只有一個，五選一：`engineering`（後端、數據庫、構建、網絡與交付，Java/JVM 也在這裡）、`ai`、`business`、`reading`、`life`（年度總結、旅行和日常好物）。主題少而固定，要加新主題，先改 `src/content.config.ts` 的枚舉和 `src/lib/posts.ts` 的 `TOPICS`。主題頁在 `/topics/<topic>/`。

**標籤 `tags`**：二級關鍵詞，英文小寫 slug，頁面上原樣顯示。可以比主題多，一般 1 到 2 個，沒有合適的就留空（`tags: []`）。只打明年還可能再寫的詞，不要把章節名、人名、一次性細節做成標籤。

現有標籤：`java` `jvm` `kotlin` `spring-boot` `webservice` `git` `mysql` `gradle` `shopify` `elasticsearch` `mq` `proxy` `kubernetes` `delivery` `claude-code` `agent` `product` `startup` `investing` `macroeconomics` `strategy` `programming` `science-fiction` `annual-review`。新詞只在你明確會再寫一篇時才加。

一次成批發布的系列文章，frontmatter 加 `series: <key>`，並在 `src/lib/posts.ts` 的 `SERIES` 裡登記索引頁。首頁「最新文章」會把整個系列摺疊成一條，指向索引頁；`/blog/`、主題頁和標籤頁仍逐篇列出。現有系列：`hn-books`（索引頁 `reading/hacker-news-book-list`）。

## 英文版

只給挑選過的文章做英文版，不做整站翻譯。英文版放在 `content/en/` 下，路徑和中文原文一致（例如 `content/en/ai-tools/agents-need-to-talk.md` 對應 `content/ai-tools/agents-need-to-talk.md`），URL 是 `/en/blog/<id>/`。frontmatter 字段和中文一樣，`topic`、`tags`、`status`、日期跟原文保持一致。

兩邊會自動互相鏈接：中文頁的元信息行出現 English 鏈接，右上角的中英切換按鈕指向對應版本；英文頁頂部自動註明「AI 輔助翻譯，以中文原文為準」。站內鏈接指向有英文版的文章時用 `/en/blog/...`，沒有英文版就鏈中文原文並註明 in Chinese。中文來源的參考資料在鏈接文字後加 (in Chinese)。

原文有實質修訂時，英文版要同步，或者在英文版裡註明落後於原文。

## 文章時間

新文章的 `date` 使用帶時區、精確到秒的 ISO 時間，例如 `2026-11-06T23:25:49+08:00`。`npm run post:new` 自動填寫；`post:publish` 保留原時間。列表與 RSS 按完整時間降序，同一時刻按文章 ID 穩定排序。不要為了排序重置舊文章時間；歷史文章僅有日期時仍保留原值。頁面顯示日期統一使用 `Asia/Taipei`。

## 發佈標準

一篇文章公開到博客前，應滿足：

1. 主題單一，標題能直接表達寫了什麼。
2. 結論和事實可以追溯到實驗、源碼或可靠來源。
3. 版本敏感內容標明適用版本和核驗日期。
4. 刪除內部項目、個人身份、賬號和未脫敏數據。
5. 圖片用 `npm run img -- <topic/slug> <圖片...>` 傳到 R2 圖床，正文引用返回的
   `https://img.jimmy42x.com/...` 絕對 URL，不提交大圖進倉庫、不引用桌面絕對路徑。
6. `draft` 設置為 `false`。

圖片下一段單獨寫一行斜體（`*圖注*`），頁面會顯示成圖注。

逐項介紹物品時，每一項都寫成「加粗名稱 + 行尾反斜槓 + 下一行說明」，頁面會排成左名稱、右說明的清單；只要有一項不這麼寫，整個列表按普通列表顯示：

```markdown
- **閃極小靈充 67W**\
  體積夠小，出門帶這一顆頭就夠。
```

參考章節統一用 `## 參考資料`，英文版用 `## References`。頁面會自動顯示為緊湊的編號列表。

新文章從 [`_template.md`](_template.md) 開始。
