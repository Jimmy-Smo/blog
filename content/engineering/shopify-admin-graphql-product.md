---
title: Shopify Admin GraphQL 商品接入：商品、庫存、媒體與發佈
description: 按 Shopify Admin GraphQL API 2026-07 串起商品同步、變體價格、庫存、媒體處理與渠道發佈
date: 2026-07-16
updated: 2026-08-28
topic: engineering
tags:
  - shopify
status: versioned
draft: false
---

> 整理自 2025-09 的商品接入記錄，並在 2026-08-28 按 Admin GraphQL API 2026-07 重新核對。Shopify 每季度發佈 API 版本，接入時應固定版本，不要依賴 `latest`。

把自有商品系統接到 Shopify，真正容易混亂的是幾個對象各自負責什麼：商品與變體描述賣什麼，庫存掛在庫存項和地點上，文件先獨立上傳，商品媒體和變體媒體再引用文件，最後還要單獨處理銷售渠道發佈。

## 商品、選項和變體

Option 是變體維度，比如顏色和尺碼；Variant 是具體組合，比如紅色 M 碼。SKU、價格和庫存相關標識都跟著 Variant 走。

外部商品系統要把完整狀態同步進 Shopify 時，`productSet` 是主入口。它適合按外部標識創建或更新商品、選項和變體，也支持同步與異步模式。

`productSet` 對列表字段採用完整狀態語義。傳入 `variants`、`collections` 等列表時，沒有出現在輸入裡的舊項可能被刪除，不能把它當成普通的局部補丁。只改少量商品字段時，`productUpdate` 更容易控制影響範圍。

## 每類操作走哪條入口

| 操作 | Admin GraphQL 入口 |
|------|--------------------|
| 同步商品、選項和變體的完整狀態 | `productSet` |
| 更新少量商品字段 | `productUpdate` |
| 批量更新變體價格等字段 | `productVariantsBulkUpdate` |
| 按地點調整庫存數量 | `inventoryAdjustQuantities` |
| 從公開 URL 創建文件 | `fileCreate` |
| 上傳本地文件或大文件 | `stagedUploadsCreate`，上傳後再調用 `fileCreate` |
| 把文件關聯到商品 | `productSet`、`productCreate` 或 `productUpdate` |
| 把商品已有媒體關聯到變體 | `productVariantAppendMedia` |
| 渠道發佈與下架 | `publishablePublish`、`publishableUnpublish` |

價格和庫存最好分開處理。價格屬於 Variant，庫存調整需要庫存項與 Location；把兩者塞進同一套重試邏輯，失敗後很難判斷應該重放哪一段。

## 媒體要分成上傳、處理和關聯

Shopify 的文件系統與商品是分開的。一個文件可以被多個商品引用，更新文件後，引用它的地方也會跟著變化。

公開可訪問的圖片可以直接交給 `fileCreate`：

```graphql
mutation CreateFiles($files: [FileCreateInput!]!) {
  fileCreate(files: $files) {
    files {
      id
      fileStatus
      alt
    }
    userErrors {
      field
      message
      code
    }
  }
}
```

本地文件、視頻、3D 模型或需要更穩定上傳過程的資源，先調用 `stagedUploadsCreate` 獲取臨時上傳地址，把文件傳到該地址，再用返回的 `resourceUrl` 調用 `fileCreate` 註冊。

`fileCreate` 返回成功不代表媒體已經可用。文件會經歷 `UPLOADED`、`PROCESSING`、`READY` 或 `FAILED`，關聯商品前應輪詢 `fileStatus`：

```graphql
query CheckFileStatus($id: ID!) {
  node(id: $id) {
    ... on File {
      fileStatus
      preview {
        image {
          url
        }
      }
    }
  }
}
```

輪詢使用指數退避，並設置最大間隔和總超時。批量任務可以用 `nodes(ids: [...])` 一次查詢多個文件，`FAILED` 進入重試或人工處理隊列，不要無限輪詢。

