---
title: Excel 圖片導入：難點不只是讀單元格
description: 用 Apache POI 區分圖片資源與擺放位置，為固定 xlsx 模板建立圖片到業務行的索引，並處理合並單元格、重複圖片和內存邊界。
date: 2026-11-06T21:02:19+08:00
updated: 2026-11-06
topic: engineering
tags:
  - java
status: versioned
draft: false
---

表格裡一行商品配一張圖片，看起來像「多讀一個字段」。但普通浮動圖片屬於繪圖對象，和單元格裡的商品編碼不在同一套存儲結構中。能讀出圖片字節，不代表已經知道它屬於哪行商品。

我在舊筆記裡記過圖片錨點、合併單元格、去重和內存峰值這些風險。這次把範圍收窄到固定模板的 `.xlsx` 浮動圖片，做了一個最小索引示例，不把它當作能接受任意 Excel 文件的通用導入器。

示例固定使用 JDK 21、Apache POI 5.4.1，核驗日期為 2026-11-06。[完整代碼和生成樣例的測試](https://github.com/Jimmy-Smo/blog/tree/main/examples/backend-notes)隨文章提供。

## 圖片資源和圖片位置要分開看

`.xlsx` 是 OOXML 包。圖片資源和繪圖中的位置引用是兩回事：同一份圖片可以在多個位置擺放，也可以跨工作表引用。

POI 的 `workbook.getAllPictures()` 能枚舉圖片數據，不能直接回答「這張圖屬於哪個商品」。要建立業務關聯，需要遍歷工作表的 drawing，找到 `XSSFPicture`，再讀取錨點。

對支持單元格錨點的浮動圖片，可以從這裡取得起點：

```java
XSSFClientAnchor anchor = picture.getClientAnchor();
int rowIndex = anchor.getRow1();
int columnIndex = anchor.getCol1();
```

行列號從零開始，給用戶展示錯誤位置時再加一。錨點也可能為空，不能省掉檢查。

圖片視覺上覆蓋某一行，不等於它的起始錨點就在那行。圖片跨行、拖動或縮放後，按中心點、左上角或最大覆蓋面積歸屬，都可能得出不同結果。程序需要一條模板規則，不能靠遍歷圖片的先後順序猜商品順序。

## 先把模板約束寫下來

示例只接受下面這套規則：

| 項目 | 約定 |
| --- | --- |
| 第一行 | 表頭 |
| A 列 | 業務編碼，圖片所在數據行必須非空 |
| B 列 | 圖片起點列 |
| 圖片位置 | 按左上角單元格錨點歸屬 |
| 橫向合併圖片單元格 | 錨點歸一到合併區域左上角 |
| 跨業務行的縱向合併 | 拒絕，不猜屬於哪行 |

例如 B3:C3 是同一行的圖片區域，圖片起點落在 C3，可以歸一到 B3，再從 A3 讀取編碼。B3:B4 跨了兩條潛在數據行，則要求修改模板。

這個選擇會拒絕一部分人眼看起來沒問題的表格，但錯誤可以定位和解釋。靜默把圖片掛到上一條非空商品上，可能讓導入表面成功、關聯關係卻錯了。

## 索引先保留位置，再考慮去重

示例為每個擺放位置生成一條記錄：

```java
public record Ref(
    String sheet,
    int rowIndex,
    int columnIndex,
    String itemCode,
    String sha256
) {}
```

`sheet + 行列位置` 表達這一次擺放，`itemCode` 表達它對應的數據行，`sha256` 表達圖片內容。同一張圖片放在兩個商品行裡，應得到兩條關聯記錄；字節只保存一次，是後面的存儲決策。

遍歷的核心如下，錯誤處理與模板校驗見完整 `PictureIndex`：

```java
for (int i = 0; i < workbook.getNumberOfSheets(); i++) {
    XSSFSheet sheet = workbook.getSheetAt(i);
    XSSFDrawing drawing = sheet.getDrawingPatriarch();
    if (drawing == null) continue;

    for (XSSFShape shape : drawing.getShapes()) {
        if (!(shape instanceof XSSFPicture picture)) continue;
        XSSFClientAnchor anchor = picture.getClientAnchor();
        if (anchor == null) {
            throw new IllegalArgumentException("picture needs a cell anchor");
        }
        int row = anchor.getRow1();
        int col = anchor.getCol1();
        // 先檢查合併區域、起點列和業務編碼，再計算內容哈希。
    }
}
```

這段循環只展示入口，不應單獨複製成完整導入邏輯。完整示例還會拒絕分組繪圖和跨數據行合併，避免把其中的圖片當作普通直接子對象處理。

A 列最好在模板中明確為文本。商品編碼 `00123` 一旦被 Excel 作為數字存成 `123`，程序無法憑空知道被丟掉的是幾位零。示例用 `DataFormatter` 讀取顯示值，但它也不能恢復文件中已經不存在的信息。

## 讀表、保存文件、寫業務關係分成三步

解析階段先得到業務行和圖片位置索引，校驗完成後再決定如何保存圖片和業務記錄。對中小型模板，可以在這一階段列出「第幾個工作表、第幾行、哪裡不符合約定」，讓用戶先修表。

內容哈希可以減少重複上傳，但關聯仍需按每個業務位置保存。上傳成功、數據庫寫入失敗時，還要能清理未引用的文件，或在重試時複用已上傳對象；否則重試導入很容易留下另一批孤立文件。

這些屬於業務導入流程，示例沒有接對象存儲或數據庫。它只建立位置索引，不保證整批導入的事務性，也沒有實現缺圖、重複商品編碼或一行多圖的業務規則。要不要允許這些情況，應由產品模板先決定。

## 流式讀單元格，不代表圖片也流式了

POI 的 `XSSFReader` 提供事件模型，適合降低讀取工作表內容的內存佔用；`SXSSF` 主要用於流式寫出。把對象換成 `SXSSFWorkbook`，不能把一個圖片導入器變成低內存讀取器。

本文示例使用 `XSSFWorkbook`，會建立工作簿對象模型；`getPictureData().getData()` 還會取得圖片字節。示例適合有明確規模限制的小模板，沒有做大文件壓力測試，不據此給出「能導入多少萬行」的承諾。

輸入文件的壓縮大小也不能直接當作內存上限。上線前至少需要明確上傳大小、工作表與數據行數量、圖片數量和單圖大小的限制，並用接近最壞情況的樣本觀察峰值。若後續要解碼或縮放圖片，還要單獨檢查像素尺寸及解碼時的資源佔用。

對更大的文件，可以用事件模型處理行數據，單獨處理 drawing 關係與媒體數據，按批次落盤、建立索引。這是另一條實現路徑，不能把本文示例換個構造方法就當作完成了。

## 用什麼樣的文件檢查關聯關係

示例測試自己創建工作簿。其中一組寫到臨時目錄後重新打開，驗證文件裡的位置與圖片引用；其餘用例直接檢查歸屬規則：

- 同一份 PNG 擺在兩行，保留兩條商品關聯，內容哈希相同。
- 圖片落在橫向合併區域內，歸一到約定的圖片列。
- 圖片起點所在行沒有業務編碼，報錯，不回退到上一行。
- 圖片區域縱向跨業務行合併，報錯。
- 同一圖片出現在兩個工作表，工作表信息仍然保留。

```bash
cd examples/backend-notes
mvn -Dtest=PictureIndexTest -Dit.test=PictureIndexIT verify
```

這裡覆蓋的是普通 `.xlsx`、直接掛在 drawing 下且有單元格錨點的浮動圖片。舊版 `.xls`、Excel 的單元格內圖片、WPS 特有圖片形式、外鏈圖片和分組對象，需要分別增加支持和樣本。讀不到這些圖片，不能直接解釋成文件沒有圖片。

處理這類需求時，先確定允許用戶交付什麼文件，再寫解析代碼，能省掉許多「Excel 看著正常，程序為什麼讀錯了」的爭論。

## 參考資料

- [Apache POI 圖片讀寫示例](https://poi.apache.org/components/spreadsheet/quick-guide.html#Images)
- [XSSFPicture：圖片數據與客戶端錨點](https://poi.apache.org/apidocs/dev/org/apache/poi/xssf/usermodel/XSSFPicture.html)
- [XSSFClientAnchor：行列起點與偏移量](https://poi.apache.org/apidocs/dev/org/apache/poi/xssf/usermodel/XSSFClientAnchor.html)
- [Apache POI XSSF、事件模型與 SXSSF](https://poi.apache.org/components/spreadsheet/how-to.html)
