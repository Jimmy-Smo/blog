---
title: Java 測試分層：別讓每個測試都啟動 Spring
description: 用一個可運行的 Maven 示例分開單元測試與 HTTP 集成測試，再按失敗信號選擇普通 JUnit、Spring 測試切片或完整應用上下文。
date: 2026-11-06T21:02:19+08:00
updated: 2026-11-06
topic: engineering
tags:
  - java
  - spring-boot
status: versioned
draft: false
---

測一個金額計算方法，卻要先等 Spring 啟動、連接數據庫、初始化消息隊列。測試還沒執行斷言，就可能因為數據庫沒開而失敗。這樣的失敗告訴不了你金額算得對不對。

拆測試時，先問它需要證明什麼。計算規則只需要輸入和輸出；HTTP 客戶端需要真的收發請求；事務邊界則需要相應的數據庫和事務管理器。給每種問題配上足夠的環境，失敗才容易解釋。

本文示例固定使用 JDK 21、JUnit Jupiter 5.11.4、Surefire / Failsafe 3.5.4，Spring 部分對照 3.5.9 文檔，核驗日期為 2026-11-06。它們是示例基線，不代表最新版本。[完整示例](https://github.com/Jimmy-Smo/blog/tree/main/examples/backend-notes)與本文一起維護。

## 計算規則可以直接 new

金額用最小貨幣單位的整數表示，例如分。這個類沒有網絡和數據庫依賴：

```java
public final class PriceCalculator {
    public long total(long unitPrice, int quantity) {
        if (unitPrice < 0 || quantity < 0) {
            throw new IllegalArgumentException("price and quantity must be nonnegative");
        }
        return Math.multiplyExact(unitPrice, (long) quantity);
    }
}
```

直接實例化，就能測空購物車、正常數量、負值與溢出。下面是其中兩個測試，省略了包名和 import：

```java
class PriceCalculatorTest {
    private final PriceCalculator calculator = new PriceCalculator();

    @Test void totalsIntegerMinorUnits() {
        assertEquals(5997, calculator.total(1999, 3));
    }

    @Test void reportsOverflowInsteadOfWrapping() {
        assertThrows(ArithmeticException.class,
            () -> calculator.total(Long.MAX_VALUE, 2));
    }
}
```

`Math.multiplyExact` 會在超出 `long` 範圍時拋異常。測試把這個行為固定下來，避免溢出後悄悄得到另一個金額。這裡沒有 Bean 裝配、事務或序列化需要驗證，啟動 Spring 只會額外引入失敗原因。

如果計算必須依賴時間，可以把 `Clock` 傳進去；需要費率，就把費率或查詢費率的接口傳進去。先讓業務輸入顯式可控，再考慮要不要 Mock。把一個方法內部的每次調用都斷言一遍，往往會讓測試跟著重構一起碎掉。

## 用 Maven 階段把兩類反饋分開

示例把測試都放在 `src/test/java`，用類名區分：普通測試叫 `PriceCalculatorTest`，HTTP 集成測試叫 `QuoteServerIT`。

在沒有額外配置的情況下，Surefire 默認識別 `Test*`、`*Test`、`*Tests`、`*TestCase` 等模式；Failsafe 默認識別 `IT*`、`*IT`、`*ITCase`。這裡使用的 `*Test` 和 `*IT` 不重疊。已有項目如果改過 includes / excludes，就需要按實際配置重新核對。

Failsafe 還需要綁定到構建生命週期。在 `pom.xml` 的 `build/plugins` 中配置：

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-surefire-plugin</artifactId>
  <version>3.5.4</version>
</plugin>
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-failsafe-plugin</artifactId>
  <version>3.5.4</version>
  <executions>
    <execution>
      <goals>
        <goal>integration-test</goal>
        <goal>verify</goal>
      </goals>
    </execution>
  </executions>
</plugin>
```

這段配置只負責執行分工。JUnit 依賴、Java 編譯版本等仍然需要配置，完整 POM 見示例目錄。

```bash
cd examples/backend-notes
mvn clean test
mvn verify
```

第一條只走到 `test` 階段，第二條繼續走到集成測試及其結果校驗。`verify` 會再次執行前面的測試階段，並非只跑集成測試。

不要把 CI 命令停在 `mvn integration-test`。Failsafe 把測試失敗的最終檢查留給 `verify`，這樣 `post-integration-test` 階段還有機會清理環境。少了結果校驗，構建退出狀態可能無法表達集成測試是否失敗。[Maven 官方說明](https://maven.apache.org/surefire/maven-failsafe-plugin/usage.html)也建議調用 `verify`。

另外，`@Tag("integration")` 只是 JUnit 標籤。沒有配過濾規則時，它不會自動把測試挪給 Failsafe。

## 集成測試要真的經過那個集成點

示例的 `QuoteServerIT` 啟動本地 HTTP 服務和 WireMock，端口都由操作系統動態分配。請求經過自己的 `/quote` 接口，再訪問模擬上游 `/shipping-fee`，斷言正常響應、超時、上游錯誤和非法返回值。

它能驗證 HTTP 請求、狀態碼映射和關聯號傳遞，不能證明真實供應商接口可用，也沒有測數據庫事務。Mock 替代了哪一段，測試邊界就到哪一段為止。

實例資源在每個測試後關閉，測試自己創建數據，不依賴前一個測試留下的狀態。固定端口、共享文件和共享數據庫記錄，都可能讓「單獨跑能過」變成「一起跑隨機失敗」。先消除這些共享狀態，再開並行。

## Spring 測試也可以縮小範圍

落到 Spring Boot 項目，可以按需要驗證的行為選擇範圍：

| 要證明什麼 | 可以從哪裡開始 |
| --- | --- |
| 純計算、參數邊界、狀態轉移 | 普通 JUnit，直接實例化 |
| JSON 字段名、日期或枚舉的序列化 | `@JsonTest` |
| Controller 參數綁定、校驗、響應 | `@WebMvcTest`，補上需要的協作者 |
| JPA 映射與持久化行為 | `@DataJpaTest`，確認實際使用的數據庫 |
| 多個組件的完整裝配 | `@SpringBootTest` |

測試切片仍可能加載 Spring 上下文，只是範圍較小。`@SpringBootTest` 也不必然啟動真實 HTTP 端口，是否啟動取決於 `webEnvironment` 等配置。

對 MySQL 方言、鎖和事務隔離的判斷，要放到匹配的數據庫環境裡驗證。H2 跑通不能證明 MySQL 下的行為相同。切片縮小了應用範圍，不會替你消除數據庫差異。

## 示例實際檢查了什麼

示例目錄同時包含本文、[API 調試回歸](/blog/engineering/api-debugging-regression/)和 [Excel 圖片導入](/blog/engineering/excel-picture-import/)的代碼。

`mvn clean test` 執行金額計算和圖片索引的普通測試；`mvn verify` 還會執行四個 HTTP 集成測試和一個工作簿文件往返測試。後者實際讀寫 `.xlsx` 文件，也歸到集成測試，而不因為沒有網絡就算成純單測。報告分別位於 `target/surefire-reports` 和 `target/failsafe-reports`。查看報告中的測試類和數量，比只看最後一行 `BUILD SUCCESS` 更能確認自己到底測到了什麼。

這個示例不包含 Spring Boot 應用、真實數據庫或性能基準。Spring 部分講的是如何選擇測試範圍，相關注解需放回自己的應用與版本中驗證。

## 參考資料

- [Surefire 默認測試類匹配規則](https://maven.apache.org/surefire/maven-surefire-plugin/examples/inclusion-exclusion.html)
- [Failsafe 默認測試類匹配規則](https://maven.apache.org/surefire/maven-failsafe-plugin/examples/inclusion-exclusion.html)
- [Failsafe 生命週期與 verify](https://maven.apache.org/surefire/maven-failsafe-plugin/usage.html)
- [Spring Boot 3.5.9 測試文檔源碼](https://github.com/spring-projects/spring-boot/blob/v3.5.9/spring-boot-project/spring-boot-docs/src/docs/antora/modules/reference/pages/testing/spring-boot-applications.adoc)
