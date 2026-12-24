---
title: 靜態編譯下，方法重寫使逃逸分析變得不可能
description: 一篇 2021 年留下的逃逸分析查證記錄，保留當時對運行時多態與編譯期優化關係的理解。結論可能不完整，歡迎指正。
date: 2021-09-24
updated: 2026-09-05
topic: engineering
tags:
  - java
  - jvm
status: archived
draft: false
---

討論逃逸分析時搜到維基百科，裡面有一句話一直沒想通。

![靜態編譯下的方法重寫使得逃逸分析變得不可能](https://img.jimmy42x.com/images/2026/09/java/escape-analysis-static-compilation/wikipedia-escape-analysis.b423a693.webp)

## 先說結論

面向對象裡有很多東西沒法在靜態編譯時釘死，逃逸分析放在運行時做更合適。如果一定要在編譯期做，大概就得放棄動態加載這一類特性。這是 2021 年的閱讀筆記，當時並沒有真正想通，下面只記錄查過的材料和當時的理解。

## 查過的材料

編譯原理和計算機組成原理的 PDF 翻過一遍，還是沒對上這句話。後來從維基百科、極客時間、知乎查到幾篇相關的。

![指針的運行時查找](https://img.jimmy42x.com/images/2026/09/java/escape-analysis-static-compilation/runtime-vtable-lookup.f6d1ebd0.webp)

![極客時間-編譯原理](https://img.jimmy42x.com/images/2026/09/java/escape-analysis-static-compilation/geektime-compiler-course.f8312adc.webp)

![知乎-逃逸分析為何不能在編譯期進行？](https://img.jimmy42x.com/images/2026/09/java/escape-analysis-static-compilation/zhihu-escape-analysis-answer.7e5f8fa7.webp)

## 當時的理解

面向對象有很多不能在靜態編譯時確定的地方，所以放在運行時優化更恰當。如果一定要在編譯期優化，那就只能丟掉動態加載。

可能還需要更多鋪墊。先記在這裡。

## 參考資料

- RednaxelaFX，[逃逸分析為何不能在編譯期進行？](https://www.zhihu.com/question/27963717/answer/38871719)
- [C++ Programming/RTTI](https://en.wikibooks.org/wiki/C%2B%2B_Programming/RTTI)
- 極客時間，[繼承和多態：面向對象運行期的動態特性](https://time.geekbang.org/column/article/134978)
- 極客時間，[23 \| 逃逸分析](https://time.geekbang.org/column/article/18048)
- 2021 年原文：<https://www.cnblogs.com/Jimmy-cnblog/p/15331761.html>
