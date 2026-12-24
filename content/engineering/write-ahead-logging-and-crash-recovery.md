---
title: 日誌、刷盤與崩潰恢復：Redis / MySQL / 文件系統橫向對比
description: 用同一條「改內存 → 寫日誌 → fsync → 刷數據文件 → 重放」的主線，橫向對比 Redis、MySQL 與文件系統的持久化取捨。
date: 2026-09-02
updated: 2026-09-02
topic: engineering
tags:
  - mysql
status: versioned
draft: false
---

> 覆蓋版本：Redis 8.x 文檔（redis.io/docs/latest）、MySQL 8.4 LTS、PostgreSQL 17、Linux 內核 ext4 文檔（latest）、etcd v3.6<br>
> 核驗日期：2026-09-02（本文所有默認值、參數名都按上述官方文檔逐條核對過）

## 我想解決的問題

Redis 的 AOF/RDB、MySQL 的 redo log/undo log/binlog、ext4 的 journal、NTFS 的日誌文件、APFS 的寫時複製，這些名詞都單獨背過，但從來沒串起來過。真正想搞明白的是三個問題：

1. 為什麼這些系統不約而同地「先寫一個日誌文件，再改真正的數據」？繞這一圈圖什麼？
2. 說「數據已經落盤了」到底是落到哪兒了？為什麼有人說 `fsync` 之前的一切都不算數？
3. 崩潰之後到底恢復出什麼？集群裡多一臺機器，能不能讓這件事變簡單？

## 當前結論

- **這些機制其實是同一套路，叫預寫日誌（Write-Ahead Logging，WAL）**：改動先以「我打算怎麼改」的形式順序追加到日誌裡，數據文件慢慢在後臺更新。崩了就重放日誌。Redis 的 AOF、MySQL 的 redo、PostgreSQL 的 WAL、ext4 的 journal、etcd 的 WAL，是同一個想法的五種口音。
- **快照和日誌是互補的，不是二選一**：日誌能精確恢復到最後一刻但會越長越大、重放越來越慢；快照小、加載快，但只能恢復到某個時間點。所以幾乎所有系統最後都變成「快照 + 快照之後的日誌」：Redis 是 RDB + AOF，etcd 是 snapshot + WAL，MySQL 是 checkpoint + redo。
- **`fsync` 是唯一真正的分界線**：`write()` 返回成功只意味著數據交給了操作系統。分界線之前的所有內容都可能在斷電時消失，所有「持久化檔位」本質上都是在問「多久跨一次這條線」。
- **「持久化」永遠是一個可調檔位，不是一個布爾值**：Redis 的 `appendfsync`、MySQL 的 `innodb_flush_log_at_trx_commit`、PostgreSQL 的 `synchronous_commit`、ext4 的 `data=` 三模式，本質上都是同一個滑塊：性能 ↔ 最多丟多少。
- **單機日誌決定「進程崩了能不能恢復」，複製策略決定「機器沒了能不能恢復」**。這是兩件獨立的事：Redis 默認異步複製，主庫返回 OK 的寫可能一條都還沒到從庫；MySQL 半同步至少保證有一臺從庫收到了；Raft 要求多數派確認才算提交。
- **文件系統在做完全相同的事，只是保護對象不同**：ext4 和 NTFS 默認只用日誌保護**元數據**（目錄結構、inode、位圖），不保護你的文件內容；APFS 乾脆不寫日誌，改用寫時複製（COW）+ 原子換指針來達到同樣的崩潰一致性。
- **最脆弱的一環往往在硬件和內核，不在數據庫**：MySQL 官方文檔自己就寫著「許多操作系統和某些磁盤硬件會欺騙 flush 操作」；PostgreSQL 在 2018 年的 fsyncgate 之後乾脆選擇 `fsync` 一失敗就 PANIC。

## 術語表

| 術語 | 說人話的意思 |
| --- | --- |
| WAL（預寫日誌） | 先把「要做什麼」寫進日誌，再慢慢改數據文件。所有下面這些系統的共同套路 |
| redo / undo | redo = 重做（已提交的改動崩潰後補上）；undo = 撤銷（沒提交的改動崩潰後抹掉） |
| 快照（snapshot） | 某一時刻全部數據的完整副本，如 Redis 的 RDB 文件 |
| 髒頁（dirty page） | 內存裡已改、還沒寫回磁盤的那一頁數據 |
| `fsync` | 一個系統調用，含義是「別緩存了，現在就給我落到盤上」；它返回之前，一切都不算數 |
| page cache | 內核裡替所有文件讀寫做緩存的那一層內存；進程崩了它還在，機器斷電它就沒了 |
| checkpoint | 「到這裡為止的改動都已經進數據文件了」的一個標記；標記之前的日誌可以丟掉 |
| LSN | 日誌序列號，日誌裡每條記錄的遞增編號，用來判斷新舊和續接 |
| journal（日誌區） | 文件系統裡那塊專門放「即將發生的改動」的區域，如 ext4 的 jbd2、NTFS 的 `$LogFile` |
| COW（寫時複製） | 改數據時不動原塊，寫一個新塊，最後原子地把指針指過去 |
| 冪等重放 | 同一條日誌重放兩次結果不變；這是崩潰恢復敢反覆重放的前提 |
| RPO | Recovery Point Objective，出事後最多能接受丟多少（通常按時間算，如「最多丟 1 秒」） |

## 1. 一條主線：為什麼大家都先寫日誌

先講一個記賬的類比，本文後面所有系統都用這一套比喻。

你是一家店的記賬員。正式賬本很厚，每筆賬要翻到對應頁、找到對應行、擦掉舊數字寫新數字，**慢**。於是你的做法是：櫃檯上放一張流水紙，來一筆就在末尾追一行「張三付了 100」，**快**；等打烊之後再慢慢謄進正式賬本。

這裡有三個關鍵點，正好對應工程上的三個理由：

