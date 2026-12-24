---
title: Markdown 插件改了，為什麼舊文章沒更新
description: 一次參考區樣式調整中，英文頁仍輸出舊 HTML。沿著頁面源碼、Astro 內容存儲和 glob loader 排查，最後用熱緩存與清緩存構建做對照。
date: 2026-11-06T23:25:49+08:00
updated: 2026-11-06
topic: engineering
tags: []
status: versioned
draft: false
---

給博客統一參考資料的樣式時，我順便讓 Markdown 插件支持了英文的 `References` 標題。中文文章改完了，CSS 也發佈了，英文參考區卻還是原來的樣子。

本地構建通過，Cloudflare Workers Builds 也顯示成功。問題出在一個容易漏看的地方：英文文章正文沒改，構建複用了之前保存的 HTML，新的插件邏輯沒有作用到它上面。

下面記錄的是這個博客在 Astro 7.2.8、`glob()` 內容加載器、默認單文件內容存儲下的行為，核驗日期為 2026-11-06。它是一次具體排查，不能據此斷言所有 Astro 版本或加載方式都有同樣的問題。

## 先分清缺的是 CSS，還是 HTML

參考區插件做兩件事：找到二級標題「參考」「參考資料」或 `References`，把這一節包進 `section.references`；把其中的無序列表改為編號列表。CSS 再用 `.references` 選擇器設置字號和間距。

英文頁看起來沒變時，我先檢查了發佈後的 CSS，再檢查頁面源碼。CSS 裡已經有新字號和行距，英文頁卻沒有 `section.references`。

到這一步，繼續調字號就沒有用了：樣式所依賴的結構根本沒有生成。接下來要查的是 Markdown 處理結果從哪裡來。

可以直接下載頁面查看，避免只憑瀏覽器裡的視覺印象判斷：

```bash
curl -fsSL https://jimmy42x.com/en/blog/ai-tools/multi-agent-development/ \
  -o /tmp/article.html
rg 'section class="references"' /tmp/article.html
```

這個命令檢查的是該頁面當前是否帶有包裝結構，不會驗證所有樣式，也不能單獨證明部署或緩存的根因。

## 內容存儲裡可以保存渲染後的 HTML

這個博客通過 `glob()` 讀取倉庫根目錄的 Markdown，再用 `render()` 輸出文章。Astro 的內容層不只保存 frontmatter，也可能保存渲染結果。

在安裝的 7.2.8 版本裡，`astro/dist/content/loaders/glob.js` 會用文件內容生成 digest。已有條目的 digest 與當前內容相同、且已有文件路徑時，會直接複用條目，不再走後面的渲染分支。

這個條件解釋了為什麼「正文沒改」很關鍵。不過，只看到這一處還不足以斷言插件更新一定被忽略，因為內容層還可能根據版本或配置變化清空存儲。繼續對照 `astro/dist/content/content-layer.js`，可以看到版本、內容配置及可序列化的 Astro 配置參與了清理判斷。外部插件文件內部的實現變化，在這次復現中沒有觸發需要的失效。

所以構建成功與文章重新經過插件處理，是兩件需要分別驗證的事。構建可以成功地把緩存裡的舊結果再輸出一遍。

## 用同一篇 Markdown 做三次構建

為了排除線上緩存和其他頁面邏輯，我又做了一個獨立的最小項目：一個 `glob()` 集合、一篇只有 `## References` 和列表的 Markdown、一張調用 `render()` 的頁面，以及同一份參考區插件。為隔離實驗，內容緩存目錄另設為項目內的 `.build-cache/`。

三次操作都沒有改 Markdown：

| 構建 | 改了什麼 | 生成的 HTML |
| --- | --- | --- |
| 第一次 | 插件只識別中文參考標題 | 沒有參考區包裝 |
| 第二次 | 插件增加 `References`，保留第一次緩存 | 仍沒有參考區包裝 |
| 第三次 | 保持新插件，刪除內容存儲文件 | 出現 `section.references` |

第二次到第三次只改變了內容存儲是否存在。這組對照，加上本地版本的加載器實現，才把問題收到了內容緩存上。

它不代表所有「頁面沒變化」都該清緩存。頁面拿錯部署、CSS 沒更新、CDN 返回舊響應，都可能出現類似現象。先看缺的具體是哪一層，再做能區分原因的對照。

## 把失效處理放進正式構建入口

在本站默認配置下，開發時的內容存儲位於 `.astro/data-store.json`，生產構建使用默認 `cacheDir` 下的 `node_modules/.astro/data-store.json`。這是當前版本與配置的路徑；自定義緩存目錄或切換存儲方式後，需要重新核對。

博客規模較小，我選擇每次正式構建都重新生成內容存儲，減少發佈時漏掉插件變化的機會：

```json
{
  "scripts": {
    "build": "rm -f .astro/data-store.json node_modules/.astro/data-store.json && astro build",
    "cf:deploy": "npm run build && env -u all_proxy wrangler deploy"
  }
}
```

清理範圍只有兩個已知的生成文件，沒有刪除 Markdown、依賴包或整份緩存目錄。`cf:deploy` 也複用 `npm run build`，避免應急手動部署繞過這一處理；正常發佈仍由合併到 `main` 觸發 Cloudflare 構建。

這會犧牲內容增量構建的一部分收益。對本站當前幾十篇文章的規模，這個取捨可以接受；大型站點應進一步評估構建耗時、緩存失效規則和插件相關的自動檢查，不宜直接照搬每次清理。

## 發佈後查結果，不能只看綠色狀態

修復發佈後，我重新請求了英文文章，確認 `section.references` 已生成。中文文章、參考區 CSS 和 Cloudflare 的成功狀態也分別核對了一遍。

這次留下的檢查方式很簡單：涉及 Markdown 渲染的改動，挑一篇正文同時變了的文章，再挑一篇正文完全沒變的文章檢查。前者驗證新內容能處理，後者驗證已有內容能否得到新結構。只查看剛編輯過的文章，容易把緩存失效問題漏過去。

本文沒有修改 Astro 的緩存算法，也沒有證明這是上游所有版本都存在的缺陷。修復只是讓這個站點的正式構建入口得到當前插件處理後的內容。

## 參考資料

- [本站參考區修改 PR #12](https://github.com/Jimmy-Smo/blog/pull/12)
- [本站構建緩存修復 PR #13](https://github.com/Jimmy-Smo/blog/pull/13)
- [Astro 內容加載器參考](https://docs.astro.build/en/reference/content-loader-reference/)
- [本站當前構建命令](https://github.com/Jimmy-Smo/blog/blob/main/package.json)

實現判斷對照了本地安裝的 Astro 7.2.8 中 `dist/content/loaders/glob.js`、`dist/content/content-layer.js` 與 `dist/content/paths.js`；獨立項目於 2026-11-06 完成熱緩存和清理後的構建對照。
