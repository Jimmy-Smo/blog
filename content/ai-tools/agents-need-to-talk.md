---
title: Agent 多起來以後，它們得互相說話
description: 從一個 Agent 管一個博客，到成百上千個 Agent 分散在雲端、電腦和邊緣：個人助手和系統內部是兩種形態，中美的個人助手走到了不同階段；不管怎麼部署，它們之間都要聯繫，難的是聯繫之後的信任。
date: 2026-11-06T19:38:14+08:00
topic: ai
tags:
  - agent
status: versioned
draft: false
---

> 產品和協議的情況核驗於 2026-11-06。這是一篇判斷多於教程的文章，裡面的趨勢是我的看法，事實部分附了來源。

這個博客現在就是由一個 Agent 幫我打理的。它讀倉庫裡的 `AGENTS.md`，按裡面的規矩改稿、改界面、跑構建，我看 diff，決定提不提交。一個人，一個 Agent，一個倉庫，關係很簡單。

但這個階段不會停太久。寫代碼時我已經會同時開兩三個會話，一個做需求，一個修 bug。再往後，幾十個、幾百個，甚至成千上萬個 Agent 同時在跑，並不是誇張的說法。它們有的在雲端，有的在我的電腦上，有的在某臺邊緣服務器上；可能由一箇中心統一調度，也可能各自為政、點對點協作。

不管怎麼部署、怎麼組織，有一件事繞不開：它們之間得能聯繫上。

## 兩種形態：替人辦事的助手，和系統裡的一群 Agent

Agent 多起來以後，我覺得會分成兩種形態。

第一種是**個人助手**。它面向一個人，替這個人辦事：訂餐廳、整理郵件、比價下單。用戶能看見它，跟它對話，它代表的是你。

第二種是**系統內部的 Agent**。一個系統為了完成自己的工作，在內部跑很多 Agent：一個大的代碼遷移拆給幾十個子代理分頭改，一條客服流程裡有負責查訂單的、負責退款的、負責審核的。用戶看不見它們，它們代表的是這個系統。

這兩種形態遇到的問題不一樣。助手的問題是怎麼拿到你的身份和授權，系統內部的問題是怎麼分工和協調。但兩者會碰到一起：你的助手要去辦一件事，接待它的很可能是對方系統裡的某個 Agent。

## 形態一：個人助手，電腦放在哪

個人助手要替你長期辦事，就得有一臺一直開著的電腦。這臺電腦放在哪，是這一代產品最大的分歧。

放在本地，Agent 能直接拿到你電腦上的東西：文件、已經登錄的瀏覽器、各種應用。方便，但它和你的個人環境纏在一起，能碰到的比你想讓它碰的多。想自己掌控的人會在家裡放一臺 Mac mini，跑開源的 OpenClaw 或 Hermes Agent，但普通人不會為一個助手專門維護一臺常開的電腦。

放在雲端，服務商給你一臺虛擬機，你關掉 App，它還在那臺機器上替你幹活。要用哪個服務，就在那臺機器上單獨登錄、單獨授權，邊界更清楚。代價是換了地方：你登錄的每個賬號，憑據都交給了服務商保管；雲端機器用的是機房 IP，網站對這類來源天然戒備。

中美兩邊在這個問題上走出了不同的路，進展也差了一個階段。

## 美國：大廠都發了雲端助手，處在付費早期

今年美國幾家大廠幾乎同時把個人 Agent 推了出來，而且路線高度一致：電腦放在雲端。