1. **順序寫比隨機寫快得多**。流水紙只往末尾加，賬本要到處翻。磁盤也一樣：追加是順序 IO，改數據文件是隨機 IO。PostgreSQL 文檔的說法是，用了 WAL 之後「只需要把 WAL 文件刷到磁盤就能保證事務已提交，而不需要刷所有被改動的數據文件」。
2. **日誌記的是「意圖」，數據文件存的是「結果」**。意圖很小（改了哪幾個字節），結果很大（一整頁 16 KB）。寫小的那個更划算。
3. **有了流水紙就敢晚點謄賬本**。中途著火（崩潰）也不怕：重新開門時照著流水紙把還沒謄的重做一遍就行。

```text
   客戶端: SET k=v / UPDATE t SET ...
        |
        v
  [1] 改內存          內存裡的數據結構 / InnoDB Buffer Pool 頁
        |             (快, 但一斷電就沒了)
        v
  [2] 追加日誌        日誌文件末尾 append, 純順序寫
        |             內容是"我打算把 k 改成 v"
        v
  ===== fsync 分界線 =================================
        |             過了這條線, 才敢對客戶端說 "OK"
        v
  [3] 後臺刷數據      把髒頁寫回數據文件, 隨機寫, 慢
                      刷完之後日誌才可以回收(checkpoint)

  崩潰點            重啟之後的結果
  ---------------   ------------------------------------
  在 [1] 之後       改動丟失, 等於這次寫沒發生過
  在 [2] 之後       日誌裡有記錄 -> 重放, 改動還在
  在 [3] 之後       數據文件已是新的, 那段日誌可以丟
```

一句話總結全文：**下面所有系統的差別，只是這張圖上各個方框叫什麼名字，以及那條 `fsync` 分界線畫在哪。**

## 2. Redis：RDB 是拍照，AOF 是流水賬

Redis 全部數據在內存裡，所以持久化對它來說是純粹的「往外倒」。它給了兩種倒法，可以單用也可以一起用。

### 2.1 兩種方式的分工

```text
  寫命令 -> 內存數據集 -+
                        |
     +------------------+---------------------+
     |                                        |
     v  RDB (快照 = 拍照)                     v  AOF (日誌 = 流水賬)
  滿足 save 規則時(如 save 60 1000):      每條寫命令追加到文件末尾
    fork 出子進程                          appendfsync 決定何時 fsync
    子進程寫臨時 rdb 文件 -> 原子 rename    文件越來越大
    父進程一點磁盤 IO 都不做(靠 COW)         -> 後臺 rewrite 壓縮

  兩者都開時, 重啟優先加載 AOF (官方原話: AOF 內容保證最全)
```

- **RDB** 是某一時刻的全量二進制快照。生成方式是 `fork()` 出子進程，子進程負責寫盤，父進程繼續服務，靠操作系統的寫時複製拿到一個「凝固」的內存視圖。代價是數據集很大時 `fork()` 本身可能卡住主進程幾毫秒到一秒。
- **AOF** 記錄每條改數據的命令，用的就是 Redis 協議本身的格式，重啟時按順序重放一遍。默認**不開啟**，要顯式 `appendonly yes`。
- **AOF 重寫**：一個計數器加了 100 次，AOF 裡就有 100 條記錄，但重建狀態只需要 1 條。所以 Redis 會在後臺生成一份「能重建當前數據集的最短命令序列」替換掉舊文件。Redis 7.0 起 AOF 變成多文件結構（multi-part AOF）：一個 base 文件（快照，可以是 RDB 格式）+ 若干 incr 增量文件 + 一個 manifest 清單文件，重寫完成時原子替換 manifest 生效。

**注意這個細節**：Redis 7.0 之後的 AOF 自己就長成了「快照 + 增量日誌」，和 etcd、和 MySQL 的 checkpoint + redo 完全同構。這不是巧合，是同一個問題的同一個最優解。

### 2.2 `appendfsync`：三個檔位就是三條分界線

| 檔位 | 行為 | 最多丟多少 | 什麼時候用 |
| --- | --- | --- | --- |
| `always` | 每批命令寫完就 `fsync` 再回復客戶端 | 0 | 真的一條都不能丟；官方明說「非常非常慢」，但支持組提交 |
| `everysec`（默認） | 後臺線程每秒 `fsync` 一次 | ≤ 1 秒 | **默認且推薦**，快且相對安全 |
| `no` | 從不主動 `fsync`，交給操作系統 | 由內核決定，Linux 上通常 30 秒左右 | 數據可丟的緩存場景 |

官方還有一個容易被忽略的說明：`always` 是在**一批**來自多個客戶端或流水線的命令執行完之後才追加並 `fsync` 一次，所以它不是「每條命令一次系統調用」那麼慘，但依然是最慢的檔。

### 2.3 崩潰恢復與常見坑

- AOF 被**截斷**（寫到一半斷電）：默認 `aof-load-truncated` 開啟，Redis 會丟掉最後那條不完整的命令照常啟動，並打日誌告警。
- AOF 中間**損壞**（出現非法字節）：Redis 拒絕啟動，需要 `redis-check-aof --fix` 處理，可能造成從損壞點到文件末尾的大段數據丟失。
- **只有 RDB 的風險**：save 規則通常是分鐘級，非正常關閉就要做好丟掉最近幾分鐘的準備。
- **從 RDB 切到 AOF 千萬別直接改配置重啟**：官方明確要求先在活著的實例上 `CONFIG SET appendonly yes` 完成轉換，再 `CONFIG REWRITE` 落盤配置，否則會丟數據。
- Redis 8.10 起還提供了 `BACKUP` 命令族（`BACKUP START` / `LIST` / `SEAL` / `CLEANUP`），產出的就是 base + incr + manifest 三件套，恢復時用 `preload-file` 指過去。它的價值在於集群裡可以錯開各節點的 `fork` 時間，不讓所有節點同時抖動。

