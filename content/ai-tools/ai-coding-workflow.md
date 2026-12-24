---
title: AI 編程工作流：一份指令文件，幾個終端 Agent
description: 從 IDE 插件各佔一格，到幾個終端 Agent 共用一份 AGENTS.md：指令文件怎麼寫一次到處用，無頭模式怎麼進腳本和 CI，權限邊界劃在哪。
date: 2026-07-15
updated: 2026-11-06
topic: ai
tags:
  - claude-code
status: versioned
draft: false
---

> 2026-11-06 重寫。命令、參數和文件約定核驗於 2026-11-06 的官方文檔：Claude Code 2.1.x、Codex CLI、Cursor、GitHub Copilot。這類工具幾個月就變一輪，照抄前先對一遍文檔。

這篇的上一版寫於 2025 年下半年，思路是給每個工具找一個不重疊的生態位：Cursor 管本地上下文和多輪改寫，Claude Code 管長上下文和終端，Copilot 管行內補全，ChatGPT 管討論和一次性腳本。一年後回頭看，「各佔一格」這個思路還成立，格子卻變了。

主力從 IDE 插件挪到了終端。我現在機器上裝著 Claude Code、Codex、Grok Build 和 Pi，沒再裝 Cursor。工具多了以後，真正要維護的不再是每個工具各自的設置，而是一份它們都認的指令文件。

## 選型還是看那五個維度

評估一個新工具，我仍然看五件事：怎麼接進現有環境（IDE 還是終端），能不能分派子任務和做代碼審查，日誌和數據留在哪，速度和推理質量，成本。

這一年多出來一個維度：它認不認倉庫裡已有的指令文件。認的話，換工具幾乎沒有遷移成本；不認，就得為它單獨再寫一套規矩，而且遲早和別的那幾套對不上。

## 指令只寫一份：AGENTS.md

`AGENTS.md` 現在是幾家共同的約定。Codex 構建項目指令時直接讀它。Cursor 支持項目根目錄和子目錄裡的 `AGENTS.md`。GitHub Copilot 也認，目錄樹裡離當前文件最近的那份優先。Claude Code 的主文件是 `CLAUDE.md`，但可以用 `@路徑` 把別的文件導入進來，文檔裡也寫明瞭可以直接用現成的 `AGENTS.md`。

所以這個博客倉庫的 `CLAUDE.md` 基本是空的，正文只有一行導入：

```markdown
Project instructions are shared with other agents and live in AGENTS.md:

@AGENTS.md
```

規則全寫在 `AGENTS.md` 裡：常用命令、目錄結構、哪些不變量不能動、提交信息格式。Claude Code 通過導入讀到，Codex 和其他工具直接讀到，改一處全部生效。

全局層也是同一個辦法。`~/.claude/CLAUDE.md` 只有一行 `@~/.codex/AGENTS.md`，個人偏好（比如搜索用 `rg`、JSON 用 `jq`）只維護在 Codex 那份文件裡。Skills 放在 `~/.agents/skills/`，再用軟鏈接掛到 `~/.claude/skills/` 下面，兩邊看到的是同一批文件。

指令文件裡寫什麼，標準很簡單：寫讀代碼讀不出來的東西。項目命令、踩過的坑、「這個配置不要隨手改」。目錄樹、依賴列表這類模型自己能查到的，不用抄進去。Claude Code 的文檔建議單個 `CLAUDE.md` 控制在 200 行以內，太長會佔上下文，遵循度反而下降。導入只是方便拆文件，被導入的內容一樣會全部加載。

工具專屬的格式還在，適合放只對它有意義的配置：Cursor 的 `.cursor/rules/*.mdc` 可以按文件類型限定規則的生效範圍，Copilot 有 `.github/copilot-instructions.md`。通用規則放 `AGENTS.md`，專屬規則放各自的位置，不要兩邊各抄一份。

## 子代理和無頭模式

子代理的用法沒變：把一個目標明確、結果能驗收的子任務（審一段 diff、在一堆文件裡定位某個調用）派給獨立的上下文去做，主對話只拿回結論。它省的是主對話的上下文，不是時間。

無頭模式是 AI 工具真正進入工程流程的入口。Claude Code 用 `-p` 跑非交互模式，退出碼錶示成敗，可以直接放進腳本：

```bash
# 把 diff 喂進去做一次拼寫檢查, 不需要給它 Bash 權限
git diff main | claude -p "找出這段 diff 裡的拼寫錯誤，每條輸出 文件名:行號 和問題"

# 要給程序消費時用 JSON, 結果在 .result 字段
claude -p "總結這個項目的模塊劃分" --output-format json | jq -r '.result'
```

