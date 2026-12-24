# 拾霧

[拾霧](https://jimmy42x.com) 是我的個人博客，寫搞懂了的技術，也寫看到的、想到的。文章寫到自洽了再發布，本地按目錄歸類，站點按時間和標籤瀏覽。

## 本地開發

站點由 [Astro](https://astro.build/) 構建為純靜態文件，託管在 Cloudflare Workers Static Assets，搜索由 Pagefind 生成。

```bash
npm install
npm run dev        # 本地開發，包含草稿
npm run build      # 構建 dist/ 和搜索索引
npm test           # 時間排序與發文腳本回歸
npm run cf:dev     # 按線上環境預覽，需要先 build
```

## 寫作

- [`content/`](content/)：文章和可以公開查看的草稿
- [`archive/weekly/`](archive/weekly/)：2025 年舊週記，只作歸檔

```bash
npm run post:list                              # 查看文章狀態
npm run post:new -- <topic/slug> "標題"         # 新建文章
npm run post:publish -- <topic/slug>           # 發佈，保留文章日期
npm run img -- <topic/slug> <圖片...>           # 壓縮並上傳圖片
```

文章 frontmatter 由構建期 schema 校驗。其中：

- `date` 是文章時間，新文記錄到秒並帶時區（如 `2026-11-06T23:25:49+08:00`），按完整時間降序排列；不因修訂或集中發佈而重置。舊文只有日期的寫法仍兼容。頁面日期統一按 `Asia/Taipei` 顯示。
- `updated` 是最後一次實質修訂日期
- `draft: true` 不生成博客頁面，但源文件仍會出現在公開倉庫
- `status` 可選 `evergreen`、`versioned` 或 `archived`

技術文章不套固定目錄，但要交代驗證過程和適用邊界。涉及版本、產品、價格或政策時，註明版本或核驗日期。

圖片統一上傳到 `img.jimmy42x.com`。腳本會縮放、轉為 WebP，並在文件名中加入內容哈希，避免 CDN 緩存舊圖；同時把最終尺寸記入 `src/data/image-sizes.json`，構建時由 rehype 插件給正文 `<img>` 補上 `width/height` 和懶加載屬性，避免加載時跳版。

## 發佈

- `dev` 用於日常整理，`main` 保存穩定公開內容
- 推送到 `main` 後由 Cloudflare Workers Builds 自動部署，PR 會生成預覽地址
- `npm run cf:deploy` 只用於應急，完整流程見 [RELEASING.md](RELEASING.md)

## 公開邊界

倉庫可以保存成稿和公開草稿，但不提交：

- 工作項目的內部信息、真實賬號、密鑰或未脫敏數據
- 未整理的個人復盤和會議原文
- 僅用於備份的 PDF、音視頻和其他大文件

原始材料和不適合公開的草稿保存在私有資料庫。

## 許可

- 站點代碼使用 [MIT](LICENSE)
- 文章內容使用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans)
- 字體使用 [霞鶩文楷](https://github.com/lxgw/LxgwWenKai)，遵循 SIL OFL