## 3. MySQL/InnoDB：redo 管「已提交不丟」，undo 管「沒提交能撤」

這兩個名字最容易混。一句話記法：**redo 面向未來（崩潰後把已提交的補上），undo 面向過去（把沒提交的抹掉、把舊值給別人看）。**

| | redo log | undo log |
| --- | --- | --- |
| 記什麼 | 頁級的物理改動：某頁某偏移改成了什麼 | 邏輯上的反操作：這條記錄原來長什麼樣 |
| 解決什麼 | 崩潰後已提交事務不丟（持久性 D） | 回滾 + 一致性讀（原子性 A、隔離性 I） |
| 存在哪 | 獨立的 redo 文件（8.4 裡共 32 個文件輪轉） | undo 表空間裡的回滾段 |
| 什麼時候能扔 | checkpoint 推進過去之後 | 事務結束且沒有任何快照還需要看舊版本之後（由 purge 清理） |
| 順帶一提 | 臨時表的 undo **不**寫 redo，因為崩潰後不需要恢復 | 同一個事務最多分到 4 個 undo log（普通表/臨時表 × insert/update-delete） |

undo 的第二重身份最值錢：MVCC 的一致性讀。別的事務要看這行的舊版本時，InnoDB 就順著 undo 記錄往回找。所以長事務不提交會讓 undo 一直無法清理、表空間膨脹，這條是線上真實故障的常客。

### 3.1 一次 UPDATE 在 InnoDB 裡的完整路徑

```text
  UPDATE t SET c = 2 WHERE id = 1;
    |
    v
  Buffer Pool: 頁改成新值(變髒頁)  <---- undo: 同時記下舊值 c=1
    |                                    供回滾 + 其他事務一致性讀
    v
  Log Buffer(內存) --> redo 文件(順序寫, 32 個文件輪轉使用)
    |                       ^
    |                       | checkpoint LSN 之前的 redo 可以被截斷回收
    v                       |
  後臺線程把髒頁刷回 .ibd 數據文件(隨機寫) --+

  提交時的兩階段(讓 redo 和 binlog 不打架):
    1) redo 寫 prepare        --- 崩在這裡: 恢復時回滾
    2) binlog 寫入並 sync     --- 崩在這裡: binlog 完整就提交
    3) redo 寫 commit         --- 崩在這裡: 提交
```

崩潰恢復時 InnoDB 從**最近一個 checkpoint LSN** 開始掃 redo，把還沒進數據文件的改動重放一遍，再用 undo 把沒提交的事務回滾掉。官方特意強調：**崩潰恢復的正確性和 `innodb_flush_log_at_trx_commit` 怎麼設無關**，事務要麼整個生效、要麼整個消失，區別只在於「最後幾個已回 OK 的事務還在不在」。

### 3.2 `innodb_flush_log_at_trx_commit`：又是三個檔位

| 值 | 行為（官方原文口徑） | 最多丟多少 |
| --- | --- | --- |
| `0` | 日誌每秒寫一次並刷盤；提交時什麼都不做 | 約 1 秒的已提交事務 |
| `1`（默認） | 每次提交都寫入並刷盤 | 0（完整 ACID 要求這一檔） |
| `2` | 每次提交都寫入（到操作系統），每秒刷一次盤 | 約 1 秒；但 MySQL 進程崩潰不丟，只有整機斷電才丟 |

配套的兩條：

- 「每秒」這個週期由 `innodb_flush_log_at_timeout` 控制（默認 1 秒，可設到 2700 秒）。官方也承認這個週期**不保證精確**：DDL 等內部活動會導致更頻繁的刷，調度問題會導致更稀疏。
- 想要複製場景下最強的持久性和一致性，官方建議 `innodb_flush_log_at_trx_commit=1` 搭配 `sync_binlog=1`。

**0 和 2 的差別值得單獨記**：設成 2 時數據已經交給了操作系統的 page cache，所以 `mysqld` 進程崩潰（甚至被 kill）不會丟數據，只有整機斷電才丟；設成 0 時數據還在 MySQL 自己的 log buffer 裡，進程一崩就沒了。這對應第 5 節那張四層圖上的兩級臺階。

### 3.3 binlog：不是給崩潰恢復用的

redo 是 InnoDB 私有的、物理的、循環寫的；binlog 是 MySQL Server 層的、邏輯的、追加寫的，用途是**複製和恢復到時間點**，不參與崩潰重放。MySQL 8.4 的相關默認值：

- 二進制日誌**默認開啟**（無論有沒有寫 `--log-bin`），只有手工 `--initialize` 初始化數據目錄時才默認關閉。
- `binlog_format` 默認 `ROW`，而且這個變量本身已被標記為 deprecated，言下之意是非行級格式將來會被移除，新架的複製一律用 ROW。
- `sync_binlog=1` 表示每次提交都把 binlog 刷盤（8.0 起的默認值；設為 N 表示每 N 次事務刷一次，設 0 完全交給操作系統）。

因為有兩份日誌，MySQL 必須保證「redo 認為提交了」和「binlog 裡有這條」不出現分歧，否則主從數據會永久漂移，這就是上面那個兩階段提交存在的唯一理由。

## 4. 文件系統：同一個套路，換了個場地

這裡最反直覺的一點先說：**ext4 和 NTFS 默認保護的是文件系統自己的元數據，不是你的文件內容。**「崩潰後文件系統是一致的」和「崩潰後你的文件內容是完整的」是兩個不同的承諾，日誌式文件系統默認只給前一個。

### 4.1 兩種流派

