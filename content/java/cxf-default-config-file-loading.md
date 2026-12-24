---
title: CXF 啟動時如何默認加載 classpath 根下的 cxf.xml
description: 記錄一次源碼追蹤，並修正當年對調用鏈的判斷：默認用戶配置 cxf.xml 由 CXF 的 BusApplicationContext 加載。
date: 2021-05-24
updated: 2026-09-05
topic: engineering
tags:
  - java
  - webservice
status: versioned
draft: false
---

老項目裡有個服務是用 CXF 暴露的。配置寫在 `cxf.xml` 裡，項目代碼裡卻找不到任何讀取這個文件的地方。想來這是約定，讀取邏輯應該在 JAR 包裡。

## 先說結論

在這類基於 Spring 的 CXF 配置中，啟動過程會刷新 `BusApplicationContext`。Spring 負責應用上下文的刷新流程，CXF 則在 `BusApplicationContext#getConfigResources()` 裡決定加載哪些配置資源。

沒有顯式指定用戶配置時，CXF 會讀取 `Configurer.DEFAULT_USER_CFG_FILE`，它的值是 `cxf.xml`。`findResource()` 會先把這個名字當作 classpath 資源查找，因此文件通常放在 classpath 根目錄。這裡還要區分另一個框架默認配置：`BusApplicationContext.DEFAULT_CXF_CFG_FILE` 的值是 `META-INF/cxf/cxf.xml`。兩者不是同一個文件。

## 怎麼定位到的

一開始直接看 `web.xml` 配的 servlet：`org.apache.cxf.transport.servlet.CXFServlet`。光看方法名不夠敏感，胡亂找了一通還是沒找到。

後來改看啟動日誌。這個項目啟動的第一行是：

`o.a.c.b.spring.BusApplicationContext - Refreshing org.apache.cxf.bus.spring.BusApplicationContext`

`BusApplicationContext` 的刷新過程會進入 Spring 的上下文生命週期。順著調用棧時，我把斷點停在了 `AbstractApplicationContext#prepareRefresh()`，當年因此誤以為默認文件名也定義在 Spring 裡。重新核對源碼後，真正選擇配置資源的是 CXF 覆寫的 `BusApplicationContext#getConfigResources()`：先檢查 `cxf.config.file`，沒有顯式配置時再回退到 `Configurer.DEFAULT_USER_CFG_FILE`。

![CXF 啟動調用棧](https://img.jimmy42x.com/images/2026/09/java/cxf-default-config-file-loading/cxf-startup-call-stack.db224dec.webp)

![定義在 jar 包中的默認配置項文件地址](https://img.jimmy42x.com/images/2026/09/java/cxf-default-config-file-loading/cxf-default-config-in-jar.c2cd6bbf.webp)

一開始用「CXF 默認配置項」去搜，出來的都是怎麼寫這個 `cxf.xml`，不是框架自己怎麼找到它。關鍵字還得再練。這個結論在 2026 年重新核對源碼時做了修正，原來的截圖和排查過程保留下來，當作一次歷史記錄。

## 參考資料

- [Apache CXF：BusApplicationContext.java](https://github.com/apache/cxf/blob/main/core/src/main/java/org/apache/cxf/bus/spring/BusApplicationContext.java)
- [Apache CXF：Configurer.java](https://github.com/apache/cxf/blob/main/core/src/main/java/org/apache/cxf/configuration/Configurer.java)
- 2021 年原文：<https://www.cnblogs.com/Jimmy-cnblog/p/14804292.html>
