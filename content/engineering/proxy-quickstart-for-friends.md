---
title: 給朋友的代理上手說明
description: iPhone 用小火箭，安卓和電腦用 FlClash，線路先到 SS-ID 開最低檔試一個月。
date: 2026-11-18T19:15:30+08:00
updated: 2026-11-18
topic: engineering
tags:
  - proxy
status: versioned
draft: false
---

朋友問怎麼讓手機打開 Google，或者讓電腦上的 ChatGPT 不要一直轉圈。要備的是兩樣東西：裝在設備上的客戶端，和一家按月賣線路的服務，口頭叫機場。客戶端買一次就能留著，機場不合適就換。

## 先說結論

iPhone 用小火箭。安卓、Windows、Mac 用同一個 FlClash。線路先到 [SS-ID](https://ss-id.com/#/dashboard) 開最低檔試一個月，別的機場自己搜。

這家機場自己有客戶端，登錄就能用。小火箭和 FlClash 是官方客戶端不順手，或者換了一家只給訂閱鏈接的機場時再用。

## 客戶端

客戶端是設備上的殼，裡面沒有線路。iPhone 上最省事的殼是小火箭，英文名 Shadowrocket，美區 App Store 標價 2.99 美元，國區商店沒有。已有美區或港區 Apple ID 的，直接在 App Store 搜索購買。沒有的話，[小信商店這一單](https://xinstore.org/goods/92.html)賣的是已經買好小火箭的蘋果 ID，2026-11-18 美國區標價 22 元，頁面上還有免稅州和香港。只在 App Store 裡登錄這個賬號，下完小火箭就退出。賣家寫了，拿到「設置」裡登錄有鎖機風險。更新時先刪掉 App 再重新下載，直接更新會提示「禁用」。下單後儘快改掉密碼、密保和生日，並打開雙重認證。

安卓沒有小火箭。要自己裝殼時用 [FlClash](https://github.com/chen08209/FlClash/releases)，2026-11-04 的版本是 v0.9.3，以後以下載頁最新版為準。海豚測速的清單把它放在安卓優先推薦裡，更新勤，訂閱進到界面裡能直接看節點。安裝包從那個 Release 頁下，手機一般選帶 arm64 的包。還沒有線路時，GitHub 常常打不開，第一臺設備先用下一節的官方客戶端。

Windows 和 Mac 也裝 FlClash，和安卓是同一個項目，打開之後在菜單裡就能換節點。同一份清單裡，這兩個系統同樣把它放在優先推薦。別的殼還有不少，多一個名字就會多一輪「這兩個有什麼不一樣」。先統一用 FlClash。

想自己挑別的殼，看[海豚測速的代理工具箱](https://www.haitunt.org/app.html)。頁面最近一次更新寫的是 2026-08-28，價格和是否還在更新都會變，當目錄用。

## 機場

我現在讓人先開 [SS-ID](https://ss-id.com/#/register)。註冊、選套餐、裝它自己的客戶端再登錄，一個賬號覆蓋 Windows、macOS、Linux、安卓、iPhone、iPad、Apple TV 和 OpenWrt。2026-11-18 首頁上的按月價格是 100GB 20 元，往上到 600GB 85 元，同時在線 5 臺，流量在賬單日重置。先開 100GB 那檔。不夠用再加，或者換一家。

有兩處和首頁上的短句不一樣，以 2026-10-27 生效的[服務條款](https://tos.ssidcloud.com/)為準。同時在線按公網 IP 計數，同一家裡幾臺設備常常只算一臺。上傳和下載都算流量，標了倍率的服務器按那個倍數扣。iPhone、iPad、Apple TV 上如果走 App Store 內購，扣款和續費在 Apple 那邊，取消得到 Apple ID 的訂閱裡關。

訂閱鏈接是一串網址，客戶端靠它拉取節點。要用小火箭或 FlClash，得先在網站裡把這串鏈接臨時打開，再複製進去。官方客戶端登錄之後會自己處理，鏈接默認是關的。它等於連接憑證，不要發到群裡。條款也寫了，用第三方客戶端的兼容和安全風險自己承擔。不要用它下 BT 或做點對點上傳。

別的機場豐儉由己。想比較的時候搜「機場清單」或「機場列表」，看最近幾個月的帖子，幾年前的月費和節點名經常已經作廢。這裡不列第二家。

## 裝上之後

1. 用常用郵箱打開[註冊頁](https://ss-id.com/#/register)，買 100GB 那一檔。
2. 登錄[儀表盤](https://ss-id.com/#/dashboard)，按頁面上的說明裝官方客戶端，用同一個賬號登錄。iPhone 若被帶到 App Store，用外區 Apple ID，並且只在 App Store 登錄。
3. 官方客戶端夠用就停在這裡。要換小火箭或 FlClash 時，在網站裡臨時打開訂閱鏈接，貼進客戶端的訂閱，更新一次，選一個節點，打開連接。系統第一次會問是否添加 VPN 配置，允許。
4. 流量用完、到期，或者連續幾天都連不上，就停掉這家，再去搜別的清單。賬號和訂閱鏈接不要借給外人。

## 本文沒有覆蓋的

路由器、去廣告、自己搭節點，都不在這裡。殼、內核、訂閱這三層分別是什麼，這篇不展開。各地規定不一樣，用之前看你所在地的要求。

## 參考資料

- 海豚測速代理工具箱，頁面自述最近更新 2026-08-28：<https://www.haitunt.org/app.html>
- Shadowrocket，App Store：<https://apps.apple.com/app/shadowrocket/id932747118>
- 已購小火箭的蘋果 ID，2026-11-18 頁面標價 22 元：<https://xinstore.org/goods/92.html>
- FlClash Releases，2026-11-18 看到的最新版為 v0.9.3（2026-11-04）：<https://github.com/chen08209/FlClash/releases>
- SS-ID 首頁價格與平臺列表，核驗於 2026-11-18：<https://ss-id.com/>
- SSID 服務條款，生效日 2026-10-27：<https://tos.ssidcloud.com/>
