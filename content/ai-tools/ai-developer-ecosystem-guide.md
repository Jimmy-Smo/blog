---
title: AI 開發者生態的五層
description: 從模型、工具、編排往下看到網絡和賬號：上面三層決定能做什麼，下面兩層決定能不能穩定用。
date: 2026-07-20
updated: 2026-09-05
topic: ai
tags:
  - agent
status: archived
draft: false
---

> 這篇是 2026 年年中的快照，已歸檔。之後的變化見兩篇新文：普通人開始用個人 Agent、Agent 之間怎麼聯繫，見 [Agent 多起來以後，它們得互相說話](/blog/ai-tools/agents-need-to-talk/)；開發者怎麼同時管好幾個編程 Agent，見 [從一個 Agent 到一組 Agent](/blog/ai-tools/multi-agent-development/)。網絡和賬號兩層的內容仍然適用。
>
> 工具名單、接口和訂閱檔位變化很快。文中產品描述與調查數字最近核驗於 2026-09-05，使用前對照官方文檔。

網頁能打開 ChatGPT，終端裡的 CLI 卻連不上；換個出口能註冊，過兩天又開始人機驗證。這類情況很容易被當成模型或工具壞了。更常見的原因在下面：出口 IP 質量、DNS 是否洩露、賬號是不是乾淨。

把生態壓成這五層之後，模型換了、CLI 換了，只是上面某一格變了；風控、封號、連不上，多半還是下面兩格的事。

## 先說結論

Chat、CLI、Agent 的核心差別是**執行權在誰手裡**。CLI 已經進入日常開發，Agent 仍處早期採用階段。

採用面已經很大，信任沒有跟上。工具好不好用，取決於上下文、權限、驗證，以及人自己的判斷。

## 從 Chat 到 Agent：執行權在誰手裡

| 形態 | 交互方式 | 典型代表 | 當前位置 |
| --- | --- | --- | --- |
| Web Chat | 人提問，AI 輸出文本或其他內容，人負責後續執行 | ChatGPT 網頁版、Claude.ai | 成熟的通用入口 |
| CLI 工具 | AI 按需讀取項目文件、修改代碼並運行命令 | Claude Code、Codex、Grok Build、Pi | 逐漸進入日常開發流程 |
| Agent | 給定目標後，AI 規劃步驟、調用工具並根據結果迭代 | Hermes Agent、DeepSeek Harness、各類 Agent 框架 | 仍在早期採用階段 |

CLI 和 Agent 能進開發流程，主要是三件事疊在一起。網頁 Chat 經常要手動粘貼文件和錯誤信息，CLI 可以在授權範圍內按需讀倉庫；它們還能直接跑命令、測試和檢查工具，少一層複製粘貼，結果仍要人審；CLI 能進腳本、進 CI、被其他程序調用，網頁 Chat 是交互終點，不好組合。

三種形態都值得了解。優先練的是：給足上下文、收緊權限，並用測試或其他可觀察結果驗證輸出。具體怎麼把 Claude Code 這類 CLI 接進工作流，我另寫過 [AI 編程工作流：一份指令文件，幾個終端 Agent](/blog/ai-tools/ai-coding-workflow/)。

## 五層：上面是生產力，下面是可用性

| 層級 | 職責 | 代表 |
| --- | --- | --- |
| 模型層 | 提供智能能力（API / 訂閱） | OpenAI / Anthropic (Claude) / xAI (Grok) / DeepSeek / Kimi / GLM |
| 工具層 | 把模型接入本地開發環境 | Claude Code / Codex / Grok Build / Pi / DeepSeek Harness / OpenCode |
| 編排層 | 統一管理多工具、多模型配置 | CC Switch / Magpie 等同類工具 |
| 網絡基礎設施層 | 保證對境外服務的穩定、高質量訪問 | 代理客戶端 / 節點 / IP 質量 / DNS |
| 賬號入口層 | 服務的身份基礎 | Google 賬號 / GitHub 賬號 / 各 AI 平臺賬號 |

自上而下是生產力路徑：選模型 → 選工具 → 管理配置。顯性、討論也多。自下而上是可用性路徑：賬號能註冊、網絡能穩定訪問，是上面三層的前提。多數使用問題（風控、封號、限流、連接不穩）出在下面兩層，而不是模型或 CLI 本身。

## 模型層：同一套 CLI 可以換後端

這些平臺通常同時有面向普通用戶的產品或會員，以及面向開發者的 API。學工具鏈時，主要會碰到 API Key、用量頁面、模型列表和速率限制。ChatGPT 訂閱（對話）與 API 平臺（開發、按 token 計費）是兩套獨立的賬號計費體系，別的家也常有類似拆分。

