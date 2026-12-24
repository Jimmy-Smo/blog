---
title: MySQL 到 Elasticsearch 的同步鏈路設計：CDC、消息契約與回放
description: 設計並運維 DTS→RocketMQ→ES 數據同步鏈路，覆蓋方案選型、消息契約、冪等重試、回放補數與可觀測性
date: 2026-07-15
updated: 2026-08-29
topic: engineering
tags:
  - elasticsearch
  - mq
status: evergreen
draft: false
---

> 整理自 2025-07 至 2025-09 的項目實戰筆記（條碼/商品分頁查詢接入 ES 的完整鏈路）。

業務分頁列表查詢慢（多表 JOIN、大表模糊查詢），需要把 MySQL 數據實時同步到 Elasticsearch 承接檢索流量。設計這條鏈路時要回答四個問題：架構上經 MQ 中轉還是直寫、消息怎麼定義才能長期演進、丟數據寫失敗需要補數時怎麼辦、鏈路健康怎麼度量。

## 為什麼中間多一跳 MQ

CDC（Change Data Capture）基於數據庫 binlog/redo 日誌捕獲數據變更，不需要修改業務寫入路徑。它仍然依賴日誌配置、讀取權限、網絡和同步資源。相比業務代碼雙寫，CDC 能覆蓋所有進入數據庫並寫入日誌的變更，也不把同步邏輯塞進業務事務。

變更捕獲之後怎麼落到 ES，我選的是 **DTS（CDC）→ RocketMQ → ES Sink Consumer**：MQ 中轉帶來削峰（批量導入、刷數時變更洪峰由 MQ 緩衝，保護 ES）、多方消費（不同 ConsumerGroup 各自獨立消費同一份變更流）和回放（按時間窗或 offset 重置位點即可補數，無需重新全量），代價是多一跳的運維複雜度。`DTS SDK → ES` 直寫實現更簡單，但容錯和擴展性弱。

## 消息契約固定字段並版本化

消息契約固定字段為 `eventType / bizId / op / ts / traceId / payload`，並做版本化、保持向後兼容。下游消費方越多，契約越不能隨手改。

## 冪等寫入配指數退避與 DLQ

CDC 消息可能重複投遞，ES 寫入以文檔主鍵做 upsert，需要處理順序時再配外部版本號。「至少一次投遞 + 冪等寫」可以消除大部分重複寫影響，但不等於端到端的恰好一次，亂序、版本衝突和寫入後的其他副作用仍要單獨處理。寫入穩態參數：批量寫入（bulk）+ 控制批量大小與刷新間隔；失敗走指數退避（1s → 2s → 4s …，設上限與超時兜底）；重試耗盡進 DLQ（死信隊列），配失敗日誌表便於重試與審計。

鏈路健康至少要看 TPS、消費堆積、失敗率和 ES 寫入耗時，再加一張同步失敗日誌表。需要核對業務時效時，還要記錄源庫變更時間與 ES 可查詢時間的差值。

## 初始化與回放：快照全量 + 增量追趕

數據初始化用快照全量 + 增量追趕：全量階段控制批量大小 / 併發 / refresh 策略（可臨時調大 refresh_interval），增量階段依賴 CDC 追平，追上後切讀。事後補數可以按時間窗或 offset 回放，前提是目標消息仍在保留期內：

```text
定位時間窗 → 生成 offset/游標 → 冪等寫 ES（主鍵或外部版本號）→ 核對指標/報表
```

一條完整鏈路包括 DTS 建鏈、ES 索引與 mapping/ILM、Sink Consumer、SearchService 抽象、回放補數和測試。當時項目按 5、7、10 天三檔評估，最後選擇了 **10 天**，歷史兼容與聯調佔用的時間最多。

## 索引生命週期提前規劃

ILM（Index Lifecycle Management）的熱/溫/冷分層與滾動索引策略，控制存儲成本、穩定寫入性能，索引設計階段就要規劃，不要等數據量上來再補。

## Topic 與 ConsumerGroup 規範

- Topic 命名：`<env>_<domain>_<entity>_<event>_topic`（團隊約定統一用下劃線）。
- **一組一責**：同組內實例負載均衡；不同職責拆不同 group，避免位點與冪等互相影響。一個 group 技術上可訂閱多個 topic，但按職責拆分更清晰。
- group 以消費者職責命名，不復用。

## 已踩的坑

- 寫放大：單條記錄高頻變更會放大 ES 寫入，預研**窗口聚合**（合併短時間內同一主鍵的多次變更）。
- 分佈式鎖超時過短（3s）在高併發下獲取失敗率高，調整到 10s 後改善。鎖租期要按業務耗時定。

## 適用範圍

方案針對 MySQL + RocketMQ + Elasticsearch 組合；換成 Kafka/OpenSearch 思路一致，參數語義有差異。「DTS」 指雲廠商數據傳輸服務（筆記場景為阿里雲），自建可用 Canal/Debezium 替代，回放能力取決於所選組件。窗口聚合會引入秒級延遲，對實時性要求極高的場景需權衡。

## 參考資料

- 項目內聯調與壓測記錄（2025-08，內部，已脫敏）
- [RocketMQ 消費冪等最佳實踐](https://rocketmq.apache.org/docs/bestPractice/01bestpractice/)
- [Elasticsearch ILM 官方文檔](https://www.elastic.co/guide/en/elasticsearch/reference/current/index-lifecycle-management.html)