```text
  日誌式(ext4 / NTFS)                COW 式(APFS / ZFS / Btrfs)

  1. 先把改動寫進日誌區              1. 新內容寫到空閒塊(不碰老塊)
     +------------------+              +--------+     +--------+
     | journal: 元數據   |              |  老塊  |     |  新塊  |
     +------------------+              +--------+     +--------+
  2. 再把改動寫回原位                2. 最後原子地把指針指向新塊
     +------------------+                 root --X--> 老塊
     | 原位: inode/位圖  |                 root ----> 新塊
     +------------------+
  3. 提交記錄有效 -> 日誌可回收      3. 斷電只有兩種結果:
                                        指針沒換 = 全是老的
  代價: 元數據要寫兩遍                   指針換了 = 全是新的
  (data=journal 時數據也寫兩遍)       代價: 碎片 / 需要空間回收
```

日誌式的恢復邏輯和數據庫一模一樣：內核文檔寫得很直白：重放日誌可以一直放到**最後一條有效的 commit 記錄**，只有校驗和匹配、帶有效提交記錄的事務才會被重放，其餘丟棄。

### 4.2 三家對照

| | ext4（Linux） | NTFS（Windows） | APFS（macOS） |
| --- | --- | --- | --- |
| 機制 | jbd2 日誌（journal） | 事務式日誌文件 `$LogFile` + checkpoint 信息 | 寫時複製元數據，**不用日誌** |
| 默認保護 | 僅元數據（`data=ordered`） | 元數據；官方表述為「基於事務的日誌文件和檢查點信息」 | 元數據；官方稱「不需要 journaling 的寫兩遍開銷」 |
| 崩潰恢復 | 掛載時重放日誌到最後一條有效 commit | 下次啟動時自動用日誌恢復一致性，另有 self-healing NTFS 與在線 `chkdsk` | 要麼看到完整的新狀態，要麼看到舊狀態 |
| 可調檔 | `data=journal` / `ordered`（默認）/ `writeback` | 無對應的用戶可調模式 | 無 |
| 附帶能力 | fast commit（ordered 模式下減少延遲） | 壞扇區動態重映射、CSV 集群共享卷 | 快照、克隆、空間共享、atomic safe-save |

ext4 三種模式的含義（內核文檔原文口徑）：

| 模式 | 含義 | 結果 |
| --- | --- | --- |
| `data=journal` | 數據和元數據都過日誌 | 最安全，最慢，全部內容寫兩遍 |
| `data=ordered`（默認） | 只有元數據過日誌，但保證數據塊先於元數據落盤 | 折中；崩潰後不會出現「元數據指向一塊沒寫完的垃圾數據」 |
| `data=writeback` | 只有元數據過日誌，數據塊順序不保證 | 最快；崩潰後可能讀到舊內容甚至別人的殘留數據 |

APFS 的選擇最值得玩味。Apple 的說法是：用一套寫時複製的元數據方案來保證崩潰保護，**從而省掉 journaling 那份「寫兩遍」的開銷**；配套的還有原子安全保存（atomic safe-save）原語。Apple 還在 FAQ 裡解釋了為什麼不寫冗餘元數據副本：在閃存上，寫兩個塊並不能保證它們落在不同的物理位置，FTL 通常會把同時寫入的內容編進同一個 NAND 塊，所以第二份副本給不了額外保護。這條對理解「SSD 時代的持久化」很有啟發：**很多為機械盤設計的可靠性技巧，在閃存上是失效的。**

### 4.3 對應用開發者的實際影響

寫文件想要「要麼是老版本、要麼是新版本，絕不出現半新半舊」，在任何文件系統上都得自己做，標準做法是：

```text
1. 寫臨時文件 tmp
2. fsync(tmp)            <- 內容真正落盤
3. rename(tmp, target)   <- 同名替換是原子的
4. fsync(目錄)            <- 讓"目錄裡現在指向新文件"這件事也落盤
```

第 2 步和第 4 步經常被漏掉，然後在斷電測試裡表現為「文件在，但裡面是 0 字節」。Redis 寫 RDB 用的正是這個套路（臨時名 + 原子 `rename`），所以官方才敢說運行中直接拷貝 RDB 文件是安全的。

## 5. `fsync` 的真相：以為寫了，其實沒寫

前面反覆出現的那條分界線，展開看其實有四層，每一層都能讓你誤以為數據已經安全了。

```text
  你的 write() 調用
        |
        v
  [1] 應用自己的緩衝區      (Redis 的 AOF buffer / InnoDB 的 log buffer)
        |  write() 之後離開這層
        v
  [2] 操作系統 page cache   (內核裡的髒頁; 進程崩了它還在,
        |                    整機斷電就沒了)
        |  fsync()/fdatasync() 之後離開這層
        v
  [3] 磁盤自帶的緩存        (盤上的 DRAM; 沒有掉電保護就會丟)
        |  write barrier / FUA / 強制 flush 之後離開這層
        v
  [4] 真正的介質(盤片 / NAND)   到這一層才算"落地"

  各檔配置停在哪一層:
    appendfsync no                      停在 [2], 由內核決定何時推進
    appendfsync everysec                每秒推進到 [3]/[4]
    appendfsync always                  每批命令推進到 [3]/[4]
    innodb_flush_log_at_trx_commit = 0  停在 [1], 每秒推進
    innodb_flush_log_at_trx_commit = 2  停在 [2], 每秒推進
    innodb_flush_log_at_trx_commit = 1  提交即推進到 [3]/[4]
    synchronous_commit = off (PG)       停在 [2], 最多滯後 3×wal_writer_delay
```

三個必須知道的坑：