| 平臺 | 定位 | 入口 |
| --- | --- | --- |
| OpenAI | 生態最大 | [platform.openai.com](https://platform.openai.com)、[Codex 入門](https://chatgpt.com/codex/get-started/) |
| Anthropic / Claude | 長上下文和代碼能力突出；Claude Code 是官方終端 Agent，訂閱（Pro/Max）與 API 都可作後端 | [docs.anthropic.com](https://docs.anthropic.com) |
| xAI / Grok | Grok 模型，以及終端 / TUI 編程工具 Grok Build，可讀寫倉庫、跑命令，併兼容常見的 `AGENTS.md` / `CLAUDE.md`、skills、hooks | [x.ai](https://x.ai/)、[Grok Build 文檔](https://x.ai/docs/build/overview) |
| DeepSeek | 國內可直連，API 價格顯著低於海外平臺，適合高頻調用、批處理。另有官方 harness（dsh），見工具層 | [platform.deepseek.com](https://platform.deepseek.com/usage) |
| Kimi（月之暗面） | Kimi K2 系列開放權重，主打長上下文與 Agent / 代碼；API 提供 Anthropic 兼容接口，常被當作 Claude Code 等 CLI 的低成本替換後端 | [platform.kimi.com](https://platform.kimi.com)（國內）、[platform.kimi.ai](https://platform.kimi.ai)（國際） |
| GLM（智譜 AI） | GLM-4.x 系列同樣開放權重；GLM Coding Plan 以包月方式提供 Claude Code 兼容接入，是國內「低成本跑 CLI」的常見路線 | [open.bigmodel.cn](https://open.bigmodel.cn)（國內）、[z.ai](https://z.ai)（國際） |

DeepSeek、Kimi、GLM 的共同意義，是讓工具層與模型層解耦變得實用：同一個 Claude Code 或 OpenCode，可以按任務成本在多家後端之間切換。這是後文 CC Switch 這類編排工具存在的前提。DeepSeek 後來把 harness 也開源了，解耦還可以發生在駕馭層：不必只把 Claude Code 接到便宜後端，可以直接換運行時。Kimi / GLM 的 Anthropic 兼容接入我還沒實測，配置方式和穩定性以各家文檔為準。

Google 在這篇裡不當作模型供應商展開，只作為賬號、瀏覽器與搜索基礎設施，放到賬號層。

## 工具層正在分叉：廠商產品和開源 harness

工具層有兩條路。廠商產品把模型和駕馭層綁在一起賣。開源 harness 把模型當插件，核心做多厚、哪些能力留給你裝，各家不一樣。

廠商產品選哪個，主要看你訂閱了哪家模型。開源 harness 選哪個，看你要的是最小核心（Pi）、插件內核（dsh），還是一個現成能跑的多後端客戶端（OpenCode / Hermes）。

| 工具 | 類型 | 定位 |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/overview)（Anthropic 官方） | 廠商產品 | 以終端 CLI 為主要入口，也支持 IDE、桌面端和網頁端。可讀寫代碼庫、執行命令，並通過 Git、MCP、Skills、Hooks 接入開發流程 |
| [Codex](https://chatgpt.com/codex/get-started/)（OpenAI） | 廠商產品 | 代碼生成與執行環境，本地 CLI 與雲端任務兩種形態 |
| [Grok Build](https://x.ai/docs/build/overview)（xAI 官方） | 廠商產品 | 終端 / TUI 側 Agent 編程工具，可讀寫倉庫、跑命令，與 `AGENTS.md` / skills / hooks 等配置配合使用 |
| [Pi](https://pi.dev)（Earendil Works，開源） | 開源 harness | 最小核心的終端 harness。默認四個工具（read / write / edit / bash），用 TypeScript 擴展、skills、packages 自己加能力；接 15+ 家供應商，會話中途可切換。官方不內置權限彈窗，默認以啟動它的用戶權限運行 |
| [DeepSeek Harness](https://www.deepseek.com/harness/en/)（`dsh`，DeepSeek 官方，開源） | 開源 harness | 口號是 everything is a plugin：模型、工具、skills、會話、沙箱、調度和 UI 都是插件。默認入口是本地 Web UI（`npx @deepseek-ai/dsh web`）。目前是開發者預覽，官方寫明會有破壞兼容性的變更 |
| [OpenCode](https://opencode.ai) | 開源 harness | 開源社區的終端 AI 編程工具，可接多家模型後端，適合想降低單一供應商綁定的場景 |
| [Hermes Agent](https://github.com/nousresearch/hermes-agent)（Nous Research，開源） | 開源 harness | 倉庫已經很大，更適合先當成品用，不適合當源碼入門材料 |

Pi 和 dsh 把 harness 本身做成了產品，和倉庫裡的 `AGENTS.md`、skills、hooks 不是同一層：前者是你裝哪個運行時，後者是你給運行時什麼規矩。倉庫裡那套配置這篇不展開。

MCP（Model Context Protocol）是 Anthropic 發起的開放協議，用統一接口把外部工具和數據源（數據庫、瀏覽器、內部 API 等）接到 AI 工具上。Claude Code、Codex、Grok Build 等廠商 CLI 均支持或兼容同類擴展方式。它之於 AI 工具，類似 LSP 之於編輯器：工具方接入一次，兼容客戶端都能調用。Pi 默認不內置 MCP，官方建議用 skills 或自己寫擴展，這是最小核心的一部分。評估 CLI 生態，既要看 MCP 與插件，也要看它把哪些能力留在核心、哪些留給你裝。

網頁本身還不是模型能直接吃的輸入。[Firecrawl](https://www.firecrawl.dev/) 把任意網頁抓成乾淨的 Markdown 或 JSON，典型場景是給 RAG（檢索增強生成）準備語料、讓 Agent 讀一個網站而不被 HTML 噪音淹沒、批量採集文檔站做知識庫。在工具鏈裡：Agent 是手，Firecrawl 是眼，負責把網頁變成模型可讀輸入。

## 編排層：配置散了才需要統一管理

同時用兩三個 CLI、接兩三家模型時，配置散在各自文件裡，切供應商要逐個改。這時可以用 CC Switch、Magpie 或其他同類工具提供統一入口，降低切換成本。按自己用的 CLI 和模型選合適的就行。

以 [CC Switch](https://ccswitch.io/)（[中文](https://ccswitch.io/zh/)）為例，它是跨平臺桌面工具，統一管理多個 AI 編程工具的配置（API Key、模型選擇、供應商切換）。截至 2026-09-05，官網列出的是 Claude Code、Claude Desktop、Codex、Gemini CLI、OpenCode、OpenClaw 和 Hermes Agent（以官網當前列表為準；Grok Build、Pi、DeepSeek Harness 等可用其自身配置或兼容層管理）。

工具層已經多到需要「管理工具的工具」，類似當年 nvm 之於 Node 版本。只用一家、只裝一個 CLI，不必上這一層。

## 網絡層：能打開網頁不等於能穩定用

原則就一句：**節點質量大於是否能連通**。

境外 AI 服務普遍對來源 IP 做畫像評分。住宅 IP（家庭寬帶）信譽最高；機房 IP（數據中心）是代理、爬蟲的典型特徵，信譽天然偏低。一個 IP 背後掛的用戶越多，行為越雜，越容易被標成濫用來源。IP 若曾被用於批量註冊、爬蟲、垃圾郵件，會進入各類黑名單。低質量 IP 之後是風控，再往後是註冊被拒、頻繁人機驗證、賬號封禁或服務降級。能打開網頁，不等於能穩定使用。

同一節點的 IPv4 和 IPv6 路由可能完全不同，實測延遲可能差數倍，部分服務對 IPv6 支持不完整。臺灣、日本、美國等不同出口，延遲、丟包與目標服務的風控策略都不同，物理距離近不等於路由優。DNS 解析結果決定連到哪個機房；解析請求如果走了本地運營商，還會造成環境不一致，本身就是風控信號。

換節點後，習慣是先跑一遍檢測（IP 類型、風險分、DNS 出口、WebRTC 是否洩露），再登錄重要賬號。

| 工具 | 用途 |
| --- | --- |
| [ipdata.co](https://ipdata.co/) | IP 歸屬、類型、威脅情報評分 |
| [ip.net.coffee/ip](https://ip.net.coffee/ip/) | 綜合 IP 屬性檢測 |
| [ip.net.coffee/gpt](https://ip.net.coffee/gpt/) | 針對 ChatGPT 的 IP 環境檢測（住宅 / 機房 / 風險 / DNS） |
| [Claude Code 穩定性說明](https://ip.net.coffee/claude/claudecode.html) | 使用環境與配置優化說明 |

客戶端只是殼，體驗取決於訂閱節點質量。具體機場和節點渠道不列名單，自己檢索即可，名單也不構成推薦。

## 賬號層：Google 和 GitHub 是根

[Google 賬號](https://accounts.google.com/) 是國際服務的基礎入口：ChatGPT、Claude、Grok 乃至大多數開發者服務都支持 Google OAuth 登錄。一個信譽良好的 Google 賬號是整個體系的根。Chrome 是日常瀏覽、擴展和登錄態的基礎環境，Google Search 則是定位官方文檔、源碼與一手資料的入口之一，再交給 CLI 或 Agent 深挖。

ChatGPT（OpenAI）、Claude（Anthropic）、Grok（xAI）各自獨立註冊，均對註冊和使用時的網絡環境敏感。GitHub 在代碼託管之外，也是大量開發者工具的 OAuth 身份源。

賬號多了以後，密碼複用是最大的單點風險。[1Password](https://1password.com/) 這類密碼管理器的用處，是為每個服務生成唯一強密碼。Google、GitHub 等根賬號務必開啟兩步驗證（2FA），優先用 TOTP 或硬件密鑰而非短信。備用郵箱和恢復碼離線保存：根賬號一旦丟失，掛在上面的 OAuth 登錄會連鎖失效。買現成賬號、外區 ID 這類渠道不寫，自己註冊、自己管密碼。

## 採用面已經很大，信任還沒有跟上

截至 2026-07，最近一輪大型開發者調查大致指向三件事。

[Stack Overflow 2025 開發者調查](https://survey.stackoverflow.co/2025/ai) 裡，84% 的受訪者正在使用或計劃使用 AI 工具；[DORA 2025 報告](https://dora.dev/research/2025/dora-report/) 裡，約 90% 的受訪者表示已在工作中使用 AI。採用面已經鋪開。

效率提升和信任不足同時存在。Stack Overflow 調查中，52% 的開發者認為 AI 工具或 Agent 提高了效率，但不信任輸出準確性的人比信任的人更多（46% 對 33%）。最大的單項抱怨是「AI 給出的方案几乎對，但沒完全對」（66%），緊隨其後的是調試 AI 生成的代碼更耗時（45%）。

Agent 還沒有成為主流工作方式。Stack Overflow 調查中，52% 的開發者沒有使用 Agent，或仍只用較簡單的 AI 工具，38% 明確不打算採用。DORA 把 AI 歸納為組織能力的放大器：工程流程健全時更容易取得收益，原有的流程問題也會被一起放大。

調查數據和分層模型落到同一件事上：工具已經普及，但輸出仍要人審；下面兩層配不好，上面三層再強也用不穩。我自己的順序是先把網絡和賬號配穩，再把一個 CLI 當日常環境用起來，而不是同時追好幾套。體系化資料（比如 [JavaGuide](https://javaguide.cn/)）仍然重要，信息獲取的主入口仍是 Google 和 GitHub。AI 能替你寫代碼，審核輸出需要判斷力。

## 本文沒有覆蓋的

指令文件、skills、hooks、權限和驗收怎麼寫成一套 harness，這篇只點到為止，不寫操作步驟。

Hermes Agent、Pi、DeepSeek Harness 都還沒實際跑過。DeepSeek Harness 目前是開發者預覽，插件契約會變，不能當穩定日用工具寫。Kimi / GLM 的 Anthropic 兼容接入（配置方式、穩定性、與 CC Switch 的配合）也還沒實測。ping0.cc 在 2026-07-20 那次核驗裡打不開，檢測工具表裡暫時沒放。

瀏覽器擴展和用戶腳本是個人環境，不展開。具體機場、節點渠道和買號平臺不列名單，自己檢索即可。

## 參考資料

- [Claude Code Overview](https://code.claude.com/docs/en/overview)（核驗日期 2026-07-20）
- [Anthropic 文檔中心](https://docs.anthropic.com)
- [OpenAI 開發者平臺](https://platform.openai.com)
- [xAI](https://x.ai/)
- [Grok Build](https://x.ai/docs/build/overview)
- [Pi](https://pi.dev)（文檔：[pi.dev/docs/latest](https://pi.dev/docs/latest)；倉庫：[earendil-works/pi](https://github.com/earendil-works/pi)）
- [DeepSeek Harness](https://www.deepseek.com/harness/en/)（倉庫：[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)；核驗日期 2026-09-05）
- [OpenCode](https://opencode.ai)
- [Firecrawl](https://www.firecrawl.dev/)
- [CC Switch](https://ccswitch.io/)
- [Stack Overflow 2025 Developer Survey · AI](https://survey.stackoverflow.co/2025/ai)（數字核驗日期 2026-09-05）
- [DORA 2025: State of AI-assisted Software Development](https://dora.dev/research/2025/dora-report/)
- [AI 編程工作流：一份指令文件，幾個終端 Agent](https://jimmy42x.com/blog/ai-tools/ai-coding-workflow/)
