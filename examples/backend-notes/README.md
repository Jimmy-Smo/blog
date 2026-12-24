# 後端文章的最小示例

對應三篇文章：

- [Java 測試分層](https://jimmy42x.com/blog/engineering/java-test-layers/)
- [API 調試回歸](https://jimmy42x.com/blog/engineering/api-debugging-regression/)
- [Excel 圖片導入](https://jimmy42x.com/blog/engineering/excel-picture-import/)

固定基線：JDK 21、Maven 3.9.x、JUnit Jupiter 5.11.4、Surefire / Failsafe 3.5.4、WireMock 3.13.1、Apache POI 5.4.1。不是生產項目模板。

## 測試

```bash
mvn clean test
mvn verify
```

`test` 運行 8 個普通測試（金額 5 個、圖片索引規則 3 個）。`verify` 還運行 4 個 HTTP 集成測試和 1 個工作簿文件往返測試；測試使用動態端口，自動關閉服務。結果位於 `target/surefire-reports` 和 `target/failsafe-reports`。

圖片測試在臨時目錄生成小型工作簿，驗證複用圖片、橫向合併、空編碼、縱向合併和跨工作表歸屬。測試結束後自動清理，沒有提交圖片或工作簿二進制。

## 手工 API 調試

在此目錄執行。終端一：

```bash
mvn dependency:copy -Dartifact=org.wiremock:wiremock-standalone:3.13.1 -DoutputDirectory=target
java -jar target/wiremock-standalone-3.13.1.jar --port 8089 --bind-address 127.0.0.1
```

終端二：

```bash
mvn compile
UPSTREAM_URL=http://127.0.0.1:8089 PORT=8080 java -cp target/classes blog.QuoteServer
```

終端三（需要 curl、jq）：

```bash
bash api/smoke.sh
```

腳本切換成功、上游超時、上游 500 三種映射，並向自己的 `/quote` 發請求；核對狀態、響應 JSON 和關聯號。它會刪除本地 8089 端口模擬服務的現有映射，請使用專用實例。完成後在兩個服務終端按 Ctrl+C。

## 範圍

- `PriceCalculator`：整數金額的輸入、負數及溢出邊界，無 Spring。
- `QuoteServer`：本機 HTTP 轉發示例，無真實鑑權、數據庫、重試或完整追蹤。上游正文是整數運費，不是任意供應商 JSON。
- `PictureIndex`：小型固定模板 `.xlsx` 的浮動圖片索引。第一行為表頭，A 列為編碼，B 列為圖片；僅支持有單元格錨點的直接圖片對象。橫向合併歸一到左上角，縱向合併及分組繪圖拒絕。不是大文件流式導入器，也沒有實現業務行完整性校驗或文件上傳。
