---
title: Kotlin + Spring Boot 後端工程實踐清單
description: Kotlin 寫 Spring Boot 業務代碼的高頻陷阱與既定做法：校驗註解、可見性、ORM 空值、分佈式鎖與配置外部化
date: 2026-07-15
updated: 2026-11-06
topic: engineering
tags:
  - java
  - kotlin
  - spring-boot
status: versioned
draft: false
---

> 整理自 2025-06 至 2025-10 在 Kotlin 2.0 + JDK 21 + Spring Boot 3 + MyBatis Plus 3.5.9 項目中的實戰筆記。

Kotlin 寫 Spring Boot 業務代碼，同一批問題會反覆出現：校驗註解不生效、可見性報錯、懶加載異常、鎖與重試組合不當、配置類與配置中心打架。這篇把已驗證的做法按主題彙總成清單。

## Kotlin 2.0 中顯式指定校驗註解的位置

Kotlin 主構造器中的屬性可能對應構造參數、字段和 getter。在本文的 Kotlin 2.0 基線下，適用多個位置的校驗註解可能優先落到構造參數，常規 Bean 屬性校驗就讀不到它。這裡顯式用 `@field:` 把約束放到字段上；選擇 getter 校驗時也可以用 `@get:`，不是所有場景都只能選字段：

```kotlin
data class Req(
  @field:NotNull
  @field:DecimalMin("0", inclusive = false)
  val price: BigDecimal?
)
```

Kotlin 2.2 引入了新的註解默認目標規則，具體行為還受編譯器選項影響。升級時應重新檢查字節碼或校驗結果，不能把 Kotlin 2.0 的默認行為套到所有版本。

兩點補充：`@DecimalMin` 本身不拒絕空值，需要拒絕空值時再與 `@NotNull` 聯用；註解的位置也不能代替 Controller 入口啟用校驗。啟用 Jackson Kotlin 模塊、按主構造器反序列化時，非空引用字段缺失可能先在反序列化階段報錯，要把這類錯誤與 Bean Validation 的失敗分開處理。

## 事務與重試經不起類內自調用

在 Spring 默認的代理模式下，同一個對象通過 `this` 調用自身方法，會繞過代理，`@Transactional` 和 Spring Retry 的 `@Retryable` 攔截就不會執行。私有方法也不能靠代理攔截。通常把需要攔截的方法拆到另一個 Bean，再通過注入的代理調用；僅僅抽出一個接口、仍然在對象內部調用，並不能解決問題。編程式的事務或 `RetryTemplate` 則是另一種顯式控制方式。

## state 與 status 分開用

下面是項目裡的命名約定，不是兩個英文單詞的強制定義：`state` 是內部狀態機快照，細粒度、頻繁變更；`status` 是對外階段標識（`PENDING/RUNNING/SUCCESS/FAILED`），穩定、可追蹤。對外接口暴露 `status`，內部流轉用 `state`，兩者不要混用一個字段。

## MyBatis Plus 的使用約定

- 流式 API：`ktQuery().eq()` / `.in()` 統一風格；`last("limit 1")` 謹慎使用。
- 佔位符只用 `#{}`（預編譯，防注入）；`${}` 僅限動態表名等無法預編譯的場景，並需白名單校驗。
- Repository 返回約定：單條返回 `Entity?`，多條返回 `List<Entity>`（空集合而非 null）。
- 局部字段更新集中到項目自己的更新方法中，隔離寫路徑並維護審計字段。舊筆記裡的 `updateEntity` 是項目封裝，不是可以直接照抄的 MyBatis Plus 通用 API。
- MyBatis Plus 的 `Page.optimizeCountSql` 與 `optimizeJoinOfCountSql` 默認開啟，後者可能移除不參與 WHERE 條件的 LEFT JOIN。複雜 SQL 要檢查生成的 count SQL 和總數，不能只看數據查詢的 explain。

## 先定義拿鎖失敗算什麼，再寫重試

舊示意代碼只寫了 `if (lock.tryLock(...))`。返回 `false` 時沒有失敗分支，回調就正常結束了；`RetryTemplate` 不會因為「沒有執行到業務」自動再試。

