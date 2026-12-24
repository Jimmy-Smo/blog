---
title: JVM OOM 排查：Metaspace 洩漏定位與 K8s 環境 HeapDump 採集
description: 在 Kubernetes 部署的 Java 服務上完成 OOM 取證與根因定位，覆蓋 Metaspace 洩漏和堆內存 dump 採集 SOP
date: 2026-07-15
updated: 2026-07-15
topic: engineering
tags:
  - jvm
  - kubernetes
status: evergreen
draft: false
---

> 整理自 2025-07 至 2025-10 的生產排障筆記。

## 問題

K8s 上的 Java 服務出現兩類內存問題：

1. `OutOfMemoryError: Metaspace`，調大參數只能止血，需要定位誰在洩漏類；
2. 堆 OOM 後容器被重啟，現場丟失，需要保證 dump 文件能落盤並被取走。

前置知識：JVM 內存分區（堆 / Metaspace）、K8s Volume 基本概念。

## 核心結論

- **Metaspace OOM 的根因幾乎都是 ClassLoader 洩漏**（動態生成類、熱加載、反射代理未釋放）；調大 `MaxMetaspaceSize` 只是應急。
- **K8s 上 HeapDump 三要素**：OOM 時自動 dump 的 JVM 參數 + **可寫掛載**（emptyDir/PVC）+ 告警聯動"收集→下載→分析"的流程。
- 排查入口命令：`jps -lv` 看進程與啟動參數，`jcmd` 系列看類加載統計。

## 原理

### Metaspace 為什麼會洩漏

Metaspace 存放類元數據，隨 ClassLoader 生命週期釋放。只要 ClassLoader 被引用鏈持有（緩存、靜態字段、線程上下文），它加載的所有類的元數據都無法回收。高發場景：

- 框架**動態生成類**（CGLIB 代理、Groovy 腳本、表達式引擎）且無緩存上限；
- **熱部署/熱加載**反覆創建新 ClassLoader，舊的未釋放；
- 反射/代理對象緩存 key 裡握著 ClassLoader 引用。

### 為什麼 dump 路徑必須是掛載卷

容器文件系統隨 Pod 重啟銷燬；OOM 恰恰常觸發重啟。dump 寫到 `emptyDir`（Pod 內共享、重啟容器可保留）或 PVC（持久化）才能在事後取到。

## 實踐與驗證

### K8s HeapDump 配置範式

JVM 參數：

```bash
-XX:+HeapDumpOnOutOfMemoryError \
-XX:HeapDumpPath=/heapdumps
```

Pod 掛載：

```yaml
volumes:
  - name: heapdump
    emptyDir: {}          # 需要跨 Pod 持久化則用 PVC
containers:
  - name: app
    volumeMounts:
      - name: heapdump
        mountPath: /heapdumps
```

檢查項：目錄**可寫**、**容量足夠**（dump 大小≈堆大小）、OOM 告警裡附帶 dump 採集鏈路。

### Metaspace 排查路徑

1. **止血**（爭取排查時間，不是修復）：

   ```bash
   -XX:MetaspaceSize=256m -XX:MaxMetaspaceSize=512m
   ```

2. **定位洩漏的 ClassLoader**：

   ```bash
   jcmd <pid> VM.classloader_stats     # 各 ClassLoader 加載類數與佔用
   jmap -clstats <pid>                 # ClassLoader 統計（舊版 JDK）
   jcmd <pid> GC.class_histogram       # 類實例直方圖，找異常增長的類
   ```

   關注：數量持續增長的 ClassLoader、名字帶 `$$`/`Proxy`/`GeneratedClass` 的動態類。

3. **修復**：給動態類生成加緩存上限；熱加載場景確認舊 ClassLoader 無引用殘留；升級已知洩漏的依賴。

### 日常監控入口

```bash
jps -lv          # 列出 Java 進程 + 啟動參數（確認 dump 參數已生效）
```

結合容器指標（CPU、內存工作集、重啟次數）判斷短板；OOM 重啟次數上升是最早的信號。

## 適用邊界

- 命令以 **JDK 11+ 的 `jcmd`** 為主；`jmap -clstats` 在新版 JDK 中已被 `jcmd VM.classloader_stats` 取代。
- `emptyDir` 在 **Pod 被驅逐/刪除時同樣丟失**，重要現場用 PVC。
- 止血參數的數值（256m/512m）是經驗值，應按實際類加載規模調整。

## 參考資料

- JVM 排障工具 `jcmd` 文檔：https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html
- Kubernetes Volumes：https://kubernetes.io/docs/concepts/storage/volumes/