文件到 `READY` 後，再把文件 ID 關聯到商品。需要給某個變體指定圖片時，先確認媒體已經屬於該商品，再調用 `productVariantAppendMedia`。這個 mutation 只負責建立商品已有媒體與變體之間的關係，不負責上傳文件。

## 上傳前先檢查真實格式

擴展名、Content-Type 和文件真實內容應保持一致。業務系統裡常見的失敗是文件名寫著 `.jpg`，實際內容卻是 PNG 或損壞文件。

接入側可以在上傳前讀取文件簽名，確認格式與聲明一致，同時限制單文件大小和像素。這個檢查不能替代 Shopify 的處理結果，但能提前擋掉明顯無效的文件，減少異步失敗和無意義重試。

## 發佈是商品與渠道的關係

商品狀態和銷售渠道發佈不是同一個開關。`publishablePublish`、`publishableUnpublish` 操作的是商品與 Publication 之間的關係。

同步流程裡應顯式保存目標 Publication ID，並把發佈動作放在商品、變體、庫存和媒體完成之後。發佈失敗時只重試渠道關聯，不要重新創建商品。

## 錯誤處理與權限

商品和媒體接入至少需要按實際操作申請 `read_products`、`write_products` 和 `write_files`。權限不足、字段不兼容和業務校驗失敗都會出現在 `userErrors`，HTTP 200 不能當作業務成功。

每次 mutation 都要同時檢查：

- 頂層 GraphQL `errors`
- mutation 返回的 `userErrors`
- 返回對象的 ID 與狀態
- 實際響應頭中的 `X-Shopify-API-Version`

如果響應版本與請求的 `2026-07` 不一致，說明目標版本已經不可訪問，Shopify 使用了回退版本。此時應停止批量同步，先核對版本兼容性。

## 適用範圍

本文只討論 Admin GraphQL API 2026-07，不覆蓋 Storefront API。2026-07 的官方支持期到 2027-07-16，但 Shopify 建議每季度檢查新版本和棄用項。

商店套餐、變體規模、API 成本和資源型限流都會影響批量策略。上線前要在開發店驗證商品結構，再用接近真實規模的數據測試限流、重試和回放。

## 參考資料

- [Shopify API 版本機制](https://shopify.dev/docs/api/usage/versioning)
- [商品與集合模型](https://shopify.dev/docs/apps/build/product-merchandising/products-and-collections)
- [商品與集合媒體管理](https://shopify.dev/docs/apps/build/product-merchandising/products-and-collections/manage-media)
- [productSet](https://shopify.dev/docs/api/admin-graphql/2026-07/mutations/productSet)
- [productVariantsBulkUpdate](https://shopify.dev/docs/api/admin-graphql/2026-07/mutations/productVariantsBulkUpdate)
- [inventoryAdjustQuantities](https://shopify.dev/docs/api/admin-graphql/2026-07/mutations/inventoryAdjustQuantities)
- [productVariantAppendMedia](https://shopify.dev/docs/api/admin-graphql/2026-07/mutations/productVariantAppendMedia)
- [publishablePublish](https://shopify.dev/docs/api/admin-graphql/2026-07/mutations/publishablePublish)

## 隨記

文末放一張一直留著的照片。2021 年學 WSL、折騰終端美化的時候，從少數派 SpencerWoo 的[《在 Windows 上用 WSL 開發的操作體驗指北》](https://sspai.com/post/47719)裡把它存了下來，後來做過一段時間屏保，原圖的源頭已經不可考。一隻大鵝叼著微軟 logo，理直氣壯——像是一朵微光，讓我對技術的學習一直保有熱忱。

![一隻叼著微軟 logo 的大鵝](https://img.jimmy42x.com/images/2026/08/engineering/shopify-admin-graphql-product/goose.7135df02.webp)
