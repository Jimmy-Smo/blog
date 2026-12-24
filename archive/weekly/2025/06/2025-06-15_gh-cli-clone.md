# TIL: 使用 gh 命令行高效 clone GitHub 倉庫

> 歸檔說明：這是舊版按日期記錄的學習筆記，內容未按當前發佈標準重新核驗。

- 學會了 `gh repo clone` 的用法：一行命令直接拉取遠程倉庫到本地，自動創建目錄。
- 遇到已存在同名目錄時，會提示報錯，需要手動刪除或更換目錄。
- 體驗到 CLI 工具帶來的高效和目錄管理的重要性。
- 瞭解倉庫默認下載路徑為當前終端所在目錄，必須先切換到目標文件夾再執行 clone，避免目錄混亂。
- 掌握了查看和替換本地 Git 倉庫遠程地址（remote url）的方法，確保推送和拉取指向正確倉庫。
- 熟悉 GitHub CLI 登錄流程，優先推薦“瀏覽器登錄”，簡化身份認證，無需手動 Token。
- 體會到用 CLI 管理 GitHub 倉庫遠比網頁操作高效，適合多倉庫、多項目管理。

# TIL: Gradle Wrapper 鏡像加速及版本管理

- 理解 Gradle Wrapper 確保團隊構建環境一致，無需依賴本地安裝 Gradle。
- 發現官方 Gradle 鏡像在國內訪問緩慢，學會替換 `gradle-wrapper.properties` 中的 `distributionUrl` 為國內鏡像（阿里雲、清華）。
- 識別阿里雲鏡像目錄結構調整，需帶版本號子目錄，如 `/distributions/v8.14.2/`。
- 明白鏡像同步存在滯後，選擇鏡像已有的穩定版本使用。
- 瞭解如何查看和調整 Gradle Wrapper 版本。

# TIL: Kotlin + Spring Boot + Gradle 項目初始化

- 通過 Spring Initializr 快速生成 Kotlin + Spring Boot + Gradle 項目骨架，選擇 JDK 21 和合適依賴。
- 理解包名命名規範，避免下劃線和官方保留名，推薦全小寫點分隔格式，如 `io.github.jimmy.aiedgecasegen`。
- 認識 IntelliJ IDEA 是 Kotlin + Spring Boot 的首選開發工具，體驗優於 VS Code。
- 掌握項目生成後執行 `./gradlew build` 驗證環境搭建成功。

# TIL: Git 倉庫管理與項目覆蓋風險

- 意識到解壓覆蓋項目可能導致 `.git` 目錄被覆蓋，丟失版本信息。
- 學會重新初始化 Git 倉庫並關聯遠程地址，恢復版本管理。
- 建議備份 `.git` 目錄以防止意外丟失。
- 明白初期項目階段覆蓋問題可快速修復，後期開發需謹慎操作。

---

今日學習涵蓋了從工具鏈配置、項目初始化、版本管理到環境優化的全流程實踐，顯著提升了工程化能力與實戰經驗。
