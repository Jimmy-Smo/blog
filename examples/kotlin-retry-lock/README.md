# 拿鎖失敗如何觸發 Spring Retry

對應 [Kotlin + Spring Boot 工程實踐清單](https://jimmy42x.com/blog/java/kotlin-spring-engineering-notes/)。

基線：JDK 21、Kotlin CLI 2.0.21、Spring Retry 2.0.13、Spring Core 6.2.19、Maven 3.9.x。此目錄用 Maven 解析依賴，用 Kotlin CLI 編譯檢查程序；不是 Spring Boot 工程模板。

```bash
bash verify.sh
```

可以在末尾傳 Maven 參數，例如 `bash verify.sh -Dmaven.repo.local=/tmp/retry-demo-repository`。

五組檢查：舊代碼正常返回只執行一次；第三次拿鎖成功才執行業務；重試耗盡不解鎖；業務異常原樣傳播並釋放鎖；中斷不重試且恢復線程標記。

鎖由回調替身提供，只驗證 RetryTemplate、失敗分支和釋放次數。沒有啟動 Redis，沒有驗證 Redisson 的鎖互斥、看門狗或租期，也沒有模擬解鎖自身失敗。接真實鎖時必須分別驗證這些行為，並用持久化機制保證業務冪等。
