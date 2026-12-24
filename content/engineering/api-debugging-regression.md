---
title: API 調試：從調通一次，到留下可重複的回歸
description: 用本地報價接口和 WireMock 跑通請求、關聯號、上游超時與錯誤映射，把臨時 curl 請求變成能反覆執行的故障回歸。
date: 2026-11-06T21:02:19+08:00
updated: 2026-11-06
topic: engineering
tags:
  - java
  - delivery
status: versioned
draft: false
---

接口調通後，只留下一張成功截圖，下次換環境、改鑑權或調整超時，還得重新拼請求。截圖裡的結果沒法再執行，也看不出當時請求經過了哪些依賴。

一次調試至少可以留下三樣東西：可重放的請求、必要的響應斷言，以及能穩定製造失敗的上游替身。正常響應只能證明一條路通了，超時和錯誤響應才能檢查失敗之後怎麼收場。

本文用一個本地報價示例串起這三樣東西。示例固定使用 JDK 21、WireMock 3.13.1，核驗日期為 2026-11-06。[代碼與請求腳本](https://github.com/Jimmy-Smo/blog/tree/main/examples/backend-notes)隨文章提供，不依賴真實業務系統。

## 先寫清楚一條請求經過誰

示例的調用關係只有兩跳：

```text
curl → 本地報價接口 /quote → WireMock /shipping-fee
```

上游成功時返回整數 `1299`，表示最小貨幣單位下的運費。本地接口把它包裝成 `{"shippingFee":1299}`。本地接口訪問上游的請求超時設為 300ms，固定返回規則如下：

| 上游行為 | 本地 HTTP 狀態 | 本地響應 |
| --- | --- | --- |
| 200，正文是非負整數 | 200 | `{"shippingFee":1299}` |
| 響應延遲超過請求超時 | 504 | `{"code":"UPSTREAM_TIMEOUT"}` |
| 非 200，或正文無法解析 | 502 | `{"code":"UPSTREAM_ERROR"}` |

這裡的狀態碼和錯誤碼是示例自己的約定。它沒有重試、鑑權、緩存和完整的業務校驗，目的是把一次失敗的傳遞過程看清楚。

## 把臨時請求留成文件

進入示例目錄後，先在一個終端啟動模擬上游：

```bash
cd examples/backend-notes
mvn dependency:copy -Dartifact=org.wiremock:wiremock-standalone:3.13.1 \
  -DoutputDirectory=target
java -jar target/wiremock-standalone-3.13.1.jar \
  --port 8089 --bind-address 127.0.0.1
```

另一個終端編譯並啟動本地接口：

```bash
cd examples/backend-notes
mvn compile
UPSTREAM_URL=http://127.0.0.1:8089 PORT=8080 \
  java -cp target/classes blog.QuoteServer
```

兩個服務都只監聽本機。WireMock 的管理端點用於改寫模擬響應，不能直接當成對外服務開放。

先給上游註冊一條正常響應：

```bash
curl --fail-with-body -sS -X POST http://127.0.0.1:8089/__admin/mappings \
  -H 'Content-Type: application/json' \
  --data-binary @api/success.json
```

`api/success.json` 的完整內容是：

```json
{
  "request": { "method": "GET", "urlPath": "/shipping-fee" },
  "response": {
    "status": 200,
    "headers": { "Content-Type": "text/plain" },
    "body": "1299"
  }
}
```

再請求自己的服務：

```bash
curl --fail-with-body -sS --max-time 5 \
  -H 'X-Request-Id: debug-001' http://127.0.0.1:8080/quote
```

`--data-binary @文件` 把請求體從命令歷史裡獨立出來，方便評審和複用。真實項目裡的 token、Cookie 和租戶信息放到本地環境配置中，請求樣例用虛構數據；分享請求時也要檢查 URL 參數和響應內容。

換成 Bruno、Postman 或 IntelliJ HTTP Client，請求仍應保留同樣的信息：環境入口、方法、路徑、頭和正文。工具可以換，能再次執行的請求才是留下來的東西。

## 用關聯號對上兩跳證據

示例接收 `X-Request-Id`，返回給調用方，並繼續傳到上游；發生上游超時或錯誤時，本地日誌也打印這個編號。可以拿 `debug-001` 對照自己的響應頭、本地日誌和 WireMock 請求記錄。

這只是演示關聯號，不是完整鏈路追蹤。真實系統裡如果已經使用 W3C Trace Context 或 OpenTelemetry，應沿用現有傳播機制，不要再造一套互不相認的編號。

如果 WireMock 沒有收到請求，檢查本地服務的上游地址和連接錯誤；如果它收到了請求，就繼續比對路徑、請求頭與命中的映射。先確認請求走到了哪裡，再判斷是請求構造、連接、解析還是業務規則出了問題。

## 故意讓上游慢下來

WireMock 支持給響應設置 `fixedDelayMilliseconds`。示例的超時映射只比正常映射多了一項：

```json
{
  "request": { "method": "GET", "urlPath": "/shipping-fee" },
  "response": {
    "status": 200,
    "body": "1299",
    "fixedDelayMilliseconds": 1500
  }
}
```

換場景之前，先刪除前一個映射。否則相同路徑存在多條規則時，還要額外解釋優先級和匹配順序。

```bash
curl --fail-with-body -sS -X DELETE http://127.0.0.1:8089/__admin/mappings
curl --fail-with-body -sS -X POST http://127.0.0.1:8089/__admin/mappings \
  -H 'Content-Type: application/json' \
  --data-binary @api/timeout.json
```

此時請求 `/quote`，預期收到 504 和 `UPSTREAM_TIMEOUT`。調用方的 `curl --max-time` 留了 5 秒，長於本地訪問上游的 300ms 超時，便於觀察服務自己的錯誤映射。若客戶端先超時，你看到的就只是客戶端中斷，無法據此判斷服務最終返回了什麼。

這個例子沒有精確計時斷言。調度、連接建立和測試機器負載都會影響耗時，斷言「必須在第 300ms 返回」容易造成無意義的波動。這裡檢查的是故障結果是否符合約定。

## 把斷言也保存下來

完整的 `api/smoke.sh` 會依次安裝正常、超時和上游 500 三種映射。每次都請求自己的 `/quote`，核對 HTTP 狀態、JSON 內容和響應關聯號；失敗即返回非零退出碼。

```bash
bash api/smoke.sh
```

這一步與直接請求 WireMock 有區別。WireMock 返回 500，只能證明模擬規則生效；自己的接口按約定返回 502，才驗證到應用的錯誤處理。

進一步的 `QuoteServerIT` 會在測試進程裡啟動應用和模擬上游，使用動態端口，還覆蓋非法運費正文以及關聯號向上遊傳遞。它可以通過 `mvn verify` 自動執行，避免 CI 依賴手工常駐的兩個終端。測試分工見 [Java 測試分層](/blog/engineering/java-test-layers/)。

仍然需要單獨驗證真實上游的鑑權、證書、接口契約和限流行為。Mock 固定住的是已知場景，不能證明對方一直按這個樣子工作。

## 參考資料

- [WireMock 獨立進程運行方式](https://wiremock.org/docs/standalone/java-jar/)
- [WireMock 註冊和管理映射](https://wiremock.org/docs/stubbing/)
- [WireMock 延遲與故障模擬](https://wiremock.org/docs/simulating-faults/)
- [WireMock 請求驗證](https://wiremock.org/docs/verifying/)