`--output-format` 有 `text`、`json`、`stream-json` 三種。需要固定結構的輸出，可以加 `--json-schema`，結果會放在 `structured_output` 字段裡。

放進 CI 時我會加兩樣東西。一是 `--bare`：它跳過本機和倉庫裡的 hooks、skills、MCP 配置和 `CLAUDE.md` 的自動加載，每臺機器跑出來的行為一致。文檔說它以後會成為 `-p` 的默認行為。代價是它不讀訂閱登錄，要配 `ANTHROPIC_API_KEY`。二是顯式的權限：用 `--allowedTools` 只放行需要的工具，Bash 命令按前綴放行。

```bash
claude -p "看一下暫存區的改動，寫一條合適的提交信息並提交" \
  --allowedTools "Bash(git diff *),Bash(git log *),Bash(git status *),Bash(git commit *)"
```

`Bash(git diff *)` 裡星號前面的空格不能省，沒有它，`git diff-index` 這類命令也會被匹配上。

## 安裝與 MCP

Claude Code 現在推薦用原生安裝器，裝完會在後臺自動更新：

```bash
curl -fsSL https://claude.ai/install.sh | bash
claude --version
claude doctor   # 只讀診斷：安裝狀態、設置文件校驗、自動更新結果
```

也可以用 `brew install --cask claude-code`。npm 包還能用（需要 Node.js 22 以上），裝下來的是同一個原生二進制。上一版寫的「用 nvm 管 Node、npm 全局安裝」現在不必了。不管用哪種方式，都不要 `sudo` 安裝，否則它沒法自己更新。

Codex 的 MCP 配置寫在 `~/.codex/config.toml`，每個服務一個 `[mcp_servers.<名字>]` 表。遠程 HTTP 服務只寫 `url`，本地 stdio 服務寫 `command` 和 `args`：

```toml
[mcp_servers.context7]
url = "https://mcp.context7.com/mcp"

[mcp_servers.local-tool]
command = "/usr/local/bin/some-mcp-server"
args = ["--stdio"]
```

stdio 服務的啟動命令要確保在 PATH 裡，拿不準就寫絕對路徑。Claude Code 這邊，項目級的 MCP 服務放在倉庫根目錄的 `.mcp.json`，可以提交，團隊共用。

## 安全邊界

風險還是那四處：供應鏈注入、工具權限過寬、提示注入、數據外洩。這一年變的是，工具開始給出具體的開關，不用只靠自覺。

有一點容易被忽略：Claude Code 在 `-p` 模式下沒有工作區信任確認，會照常執行倉庫 `.claude/settings.json` 裡的 hooks，連上 `.mcp.json` 裡的服務器，哪怕這個目錄你從來沒信任過。在 CI 裡跑別人提交的代碼，就是在跑別人寫的 hooks。`--bare` 能擋住這一層。

剩下的照舊：給 Agent 的工具列白名單；推送、刪除、往外發內容這類操作保留人工確認；CI 裡用 `--permission-mode dontAsk`，沒有明確放行的操作一律拒絕，不要等一個永遠不會來的確認。指令文件裡也別寫密鑰、賬號和內部地址，它要提交進倉庫，公開倉庫更是誰都能看。

## 適用範圍

組合方式針對 Java/Kotlin 後端加 macOS 開發環境，IDE 是 IntelliJ IDEA，AI 主要跑在終端裡。這篇只講單個 Agent 怎麼配；同時跑好幾個 Agent、用 worktree 隔離並行任務，見 [從一個 Agent 到一組 Agent](/blog/ai-tools/multi-agent-development/)。前端或數據場景，IDE 內的工具權重會更高。各家 CLI 的參數以當前版本文檔為準，本文只核驗了上面列出的那些。

## 參考資料

- [Claude Code：高級安裝與更新](https://code.claude.com/docs/en/setup)
- [Claude Code：以編程方式運行（`-p`、`--bare`、權限）](https://code.claude.com/docs/en/headless)
- [Claude Code：CLAUDE.md、導入與 AGENTS.md](https://code.claude.com/docs/en/memory)
- [Codex 配置參考](https://learn.chatgpt.com/docs/config-file/config-reference)
- [Cursor：Rules 與 AGENTS.md](https://cursor.com/docs/context/rules)
- [GitHub Copilot：倉庫自定義指令](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions)
- [Context Engineering for AI Agents（Manus）](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- [Coding Agents 安全（寶玉譯）](https://baoyu.io/translations/llms-coding-agents-security-nightmare)