1. **硬件會撒謊**。MySQL 官方文檔在講這個參數時專門加了一段警告：許多操作系統和某些磁盤硬件會「欺騙」flush 操作，告訴 `mysqld` 已經刷盤了其實並沒有，這種情況下即使設了推薦值，斷電依然可能損壞數據。企業級 SSD 用掉電保護電容解決這個問題，消費級的通常沒有。
2. **`fsync` 失敗只會告訴你一次**（fsyncgate，2018）。內核在回寫髒頁失敗後可能把頁標記為乾淨，於是**下一次 `fsync` 會成功返回**，而那份數據已經永久丟了。Linux 4.13 以前錯誤會以各種方式丟失；4.13 到 4.15 只報告文件打開之後發生的錯誤；4.16+ 錯誤計數器能跨 close/open 存活，但**依然只報一次**。PostgreSQL 的應對是：`fsync` 一失敗就 PANIC 走崩潰恢復，而不是假設重試能成功。這個補丁回補到了當時所有支持版本。
   **應用側的教訓**：`fsync` 返回 `EIO` 之後重試是沒有意義的，正確反應是當作「這份數據可能已經沒了」來處理。
3. **`fdatasync` 比 `fsync` 便宜**，因為它不保證刷元數據（比如修改時間）。日誌文件預分配好大小之後，寫日誌只需要 `fdatasync`，PostgreSQL 在 Linux 上的 `wal_sync_method` 默認就是 `fdatasync`。

## 6. 集群：把本機日誌寄給別人

單機日誌的上限是「機器還在」。硬盤燒了、機房斷網，日誌再全也讀不到。集群解決的是另一個問題，而它的做法依然是**把同一份日誌複製一遍**：Redis 複製的是命令流，MySQL 複製的是 binlog，etcd 複製的是 Raft log。

真正的區別只有一個：**主庫在什麼時候回覆客戶端 OK。**

```text
  異步 (Redis 默認 / MySQL 默認複製)
    client --寫--> 主庫 --寫本地日誌--> [OK 返回客戶端]
                          \---稍後---> 從庫
    主庫整機掛掉: 已經回 OK 的寫可能一條都沒到從庫

  半同步 (MySQL, 默認 AFTER_SYNC)
    client --寫--> 主庫 --binlog 落盤--> 從庫寫 relay log 並落盤
                                             |
                          [OK 返回客戶端] <---+ ack
    至少一臺從庫收到了這條事務; 超時則自動退回異步

  多數派 (etcd/Raft, MySQL Group Replication)
    client --寫--> leader --> follower1 ack
                          --> follower2 ack
                    收到 N/2+1 個 ack 才算 committed
                          [OK 返回客戶端]
```

**Redis：異步，而且官方從不假裝不是。** 文檔原話是 Redis 默認使用異步複製。`WAIT` 命令可以要求「等到 N 個副本確認」，但官方同時說明：`WAIT` **不能**把 Redis 變成強一致的 CP 系統，已確認的寫在故障轉移中仍可能丟失，取決於持久化配置，它只是把丟數據的概率壓到很難觸發的窗口裡。另有 `min-replicas-to-write` / `min-replicas-max-lag`：從庫數量不足或延遲太大時主庫直接拒絕寫入，官方稱之為「盡力而為的數據安全機制」，把無界的數據丟失變成有界的。

還有一個經典事故模式值得單獨記（官方文檔裡專門畫了出來）：主庫關掉持久化 + 開啟自動重啟 = 數據被全網抹掉。主庫崩潰後被拉起，數據集是空的，從庫老老實實同步了這個空數據集，三份數據一起沒了。**所以主庫關持久化時，必須同時關掉自動重啟。**

**MySQL 半同步**：主庫等的是從庫「**收到並寫入 relay log 且落盤**」的確認，**不等**從庫執行完。默認等待點 `AFTER_SYNC` 表示在 binlog 落盤之後、存儲引擎提交之前等 ack。默認只要 1 個 ack。超時沒人應答就自動降級成異步，等有從庫跟上再升回來。官方還有一條運維鐵律：半同步下主庫崩潰併發生切換後，**舊主庫不能再作為複製源使用，應該直接廢棄**，它可能持有沒被任何從庫確認、但本地已經寫下的事務。

**etcd/Raft**：日誌條目要先被多數派持久化才算 committed，然後才應用到狀態機。etcd 的磁盤佈局正好是本文主線的最純淨形態：WAL 文件（默認保留約 5 個、每個約 64 MB，追加寫，從不原地修改）+ 每約 10 萬條已應用提案生成一個快照。重啟時先裝載最新快照，再重放快照之後的 WAL。只有 index ≤ `HardState.commit` 的條目才被認為是最終的。

代價也要說清楚：多數派意味著**每次寫都要等一輪網絡往返**，所以 etcd 存的是配置和元數據（KB 級），不是業務數據（TB 級）。

## 7. 對照參考：PostgreSQL 與 etcd

放在一起看，能確認「這真的是同一個套路」。

**PostgreSQL** 是 WAL 這個詞最正統的用法，機制和 InnoDB redo 高度相似，但有兩處關鍵差別：

- **PG 沒有獨立的 undo**。舊版本的行直接留在數據頁裡（堆內多版本），所以 PG 需要 VACUUM 來回收死元組，而 InnoDB 需要 purge 來清理 undo。「長事務導致膨脹」這個症狀兩邊都有，病灶位置不同。
- **`full_page_writes`（默認 on）**：checkpoint 之後第一次修改某頁時，把整頁寫進 WAL。這是為了防止「頁寫了一半就斷電」導致的壞頁：數據庫頁 8 KB/16 KB，磁盤扇區 512 B/4 KB，中間斷電就會出現半新半舊的頁。InnoDB 解決同一問題用的是 doublewrite buffer，思路不同、目的相同。

PG 的持久化檔位是 `synchronous_commit`（默認 `on`），它比前面幾個都細，因為把本地和遠程串在了一根滑塊上：

| 值 | 等到哪一步才回客戶端 |
| --- | --- |
| `off` | 不等 WAL 落盤就返回（最多滯後 3 × `wal_writer_delay`，默認 200 ms） |
| `local` | 本地 WAL 落盤 |
| `remote_write` | 備庫收到並寫入其操作系統 |
| `on`（默認） | 備庫把 WAL 刷到持久存儲 |
| `remote_apply` | 備庫應用完畢（讀備庫能立刻看到） |