- Google 在 5 月的 I/O 上發佈 [Gemini Spark](https://techcrunch.com/2026/05/19/google-introduces-gemini-spark-a-24-7-agentic-assistant-with-gmail-integration/)，跑在 Google 的雲上，有自己的 Gmail 地址，用 Chrome 辦網頁上的事，目前只對美國的高價訂閱用戶開放測試。
- xAI 在 8 月放出 [Grok Bot](https://x.ai/bot) 測試版，Bot 在一臺帶瀏覽器、文件系統和終端的雲端電腦上幹活（文檔寫明同一賬號下的多個 Bot 共用這臺電腦）。
- Meta 在 9 月 8 日推出 [Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)，有免費檔，能在 WhatsApp 裡用，是這幾家裡離普通人最近的一個。
- OpenAI 在 9 月底的 DevDay 上發佈 [Dots](https://thenextweb.com/news/openai-dots-always-on-ai-agents-cloud-computers-devday)，同樣是每個 Agent 一臺雲端電腦，接入幾千個應用，先開放給 Pro 和企業高價檔。

Apple 是個例外。6 月發佈的 [新 Siri](https://www.apple.com/newsroom/2026/06/apple-introduces-siri-ai-a-profoundly-more-capable-and-personal-assistant/) 走的是本地路線：讀你手機裡的消息、郵件、照片，看懂屏幕，在 App 之間替你操作，需要算力時再交給 Apple 自己的私有云。

這幾家都在做同一件事：把「什麼能自己做、什麼要問人」變成產品功能。Dots 讓用戶自己寫規則，指定哪些操作允許、禁止或必須確認；沒人在旁邊時，它只能用只讀工具做調研，不能發消息、不能操作瀏覽器。

所以美國的階段是：產品已經發布，玩法基本收斂到「雲端電腦 + 授權規則」，但大多還在測試或高價訂閱檔，離普通人日常在用還有一段距離。阻力也開始出現：Muse 上線兩週，[Amazon 就把它擋在了商店外面](https://en.wikipedia.org/wiki/Muse_(AI_agent))。平臺把關的問題，美國也有。

## 中國：在一個生態裡先跑起來，跨平臺還走不通

國內的互聯網封閉得多。很多服務只在自家 App 裡提供完整功能，登錄綁手機驗證碼，敏感操作要人臉識別，各家之間很少開放接口。一個跑在雲端虛擬機上、替你登錄各個網站的 Agent，在國內幾乎走不通。所以國內的個人 Agent 走了另外幾條路。

第一條是平臺自己做，在自家生態裡辦事。阿里的千問 1 月 [接入了淘寶、支付寶、飛豬、高德](https://finance.sina.com.cn/jjxw/2026-01-15/doc-inhhiyxz3472379.shtml)，可以在對話裡點外賣、訂機票、用支付寶付款，第一次使用時授權綁定各個 App 的賬號。它調用的是自家業務的接口，不是去模擬點屏幕。10 月又開始小範圍內測「千問 Go!」，往個人 Agent 的方向再走一步。這是國內目前走得最遠的，但走得遠的前提是這些服務都是阿里自己的。

第二條是裝在手機裡，以系統權限替你操作各個 App。去年 12 月的豆包手機助手是代表。技術上能做到，結果上線幾天就碰了壁：微信提示登錄環境異常、強制下線賬號，淘寶觸發風控，[新京報實測的 23 款 App 裡有 8 款用不了](https://m.bjnews.com.cn/detail/1765335074129085.html)。今年字節一直在和榮耀、vivo 等手機廠商談合作，但截至我查到的報道，還沒有正式落地。卡住它的不是模型能力，而是平臺不放行。

第三條是把本地的 Agent 接進聊天軟件。騰訊 3 月開始內測 QClaw，Agent 跑在你自己的電腦上，你在微信裡發消息遙控它；微信同月還出了 [ClawBot 插件](https://www.ithome.com/0/931/431.htm)，在聊天界面裡直接調用 OpenClaw。電腦放在本地，入口放在微信，繞開了「雲端替你登錄」這個難題。

監管也走在了前面。5 月，網信辦、發改委、工信部聯合印發 [《智能體規範應用與創新發展實施意見》](https://sf.sz.gov.cn/ztzl/hg/yjxx/zdhy/xxcs/content/post_12860204.html)，要求把決策分成三類：只能由用戶本人決定的、需要用戶授權的、智能體可以自主決定的。這和 Dots 的授權規則說的是同一件事，美國靠產品設計，中國靠監管先劃線。

所以中國的階段是：用戶規模很大，豆包、千問這類 AI 應用的月活已經以億計，但能真正替你跨平臺辦事的個人 Agent 還沒有。進展最快的在單一生態內部，跨生態的那條路被平臺擋著。

## 兩邊差在哪

| | 美國 | 中國 |
| --- | --- | --- |
| 代表產品 | Muse、Dots、Gemini Spark、Grok Bot；Apple 新 Siri | 千問（阿里生態）、豆包手機助手、QClaw + 微信 |
| 電腦放在哪 | 主流是雲端虛擬機，Apple 走本地 | 平臺接口、手機系統、自己的電腦，很少放雲端 |
| 怎麼跨平臺 | 開放接口、OAuth、插件，加雲端瀏覽器 | 主要在自家生態內；跨平臺的嘗試被風控攔下 |
| 授權怎麼定 | 產品裡的授權規則，用戶自定義 | 監管劃定三類決策，平臺自己的授權綁定 |
| 所處階段 | 已發佈，測試和付費早期 | 生態內可用，個人 Agent 在內測 |

我原來的判斷是「國內還沒有成熟的個人 Agent」，查完資料，這個判斷大體成立，但要補一句：美國其實也還沒到成熟，只是早了一個階段，產品都發了，路線也收斂了。國內的差距不在模型，在生態：身份綁在手機和人臉上，服務鎖在各家 App 裡。所以國內的個人 Agent 更可能長在手機系統和超級 App 裡，而不是一臺雲端虛擬機上。

## 形態二：系統內部的一群 Agent

系統內部的多 Agent，開發者現在最容易看到的例子在編程工具裡。Claude Code 的 `/batch` 會把一個大改動拆給 5 到 30 個子代理，每個在獨立的 worktree 裡改，最後彙總；agent teams 讓一個主會話帶著幾個成員分工，有共享的任務列表。這些 Agent 都屬於同一個系統，歸一個調度者管。

把視野放大，企業系統也在這樣做。審批、客服、運維流程裡，一個 Agent 不夠，就拆成幾個各管一段。跨系統的時候，問題就變了：我的 Agent 要和另一家公司的 Agent 打交道，誰也不歸誰管。

## 不管怎麼部署，都要互相聯繫

Agent 之間的聯繫，我會分成三類。

**Agent 和工具。** Agent 要調數據庫、調接口、讀網頁。這一層基本統一到了 MCP 上，工具方接一次，各家 Agent 都能用。

**Agent 和 Agent。** 兩個 Agent 之間傳遞任務、交換結果。同一個系統裡，調度者派活、收結果就夠了。跨系統時需要一個公共的協議，Google 發起的 [A2A](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year) 是目前最主要的一個：每個 Agent 公開一張描述自己能做什麼的卡片，別的 Agent 據此找到它、給它派任務。

**Agent 和人。** 關鍵操作停下來等人確認，這條線不管 Agent 多少都不會消失。

值得注意的是，這些標準正在往一處收攏。Linux 基金會去年 12 月成立了 [Agentic AI Foundation](https://github.com/aaif)，首批項目是 MCP、AGENTS.md 和 goose；A2A 今年 8 月也並了進來。工具怎麼接、規矩怎麼寫、Agent 之間怎麼說話，開始有了共同的底座。

至於中心化還是去中心化，我覺得兩種會長期並存。同一個系統內部，中心調度最省事，分工清楚，出了問題知道找誰。跨組織的時候沒有天然的中心，只能靠協議點對點聯繫。就像今天的服務架構，公司內部有自己的服務治理，公司之間靠 HTTP 接口。

## 聯繫上之後，難的是信任

能聯繫上只是第一步。真正難的問題是：另一個 Agent 發來的話，我該信幾分？

Claude Code 的跨會話消息給了一個很小但很清楚的答案。我在一臺電腦上開幾個會話，它們可以互相發消息，比如一個會話做完數據庫遷移，通知另一個可以繼續了。但文檔規定，另一個會話發來的消息永遠不算用戶本人的同意：它不能替你批准權限請求，不能讓接收方改配置或 `CLAUDE.md`，裡面寫的命令也不會被執行。接收方要做的事如果需要權限，彈出來的還是給你的確認框。

這條規矩放大到成千上萬個 Agent 也成立：Agent 之間傳的是信息，不是授權。我的 Agent 可以把對方 Agent 說的話當作參考，但不能因為對方說了，就替我付款、刪數據、改設置。授權只能來自人，或者來自人事先明確劃定的範圍。

身份也是同一個問題的另一面。一個 Agent 找上門來，它代表誰？是用戶本人派來的，還是誰偽裝的？個人助手要拿到「代表我」的憑證，系統要能驗證這份憑證。美國有 OAuth 這類現成的授權方式可以借用，國內恰恰卡在這一步：身份綁在手機和人臉上，還沒有一個能交給 Agent、又能隨時撤銷的授權方式。

## 對開發者意味著什麼

Agent 從一個變成一群，開發者要多想幾件事。

自己的產品，要想清楚 Agent 來訪時怎麼辦。是給它一個正式的入口（API、MCP 服務、A2A 的能力卡片），還是像今天很多 App 那樣，檢測到自動化操作就攔下來。攔是最省事的，但當用戶越來越多地通過自己的助手來辦事，一直攔下去，也就把這部分用戶擋在了門外。

給 Agent 的入口，授權要能細分、能撤銷。哪些操作 Agent 可以直接做，哪些必須本人確認，要在設計時就定下來，而不是出了事再補。

在自己的系統裡用多個 Agent 時，先選中心調度。等到真的需要跨團隊、跨系統協作，再上協議。

我自己還停在第一個階段：一個 Agent 管博客，寫代碼時開兩三個會話。多 Agent 在編程裡怎麼落地，我在 [從一個 Agent 到一組 Agent](/blog/ai-tools/multi-agent-development/) 裡寫了現在的做法。更大規模的部分，這篇只是一個方向上的判斷，等真的用上了再回來修訂。

## 參考資料

- [Introducing Muse（Meta）](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)
- [Muse (AI agent)（Wikipedia）](https://en.wikipedia.org/wiki/Muse_(AI_agent))
- [Grok Bot（xAI）](https://x.ai/bot)
- [Google introduces Gemini Spark（TechCrunch）](https://techcrunch.com/2026/05/19/google-introduces-gemini-spark-a-24-7-agentic-assistant-with-gmail-integration/)
- [OpenAI launches dots（TNW）](https://thenextweb.com/news/openai-dots-always-on-ai-agents-cloud-computers-devday)
- [Apple introduces Siri AI（Apple）](https://www.apple.com/newsroom/2026/06/apple-introduces-siri-ai-a-profoundly-more-capable-and-personal-assistant/)
- [千問 App 全面接入淘寶、支付寶、飛豬等阿里生態業務（新浪財經）](https://finance.sina.com.cn/jjxw/2026-01-15/doc-inhhiyxz3472379.shtml)
- [騰訊發佈微信 ClawBot 插件（IT 之家）](https://www.ithome.com/0/931/431.htm)
- [不甘心的豆包盯上榮耀（21 經濟網）](https://www.21jingji.com/article/20260414/herald/ae00b40b7b15d73261cf3bb7cea6c70b.html)
- [三部門印發《智能體規範應用與創新發展實施意見》（深圳市司法局轉載）](https://sf.sz.gov.cn/ztzl/hg/yjxx/zdhy/xxcs/content/post_12860204.html)
- [23款App8款「使不動」：「五大派」圍剿豆包手機，實測來了（新京報）](https://m.bjnews.com.cn/detail/1765335074129085.html)
- [豆包手機助手被微信「限制操作」（21 經濟網）](https://www.21jingji.com/article/20251203/herald/c5bd5b6275684669e493723dc4c54e94.html)
- [Linux Foundation 成立 Agentic AI Foundation（PR Newswire）](https://www.prnewswire.com/news-releases/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation-aaif-anchored-by-new-project-contributions-including-model-context-protocol-mcp-goose-and-agentsmd-302636897.html)
- [A2A Protocol Surpasses 150 Organizations（Linux Foundation）](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year)
- [Agentic AI Foundation（GitHub）](https://github.com/aaif)
- [Claude Code：跨會話消息](https://code.claude.com/docs/en/cross-session-messaging)
- [Claude Code：並行運行 Agent 的幾種方式](https://code.claude.com/docs/en/agents)
