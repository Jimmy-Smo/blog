---
title: MySQL 批量更新與去重：先選中，再回寫
description: 用 MySQL 8.0 窗口函數、臨時表和 JOIN 安全地做批量更新與去重，並控制誤改、長事務和 1093 錯誤
date: 2026-07-15
updated: 2026-08-28
topic: engineering
tags:
  - mysql
status: evergreen
draft: false
---

> 整理自 2025-06 至 2025-10 的數據治理記錄。示例使用中性表名，適用於 MySQL 8.0。

生產庫裡的批量更新，難點通常不在 SQL 能不能跑，而在更新範圍能不能提前看見，出了問題能不能停下來。我的習慣是先用只讀查詢算出目標主鍵，再核對數量和樣本，最後才回寫。

## 先把目標行固定下來

去重時最常見的規則是按業務鍵分組，保留最新一條，其餘記錄軟刪。`ROW_NUMBER()` 很適合表達這類排序，但不要一上來就把它塞進 `UPDATE`。

先創建臨時表，待處理的主鍵集合就不會在回寫過程中繼續變化：

```sql
CREATE TEMPORARY TABLE duplicate_ids (
  id BIGINT PRIMARY KEY
);

INSERT INTO duplicate_ids (id)
SELECT id
FROM (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY customer_id, address_type
      ORDER BY created_time DESC, id DESC
    ) AS rn
  FROM customer_address
  WHERE is_deleted = 0
) AS ranked
WHERE rn > 1;
```

回寫前先看總數和樣本，確認分組鍵、排序方向與保護條件都符合預期：

```sql
SELECT COUNT(*) FROM duplicate_ids;

SELECT a.*
FROM customer_address AS a
JOIN duplicate_ids AS d ON d.id = a.id
ORDER BY a.customer_id, a.address_type, a.created_time DESC
LIMIT 100;
```

確認後再開事務。影響行數不對時，在 `COMMIT` 前回滾：

```sql
START TRANSACTION;

UPDATE customer_address AS a
JOIN duplicate_ids AS d ON d.id = a.id
SET
  a.is_deleted = 1,
  a.revised_time = NOW()
WHERE a.is_deleted = 0;

SELECT ROW_COUNT();

-- 核對影響行數後，只執行其中一條：
-- COMMIT;
-- ROLLBACK;
```

臨時表不會跟著事務回滾，但其中只保存待處理主鍵，不影響業務數據。數據量很大時，可以改用帶任務編號的中間表，按主鍵區間分批迴寫，避免一次事務鎖住太多記錄。

## 1093 錯誤到底限制了什麼

MySQL 會拒絕一部分「更新目標表，同時又從同一張表的子查詢讀取」的寫法，常見報錯是：

```text
You can't specify target table 'customer_address' for update in FROM clause
```

可行的關鍵是讓子查詢先物化。上面的臨時表最直觀，也最方便審計。如果只想寫一條語句，可以保留兩層派生表：

```sql
UPDATE customer_address AS a
JOIN (
  SELECT id
  FROM (
    SELECT
      id,
      ROW_NUMBER() OVER (
        PARTITION BY customer_id, address_type
        ORDER BY created_time DESC, id DESC
      ) AS rn
    FROM customer_address
    WHERE is_deleted = 0
  ) AS ranked
  WHERE rn > 1
) AS duplicates ON duplicates.id = a.id
SET
  a.is_deleted = 1,
  a.revised_time = NOW()
WHERE a.is_deleted = 0;
```

窗口函數所在的派生表不能被合併，MySQL 會先算出結果再更新目標表。如果以後把窗口函數改成普通查詢，需要重新看執行計劃；優化器一旦把派生表合併回去，就要使用臨時表，或按官方文檔加 `NO_MERGE` 提示。

## 差集查詢要先說清楚語義

「左表有、右表沒有」可以用 `LEFT JOIN`：

```sql
SELECT i.id
FROM item AS i
LEFT JOIN sync_task AS t ON t.item_id = i.id
WHERE i.is_deleted = 0
  AND t.id IS NULL;
```

如果一條業務記錄可能對應多次任務，「沒有任務」和「有任務但從未成功」不是同一件事。要找尚未成功同步的記錄，用 `NOT EXISTS` 更準確：

```sql
SELECT i.id
FROM item AS i
WHERE i.is_deleted = 0
  AND NOT EXISTS (
    SELECT 1
    FROM sync_task AS t
    WHERE t.item_id = i.id
      AND t.status = 'SUCCESS'
  );
```

這樣即使同一條記錄同時有失敗和成功任務，也不會因為失敗行被誤選中。

## 回寫前的幾道保護

- 默認軟刪，並同步更新操作人與更新時間等審計字段。
- 把不可修改的狀態直接寫進 SQL，比如用 `NOT EXISTS` 排除已發佈或已推送的記錄。
- 對關聯鍵和過濾列執行 `EXPLAIN`，確認沒有因為缺索引掃描整張大表。
- 大批量更新按主鍵區間拆開，每批提交後記錄範圍和影響行數。
- 先備份要修改的字段與主鍵。修復 SQL 也要準備對應的回滾 SQL。

應用代碼裡的值一律用預編譯參數。MyBatis 的普通值使用 `#{}`，`${}` 只留給無法預編譯的標識符，並在進入 SQL 前做白名單校驗。

## 什麼時候不要直接執行

窗口函數要求 MySQL 8.0 及以上版本。MySQL 5.7 需要改用自連接、變量或中間表，並單獨驗證排序穩定性。

線上表缺少合適索引、預計更新量很大、當前有長事務，或者保護條件還沒有對應的只讀查詢時，都不適合直接回寫。先把目標主鍵導出來，比在一條複雜 SQL 裡同時完成篩選和修改更容易檢查。

## 參考資料

- [MySQL 8.0：子查詢限制與 1093 處理](https://dev.mysql.com/doc/refman/8.0/en/subquery-restrictions.html)
- [MySQL 8.0：窗口函數](https://dev.mysql.com/doc/refman/8.0/en/window-functions.html)
- [MySQL 8.0：事務語句](https://dev.mysql.com/doc/refman/8.0/en/commit.html)