官方對 `off` 的定性很精確，值得原樣記住：它和關掉 `fsync` **不一樣**，不會造成數據庫不一致，崩潰時只是丟掉最近一些「看似已提交」的事務，數據庫狀態等同於這些事務被乾淨地回滾了。而關掉 `fsync` 會導致不可恢復的數據損壞。**丟事務和壞數據庫，是兩個數量級的事故。**

**etcd** 已在第 6 節講過，這裡只留一句對照：它把「日誌 + 快照 + 多數派確認」三件事做成了最小可讀的形態，是理解這套機制最好的教材級實現。

## 8. 橫向對比總表

| 系統 | 日誌叫什麼 | 快照叫什麼 | 刷盤檔位參數 | 默認最多丟多少 | 恢復方式 | 複製怎麼走 |
| --- | --- | --- | --- | --- | --- | --- |
| Redis | AOF（7.0+ 為 base + incr 多文件） | RDB | `appendfsync`（默認 `everysec`） | 開 AOF：≤1 秒；只開 RDB：一個 save 週期（常為分鐘級） | 重放 AOF（兩者都開時優先 AOF） | 異步；`WAIT` 只降低概率不保證 |
| MySQL/InnoDB | redo log（+ undo log 負責回滾與 MVCC） | checkpoint 之後的數據文件本身 | `innodb_flush_log_at_trx_commit`（默認 `1`） | 默認檔 0 | 從 checkpoint LSN 重放 redo，再用 undo 回滾未提交事務 | binlog；異步 / 半同步（`AFTER_SYNC`）/ MGR 多數派 |
| PostgreSQL | WAL | 基礎備份 + checkpoint | `synchronous_commit`（默認 `on`） | 默認檔 0 | 從最近 checkpoint 重放 WAL | 流複製，檔位與 `synchronous_commit` 共用一根滑塊 |
| ext4 | jbd2 journal | 無 | `data=journal/ordered/writeback`（默認 `ordered`） | 元數據不丟；**文件內容默認不保證** | 掛載時重放到最後一條有效 commit | 無（靠上層 DRBD/分佈式文件系統） |
| NTFS | `$LogFile`（事務日誌 + checkpoint） | 無（VSS 快照在上層） | 無用戶可調檔 | 元數據不丟；文件內容不保證 | 啟動時自動恢復一致性；self-healing / 在線 `chkdsk` | 無（靠 CSV / 存儲層） |
| APFS | 無日誌，改用 COW 元數據 | 原生快照（snapshot） | 無用戶可調檔 | 元數據一致；文件內容需應用自己 `fsync` | 天然崩潰一致：要麼全新、要麼全舊 | 無 |
| etcd | Raft WAL | `*.snap`（約每 10 萬條提案） | 提交即 fsync（Raft 要求） | 0（多數派確認後才算提交） | 裝載最新快照 + 重放其後的 WAL | Raft 多數派 |

## 9. 怎麼給自己的系統選檔

選檔只需要回答一個問題：**這份數據丟 1 秒，會怎麼樣？**

| 場景 | 建議 | 理由 |
| --- | --- | --- |
| 純緩存（可以丟，回源就能重建） | Redis：只留 RDB 或乾脆關掉持久化；`appendfsync no` 也可接受 | 丟了從數據庫回源即可；把 IO 全留給吞吐。注意：主庫關持久化時**必須**關掉自動重啟 |
| 會話、購物車、計數器（丟了不致命但會被投訴） | Redis：AOF + `everysec` + 至少一個從庫；加 `min-replicas-to-write 1` | 默認檔就是為這類場景設計的：≤1 秒的有界損失 |
| 訂單、支付、賬務（一條都不能丟） | MySQL：`innodb_flush_log_at_trx_commit=1` + `sync_binlog=1` + 半同步（`AFTER_SYNC`）；預算允許時用 MGR/多數派 | 這是官方給出的「最強持久性與一致性」組合。可靠性要買單：每次提交至少一次 `fsync` + 一次網絡往返 |
| 日誌/埋點/可回放的分析數據 | MySQL：`innodb_flush_log_at_trx_commit=2` + `sync_binlog=1000`；或直接寫對象存儲 | 數據源頭可重放，追求吞吐。選 `2` 而不是 `0`，這樣 MySQL 進程崩潰不丟數據，只有整機斷電才丟 |
| 配置、服務發現、選主 | etcd 這類多數派系統，別用 MySQL 硬湊 | 數據量小、一致性要求極高，正是 Raft 的主場 |

三條通用建議：

1. **先量化 RPO 再調參數**。「最多丟 1 秒」是一句可以拿去和業務對齊的話，「性能優先」不是。
2. **單機檔位和複製策略要一起選**。`innodb_flush_log_at_trx_commit=1` 配異步複製，主庫整機故障時該丟照樣丟；`appendfsync always` 配單實例，機器沒了就全沒了。
3. **做一次斷電演練**。真的對著虛擬機 `kill -9` 和硬關機各來一次，比讀十篇文章都有用。這也是驗證「硬件有沒有撒謊」的唯一方法。

## 附錄：Mermaid 版配圖

正文裡的 ASCII 圖是為了純文本環境可讀；這裡給出同樣內容的 Mermaid 版本，GitHub、Obsidian、Typora、VS Code 預覽都能直接渲染，也方便複製到別處二次編輯。圖號與正文小節一一對應。

### 圖 1：WAL 主線（對應第 1 節）

