---
title: 從一個 Agent 到一組 Agent：開發者怎麼管並行的編程 Agent
description: 開發者的問題從用好一個 Agent 變成同時跑好幾個：worktree 隔離、誰來調度、Orca 這類編排工具什麼時候值得上，以及審查為什麼成了新瓶頸。
date: 2026-11-06T19:38:14+08:00
topic: ai
tags:
  - agent
status: versioned
draft: false
---

> 產品名單、功能和命令核驗於 2026-11-06。這一塊每個月都在變，文中提到的工具使用前請對照官方文檔。

今年 7 月寫《AI 開發者生態的五層》時，我關心的問題是怎麼把一個 CLI 用穩：模型選哪家，網絡和賬號怎麼配。四個月後再看，那篇裡的問題沒有消失，但已經不是重點了。

現在的問題是怎麼同時管好幾個：一邊做需求一邊修 bug，或者兩個需求並行推進，每個都交給一個 Agent。這篇只講開發者手上的這一層。Agent 再多下去會分成哪幾種形態、它們之間怎麼聯繫，我另寫在 [Agent 多起來以後，它們得互相說話](/blog/ai-tools/agents-need-to-talk/) 裡。

## 一個 checkout 裝不下兩個 Agent

最樸素的場景是這樣：一個需求做到一半，線上報了個 bug。以前要麼 stash 掉手頭的改動去修，要麼等需求做完再說。現在可以讓一個 Agent 繼續做需求，再開一個去修 bug。問題在於，兩個 Agent 不能在同一個工作目錄裡改文件，否則改動會互相踩。

所以多 Agent 並行的地基是 git worktree：同一個倉庫檢出多個工作目錄，各自在自己的分支上，共享同一份提交歷史。每個 Agent 一個 worktree，改動天然隔離，做完各自提 PR 或合併。

## 誰來調度：三種程度

在 worktree 之上，按「人管多少」可以分成三種做法。

**人當調度員。** 每個任務開一個 worktree，起一個會話，自己在幾個會話之間切換。Claude Code 用 `claude --worktree <名字>` 直接在 `.claude/worktrees/<名字>/` 下建好 worktree 和分支，換個終端再起一個就是第二個任務。Codex 現在已經並進了 ChatGPT，線程同樣可以選在本地、獨立的 worktree 或雲端運行。

**交給後臺，回頭再看。** 任務派出去以後不盯著，需要你的時候它再找你。Claude Code 的 `claude agents` 打開一個總覽界面（目前是 research preview），列出所有後臺會話在幹什麼、哪個在等你；派出去的會話動手改文件前會自己挪進 worktree。Codex 的雲端線程跑在 OpenAI 的服務器上，電腦關了也能繼續。

**讓 Agent 調度 Agent。** 主會話自己拆任務、派給子代理、收結果。Claude Code 的子代理可以各自跑在獨立的 worktree 裡；`/batch` 把一個大改動拆給 5 到 30 個子代理並行做；agent teams 讓一個主會話帶著幾個會話分工協作，有共享的任務列表，目前還是實驗功能，默認關閉。

我現在用的是前兩種，都是 CLI 自帶的能力，還沒上獨立的編排工具。

## worktree 用起來的幾個坑

worktree 是全新的檢出，`node_modules`、`.env` 這些被 gitignore 的東西都不在裡面。依賴要重新裝一遍；`.env` 這類文件可以寫進 Claude Code 的 `.worktreeinclude`（語法和 `.gitignore` 一樣），新建 worktree 時會自動複製過去。

起點分支要想清楚。Claude Code 默認從遠端默認分支（通常是 `main`）切出新 worktree，修線上 bug 正合適；要在手頭未推送的工作上繼續，得把 `worktree.baseRef` 設成 `"head"`。

清理別指望全自動。交互式會話退出時，有改動的 worktree 會問你留不留；`-p` 跑出來的 worktree 不會自動清理，要自己 `git worktree remove`，被鎖住的先 `git worktree unlock`。

agent teams 不給成員分配 worktree，幾個成員會在同一個目錄裡改文件。用它的時候要按文件劃清每個成員負責的範圍。

最後是成本：幾個 Agent 同時跑，token 用量就是幾倍。

## Orca 這一類：跨廠商的編排界面

CLI 自帶的並行只管自家的 Agent。如果你同時用 Claude Code、Codex 和別的工具，就會出現一類新工具：專門管多個編程 Agent 的桌面應用。

[Orca](https://www.onorca.dev/) 是其中一個，開源（MIT），有 macOS、Windows 和 Linux 版。它給每個 Agent 開一個獨立的 worktree，支持 Claude Code、Codex、OpenCode、Grok、Gemini、Cursor、Copilot 等二十多種 CLI Agent，也能接任意命令行 Agent。界面上把 Agent、終端、瀏覽器和 diff 分屏放在一起，可以在 diff 上直接寫評論發回給 Agent，還有協調者 Agent 帶著工作 Agent 幹活。手機端會在某個 Agent 等你輸入時推送通知，可以直接在手機上回復。

同類的還有只支持 macOS 的 [Conductor](https://www.conductor.build/)，以及原公司在 2026 年 4 月關停、現由社區維護的 Vibe Kanban。終端裡的輕量做法有 Claude Squad。

什麼時候值得上這一層？我的判斷是三種情況：混用好幾家的 Agent，想要一個統一的 diff 審查界面，或者需要離開電腦時也能回應 Agent。只用一家的話，CLI 自帶的功能已經夠用。這一層我還沒實際用過，以上只是根據各家文檔整理的。

## 並行之後，人的工作變成了審查

幾個 Agent 同時幹活，寫代碼不再是瓶頸，瓶頸換成了審查：三個 Agent 並行，就是三份 diff 等你看。並行度能開多大，取決於你審得過來多少，而不是機器跑得動多少。

讓審查跟得上，靠的還是老辦法。任務要彼此獨立，最好不碰同一批文件。每個任務要有能自動驗證的結果，測試能跑過，比讀一遍 diff 可靠。任務要切得小，一個 Agent 一次只做一件事。

還有一件事變得更重要：倉庫裡的指令文件。每個 worktree、每個 Agent 讀到的都是同一份 `AGENTS.md`，規矩寫清楚了，幾個 Agent 的產出風格才對得上，審查起來也省力。指令文件怎麼寫一份給多個工具用、無頭模式和權限怎麼配，我在 [AI 編程工作流：一份指令文件，幾個終端 Agent](/blog/ai-tools/ai-coding-workflow/) 裡寫過，並行之後這些設置不變，只是同一套規矩同時管著好幾個 Agent。

## 沒有覆蓋的

Orca、Conductor 這類編排工具我還沒實際用過。Claude Code 的 agent teams 是實驗功能，`claude agents` 是 research preview，行為和命令都可能變。

網絡和賬號那兩層（出口 IP、DNS、賬號安全）的問題仍然存在，見《AI 開發者生態的五層》，那篇保留為 2026 年年中的快照。

## 參考資料

- [Claude Code：並行運行 Agent 的幾種方式](https://code.claude.com/docs/en/agents)
- [Claude Code：用 worktree 運行並行會話](https://code.claude.com/docs/en/worktrees)
- [Introducing the Codex app（OpenAI）](https://openai.com/index/introducing-the-codex-app/)
- [Orca](https://www.onorca.dev/)
- [The Code Agent Orchestra（Addy Osmani）](https://addyosmani.com/blog/code-agent-orchestra/)