如果約定鎖競爭可以重試，需要把它表達成明確異常，並只把這類異常放進重試策略。下面把鎖操作抽成回調，完整實現與可執行檢查放在 [示例目錄](https://github.com/Jimmy-Smo/blog/tree/main/examples/kotlin-retry-lock)：

```kotlin
class LockBusyException : RuntimeException("lock busy")

val retry = RetryTemplate.builder()
    .maxAttempts(3)
    .fixedBackoff(10)
    .retryOn(LockBusyException::class.java)
    .build()

fun <T> retryWithLock(
    retry: RetryTemplate,
    tryAcquire: () -> Boolean,
    release: () -> Unit,
    action: () -> T
): T = retry.execute<T, Exception> {
    val acquired = try {
        tryAcquire()
    } catch (e: InterruptedException) {
        Thread.currentThread().interrupt()
        throw e
    }
    if (!acquired) throw LockBusyException()
    try {
        action()
    } finally {
        release()
    }
}
```

`maxAttempts(3)` 包含第一次嘗試。參數只是為了讓示例快速結束，不是線上推薦值。拿不到鎖時不解鎖；拿到鎖後，無論業務成功還是拋錯都進入釋放分支。中斷恢復線程標記並向外傳播，不當作鎖競爭繼續嘗試。業務異常也不會被這個僅重試 `LockBusyException` 的策略無差別重試；該異常類型應留給拿鎖失敗使用。

接 Redisson 時，可以把 `tryAcquire` 適配到 `lock.tryLock(waitTime, leaseTime, unit)`，把 `release` 適配到 `lock.unlock()`，業務回調中先做持久化冪等檢查。示例的檢查使用鎖替身，驗證的是重試與釋放分支，沒有驗證 Redis 網絡故障、互斥性或租期行為。

還要分清兩個時間：`waitTime` 是等待獲取鎖的上限，`leaseTime` 是拿到鎖之後的租期。指定租期後不能指望看門狗替你無限續期；業務超過租期時，互斥保護可能已經失效，後續解鎖也可能報錯。舊記錄裡「從 3s 調到 10s 後改善」沒有明確區分這兩個參數，不能據此推導應該統一調大哪個值。應分別測鎖等待和持鎖耗時，再決定重試、租期與續期方案。

MQ 消費側的 Redis 鎖只能減少併發重複處理，不能代替持久化冪等記錄。業務寫入成功但 ack 前崩潰，消息仍可能再次投遞。應用內重試和 MQ 重新投遞還可能疊加，需要一起限制總嘗試次數和耗時。

## 高頻報錯速查

公共 API 簽名不要暴露 `internal` 類型，`exposed outside its defined visibility scope` 這類報錯統一可見性即可解決。其餘高頻報錯對錶：

| 現象 | 原因與修復 |
|------|-----------|
| 校驗註解不生效 | 缺 `@field:` 前綴 |
| `exposed outside its defined visibility scope` | public 簽名引用了 `internal` 類型，統一可見性 |
| Jimmer `UnloadedException` | 懶加載字段未取，用 Fetcher/Join 預取或顯式選擇字段 |
| `ReadOnlyBufferException` | `ByteBuffer.array()` 只對 `hasArray()` 的可寫緩衝有效；只讀緩衝可用 `duplicate().get(dst)` 讀出剩餘字節；`duplicate()` 仍保留只讀屬性，不能讓 `array()` 變得可用 |
| 枚舉反序列化失敗 | 兩端枚舉同名同值，或以 code 傳輸 + 本地映射；新增枚舉值注意兼容 |

## 配置外部化

- 先確認參數有沒有通過 `@ConfigurationProperties`、`@Value` 或其他機制讀取配置。外部配置不能自動覆蓋一個在自定義工廠方法裡寫死的值。Nacos 與本地配置的優先級還取決於接入版本和加載方式，應核對實際 PropertySource 與最終綁定值；不要僅因存在 `@Configuration` 就刪除配置類。
- `Duration` 字段在 YAML 中寫 `500ms` / `30s` / `5m` 或 ISO-8601 `PT30S`，本文采用 `500ms` 表達半秒，ISO 格式也可寫 `PT0.5S`。本次用 Spring Boot 3.5.9 的 `DurationStyle` 檢查，`0.5s` 被拒絕，`500ms` 與 `PT0.5S` 均得到半秒；不要據此推斷其他綁定器也使用相同規則。
- RabbitMQ 監聽參數可以集中到外部配置，但要確認實際使用的容器工廠是否綁定這些屬性。自定義工廠裡手動設置的參數，不會僅因 YAML 寫了同名屬性就被替換。
- 名稱裡使用短橫線是項目約定。排查 Gateway 時，要區分路由 ID、服務發現名與目標 URI 的 host，不能把某個環節的下劃線問題推廣成所有名稱都不支持。

## 適用範圍

版本基線為 Kotlin 2.0、JDK 21、Spring Boot 3.x、MyBatis Plus 3.5.9、Redisson 3.x（舊記錄來自 2025 年下半年）。本次於 2026-11-06 對照官方文檔修正機制說明；重試分支另以 Kotlin 2.0.21、Spring Retry 2.0.12 做本地檢查。Jimmer 相關條目僅適用於使用 Jimmer ORM 的模塊；`OptimizeCountSql` 在極端 SQL（含 DISTINCT、GROUP BY 的計數）與特定方言下需單獨驗證。

## 參考資料

- [Kotlin use-site targets](https://kotlinlang.org/docs/annotations.html#annotation-use-site-targets)
- [MyBatis Plus 分頁插件](https://baomidou.com/plugins/pagination/)
- [Redisson 分佈式鎖與同步器文檔](https://redisson.pro/docs/data-and-services/locks-and-synchronizers/)
- [Spring Boot 外部化配置](https://docs.spring.io/spring-boot/reference/features/external-config.html)

- [Spring Retry：RetryTemplate 與重試策略](https://github.com/spring-attic/spring-retry#using-retrytemplate)
- [Kotlin 2.2 註解默認目標規則](https://kotlinlang.org/docs/whatsnew22.html#new-defaulting-rules-for-use-site-annotation-targets)
- [Spring 代理機制與自調用](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