```mermaid
flowchart TD
    C["客戶端寫請求<br/>SET k=v / UPDATE t SET ..."] --> M["1 改內存<br/>Buffer Pool 頁<br/>快，但一斷電就沒了"]
    M --> L["2 追加日誌<br/>文件末尾 append，純順序寫<br/>內容是「我打算把 k 改成 v」"]
    L ==>|"fsync 之後才敢回 OK"| OK["回覆客戶端 OK"]
    L --> D["3 後臺刷數據文件<br/>髒頁寫回，隨機寫、慢<br/>刷完後日志才可回收"]

    M -.->|"崩在這裡"| R1["改動丟失"]
    L -.->|"崩在這裡"| R2["重放日誌，改動還在"]
    D -.->|"崩在這裡"| R3["數據文件已新，日誌可丟"]
```

### 圖 2：Redis 的 RDB 與 AOF（對應第 2 節）

```mermaid
flowchart TD
    W["寫命令"] --> MEM["內存數據集"]
    MEM --> R1
    MEM --> A1

    subgraph RDBLANE["RDB：定時拍照（save 60 1000）"]
        R1["fork 出子進程<br/>父進程不做磁盤 IO，靠寫時複製"] --> R2["子進程寫臨時文件<br/>再原子 rename 替換"]
    end

    subgraph AOFLANE["AOF：連續流水賬"]
        A1["每條寫命令追加到末尾<br/>按 appendfsync 決定何時 fsync"] --> A2["過大則後臺 rewrite<br/>7.0+ = base + incr + manifest"]
    end

    R2 --> RE["重啟加載：兩者都開時優先讀 AOF"]
    A2 --> RE
```

`appendfsync` 三檔（正文 2.2 的表格再放一次，配圖看）：

| 檔位 | 何時 fsync | 最多丟多少 |
| --- | --- | --- |
| `always` | 每批命令寫完 | 0 |
| `everysec`（默認） | 後臺線程每秒一次 | ≤ 1 秒 |
| `no` | 從不主動，交給內核 | 由內核決定（Linux 常見約 30 秒） |

### 圖 3a：InnoDB 的數據路徑（對應第 3 節）

```mermaid
flowchart TD
    U["UPDATE t SET c=2 WHERE id=1"] --> BP["Buffer Pool<br/>頁改成新值，變成髒頁"]
    BP --> UNDO["undo log<br/>記下舊值 c=1<br/>供回滾與 MVCC 一致性讀"]
    BP --> LB["Log Buffer（內存）"]
    LB --> REDO["redo 日誌文件<br/>順序寫，32 個文件輪轉"]
    BP --> FL["後臺線程刷髒頁"] --> IBD[".ibd 數據文件<br/>隨機寫"]
    IBD -.->|"推進 checkpoint LSN"| REDO
    REDO ==>|"恢復：從 LSN 重放"| BP
    UNDO ==>|"恢復：回滾未提交"| BP
```

### 圖 3b：redo 與 binlog 的兩階段提交（對應第 3.1 節）

```mermaid
sequenceDiagram
    autonumber
    participant C as 客戶端
    participant S as MySQL Server 層
    participant I as InnoDB / redo
    participant B as binlog

    C->>S: COMMIT
    S->>I: redo 寫 prepare 並落盤
    Note over I: 崩在這裡 → 恢復時回滾
    S->>B: 寫 binlog 並 sync
    Note over B: 崩在這裡 → binlog 完整就提交
    S->>I: redo 寫 commit
    Note over I: 崩在這裡 → 提交
    S-->>C: OK
```

### 圖 4：日誌式 vs 寫時複製（對應第 4 節）

```mermaid
flowchart LR
    subgraph JOURNAL["日誌式：ext4 / NTFS"]
        direction TB
        J1["1 改動先寫入日誌區<br/>jbd2 journal / $LogFile"] --> J2["2 再寫回磁盤原位置<br/>提交記錄有效後日志可回收"]
        J2 --> JN["代價：元數據寫兩遍<br/>data=journal 時數據也寫兩遍"]
    end

    subgraph COW["寫時複製：APFS"]
        direction TB
        C1["1 新內容寫到空閒塊<br/>老塊完全不動"] --> C2["2 原子切換根指針<br/>老塊變成可回收空間"]
        C2 --> CN["斷電只有兩種結果<br/>指針沒換＝全是老的<br/>指針換了＝全是新的"]
    end
```

ext4 三種模式：

| 模式 | 過日誌的內容 | 崩潰後果 |
| --- | --- | --- |
| `data=journal` | 數據 + 元數據 | 最安全、最慢，全部寫兩遍 |
| `data=ordered`（默認） | 僅元數據，但保證數據塊先落盤 | 不會出現元數據指向半截數據 |
| `data=writeback` | 僅元數據，不保證順序 | 可能讀到舊內容甚至殘留數據 |

### 圖 5：四層緩衝階梯（對應第 5 節）

```text
  你的 write() 調用
       |
       v
  [1] 應用自己的緩衝區
      Redis AOF buffer / InnoDB log buffer
      停在這層: 進程一崩就丟
       |
       |  write() 之後離開這層
       v
  [2] 操作系統 page cache
      內核裡的髒頁
      停在這層: 進程崩不丟, 整機斷電才丟
       |
       |  fsync() / fdatasync() 之後離開這層
       v
  [3] 磁盤自帶緩存
      盤上的 DRAM
      停在這層: 盤沒有掉電保護就會丟
       |
       |  write barrier / FUA 強制刷下去
       v
  [4] 真正的介質
      盤片 / NAND, 到這才算落地
```

各配置檔位停在第幾層：

| 配置 | 停在哪一層 | 什麼情況下會丟 |
| --- | --- | --- |
| `appendfsync no` | 第 2 層 | 整機斷電，丟多少由內核決定 |
| `appendfsync everysec`（Redis 默認） | 每秒推進到第 3/4 層 | 整機斷電，≤ 1 秒 |
| `appendfsync always` | 每批命令推進到第 3/4 層 | 只剩硬件撒謊的風險 |
| `innodb_flush_log_at_trx_commit=0` | 第 1 層，每秒推進 | **進程崩潰即丟**約 1 秒 |
| `innodb_flush_log_at_trx_commit=2` | 第 2 層，每秒推進 | 進程崩潰不丟；整機斷電丟約 1 秒 |
| `innodb_flush_log_at_trx_commit=1`（默認） | 提交即推進到第 3/4 層 | 0 |
| `synchronous_commit=off`（PG） | 第 2 層 | 最多滯後 3 × `wal_writer_delay`（默認 200 ms） |

