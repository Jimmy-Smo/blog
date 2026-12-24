---
title: Gradle 8.x 構建實踐：Wrapper、Daemon 與緩存排錯
description: 固定 Gradle 版本和下載來源，理清 Daemon 的 JVM 選擇，並用可恢復的方式處理依賴與緩存問題
date: 2026-07-15
updated: 2026-08-28
topic: engineering
tags:
  - gradle
status: versioned
draft: false
---

> 整理自 2025-06 至 2025-10 的構建記錄，實際環境為 Gradle 8.9 至 8.14。Gradle 9 的行為應以對應版本文檔為準。

Gradle 構建出問題時，我通常先確認三件事：項目到底用了哪個 Gradle、Daemon 跑在哪個 JDK 上、依賴是沒下載到還是緩存狀態不對。順著這三條線查，比一上來清空整個 `~/.gradle` 更容易找到原因。

## 項目版本只認 Wrapper

項目裡的 `gradlew`、`gradlew.bat`、`gradle-wrapper.jar` 和 `gradle-wrapper.properties` 應一起提交。開發機和 CI 都運行 `./gradlew`，本機單獨安裝的 Gradle 版本不參與項目構建。

升級版本時優先運行 Wrapper 任務：

```bash
./gradlew wrapper --gradle-version 8.14.3 --distribution-type bin
./gradlew wrapper
./gradlew --version
```

第二次執行會更新 Wrapper 腳本和 JAR。`bin` 只包含運行構建需要的文件，下載和 CI 緩存都更小；確實需要離線查看 Gradle 源碼和文檔時再用 `all`。

IDE 裡也要選擇項目 Wrapper，並讓 Gradle JVM 與團隊約定一致。否則終端能構建、IDE 同步失敗，最後查到的往往只是兩邊用了不同的 JDK 或 Gradle。

## 下載源要能驗證

默認發行包來自 `services.gradle.org`。網絡條件不穩定時，可以把發行包放進公司內網的製品庫，再通過 Wrapper 任務寫入完整地址：

```bash
./gradlew wrapper \
  --gradle-distribution-url https://<company-artifact-host>/gradle-8.14.3-bin.zip \
  --gradle-distribution-sha256-sum <sha256>
```

公開鏡像的目錄結構、同步進度和維護狀態都可能變化，不適合把某個鏡像地址當作長期結論。無論用官方地址還是內部代理，都應固定版本，並用官方校驗值或內部發布流程生成的 SHA-256 校驗發行包。

依賴倉庫和插件倉庫也要統一。公司有 Nexus 或其他製品代理時，把入口放在 `settings.gradle.kts`，憑據從環境變量或 Gradle 用戶級配置讀取，不寫進倉庫。

## Single-use Daemon 不一定是故障

構建裡出現下面這句，表示 Gradle 為當前構建啟動了一個用完即停的 Daemon：

```text
To honour the JVM settings for this build a single-use Daemon process will be forked.
```

常見原因是啟動 Wrapper 的客戶端 JVM 與構建要求的 JVM 參數不兼容。排查時對照這些位置：

- `JAVA_HOME` 與終端裡的 `java -version`
- IDE 設置的 Gradle JVM
- `gradle.properties` 中的 `org.gradle.jvmargs`
- 項目使用的 Java toolchain

Gradle 只會複用 Java home、版本和 JVM 參數都兼容的 Daemon。多個位置各配一套 JDK，通常會多起幾個進程，也會讓 IDE 和命令行表現不一致。

```bash
./gradlew --status
./gradlew --stop
./gradlew help --no-daemon --stacktrace
```

`--stop` 適合在排查異常狀態時重啟 Daemon，`--no-daemon` 適合做對照，不建議因為一次故障長期關閉 Daemon。

## 緩存先刷新，不要整庫刪除

Gradle 會定期清理沒有繼續使用的版本緩存、下載文件和 Daemon 日誌。磁盤增長不等於必須手動刪除整個 `~/.gradle/caches`。

依賴解析異常時，可以按下面的順序處理：

1. 先看 `--stacktrace`，確認是網絡、倉庫元數據、校驗失敗還是插件兼容問題。
2. 停掉當前版本的 Daemon，再用 `--refresh-dependencies` 重新校驗依賴緩存。
3. 只處理報錯指向的項目緩存、版本目錄或 Wrapper 發行包目錄，移動到備份位置後再重試。
4. 構建恢復後再刪除備份，避免一次清理讓所有項目重新下載依賴。

```bash
./gradlew --stop
./gradlew build --refresh-dependencies --stacktrace
```

CI 上更不應該把全量清緩存當成固定步驟。緩存沒有跨不可信分支共享、緩存鍵包含 Wrapper 和依賴定義、構建能夠在無緩存環境重跑，通常就夠了。

## 升級後先分清是誰不兼容

跨小版本升級後出現 `InvalidUserCodeException` 或棄用警告，不要先把插件從 `settings.gradle.kts` 挪到其他位置碰碰運氣。先用 `--warning-mode all` 找到觸發位置，再檢查插件是否支持目標 Gradle 版本。

```bash
./gradlew build --warning-mode all --stacktrace
```

如果報錯來自第三方插件，優先升級插件或回退 Gradle。臨時改放置位置只能算繞過，需要在文章、提交說明或問題記錄裡寫清適用版本，避免後來的人把它當成固定配置。

## 幾個常用入口

```bash
./gradlew dependencies --configuration runtimeClasspath
./gradlew dependencyInsight --dependency <name> --configuration runtimeClasspath
./gradlew build --offline
./gradlew properties
```

`--offline` 只適合緩存已經準備好的環境。它能區分「構建邏輯有問題」和「當前網絡或倉庫不可用」，不能替代正常的依賴解析。

## 適用範圍

本文以 Gradle 8.9 至 8.14 為基線。Gradle 9 調整了 Wrapper 版本格式、Daemon JVM 與部分棄用行為，升級時應按目標版本重新跑完整構建與測試。

第三方插件、公司倉庫和 IDE 都可能改變最終行為。文章裡的順序適合作為排查入口，具體結論仍要以當前項目的 Wrapper、構建日誌和依賴來源為準。

## 參考資料

- [Gradle 8.14.3 Wrapper](https://docs.gradle.org/8.14.3/userguide/gradle_wrapper.html)
- [Gradle 8.14.3 Daemon](https://docs.gradle.org/8.14.3/userguide/gradle_daemon.html)
- [Gradle 8.14.3 目錄與緩存](https://docs.gradle.org/8.14.3/userguide/directory_layout.html)
- [Gradle 8 升級指南](https://docs.gradle.org/8.14.3/userguide/upgrading_version_8.html)