### 圖 6a：異步複製（Redis 默認 / MySQL 默認）

```mermaid
sequenceDiagram
    participant C as 客戶端
    participant M as 主庫
    participant R as 從庫

    C->>M: 寫請求
    M->>M: 寫本地日誌
    M-->>C: OK（此時客戶端已認為寫成功）
    M->>R: 稍後異步發送
    Note over M,R: 主庫整機故障：已回 OK 的寫可能一條都沒到從庫
```

### 圖 6b：半同步複製（MySQL，默認 AFTER_SYNC）

```mermaid
sequenceDiagram
    participant C as 客戶端
    participant M as 主庫
    participant R as 從庫

    C->>M: 寫請求
    M->>M: binlog 寫入並 sync 落盤
    M->>R: 發送事務
    R->>R: 寫 relay log 並落盤
    R-->>M: ack（只確認收到，不等執行）
    M-->>C: OK
    Note over M,R: 超時無人應答則自動退回異步；舊主庫切換後應廢棄
```

### 圖 6c：多數派確認（etcd/Raft、MySQL Group Replication）

```mermaid
sequenceDiagram
    participant C as 客戶端
    participant L as leader
    participant F1 as follower 1
    participant F2 as follower 2

    C->>L: 寫請求
    L->>F1: 複製日誌條目
    L->>F2: 複製日誌條目
    F1-->>L: ack
    F2-->>L: ack
    Note over L: 收到 N/2+1 個 ack 才算 committed
    L-->>C: OK
    Note over C,F2: RPO = 0，代價是每次寫都要等一輪網絡往返
```

### 一條鏈看懂全文（各家機制的同構關係）

前面六張圖講的其實是同一條鏈：

```text
改內存 -> 順序追加日誌 -> fsync 分界線 -> 後臺刷數據文件 -> 崩潰後重放日誌
```

各家往這條鏈上填的東西：

| 系統 | 機制 | 關鍵參數或特點 |
|---|---|---|
| Redis | AOF + RDB 快照 | `appendfsync` |
| MySQL / InnoDB | redo + undo + checkpoint | `innodb_flush_log_at_trx_commit` |
| PostgreSQL | WAL + checkpoint | `synchronous_commit` |
| ext4 / NTFS | journal + checkpoint | 只保護元數據 |
| APFS | 不寫日誌 | COW + 原子換指針 |
| etcd | Raft WAL + snapshot | 多數派確認 |

## 尚未解決

- Redis 8.x 中 `aof-use-rdb-preamble`、默認 `save` 規則、`auto-aof-rewrite-percentage` 的具體默認值本文未逐條核對，只核對了 `appendfsync` 與多文件 AOF 結構。用到時以本機 `CONFIG GET` 為準。
- MySQL redo/binlog 兩階段提交的細節（內部 XA、`binlog_order_commits`、組提交隊列）在官方手冊中較分散，本文按通行描述給出，未逐句引用原文。
- InnoDB doublewrite buffer 與 PostgreSQL `full_page_writes` 的對照只點到為止，「半頁寫」的完整機理值得單獨一篇。
- 沒有做實測：斷電/`kill -9` 場景下各檔位的實際丟失量、`appendfsync always` 與 `everysec` 的吞吐差距，都缺自己的數據。
- 未覆蓋：LSM-tree 系（RocksDB / LevelDB / HBase）的 WAL + memtable + SSTable，其實是本文主線的又一個變體；ZFS/Btrfs 的 COW 與 APFS 的異同；雲盤（EBS 等）在這套模型裡到底處在哪一層。
- NTFS「只記錄元數據、不保護文件內容」這一點，微軟公開文檔只說了「基於事務的日誌文件」，沒有明確表述覆蓋範圍，本文結論來自通行的技術共識，尚未找到官方原文佐證。

## 參考資料

核驗日期 2026-09-02。默認值和參數名按這些文檔核對。

- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [Redis replication](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/)
- [MySQL 8.4 InnoDB redo log](https://dev.mysql.com/doc/refman/8.4/en/innodb-redo-log.html)
- [MySQL 8.4 InnoDB undo logs](https://dev.mysql.com/doc/refman/8.4/en/innodb-undo-logs.html)
- [MySQL 8.4 InnoDB parameters](https://dev.mysql.com/doc/refman/8.4/en/innodb-parameters.html)
- [MySQL 8.4 semisynchronous replication](https://dev.mysql.com/doc/refman/8.4/en/replication-semisync.html)
- [MySQL 8.4 binary log options](https://dev.mysql.com/doc/refman/8.4/en/replication-options-binary-log.html)
- [ext4 journal](https://www.kernel.org/doc/html/latest/filesystems/ext4/journal.html)
- [NTFS overview](https://learn.microsoft.com/en-us/windows-server/storage/file-server/ntfs-overview)
- [Apple File System features](https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/APFS_Guide/Features/Features.html)
- [Role of Apple File System](https://support.apple.com/guide/security/role-of-apple-file-system-seca6147599e/web)
- [PostgreSQL 17 WAL](https://www.postgresql.org/docs/17/wal-intro.html)
- [PostgreSQL 17 WAL configuration](https://www.postgresql.org/docs/17/runtime-config-wal.html)
- [PostgreSQL Fsync Errors](https://wiki.postgresql.org/wiki/Fsync_Errors)
- [etcd persistent storage](https://etcd.io/docs/v3.6/learning/persistent-storage-files/)
