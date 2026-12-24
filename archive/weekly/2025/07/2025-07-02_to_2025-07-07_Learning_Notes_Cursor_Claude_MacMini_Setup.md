---
title: 🧠 學習筆記（2025‑07‑02 ~ 2025‑07‑06）
date: 2025‑07‑07
status: archived
description: Cursor 與 Claude Code 深度調研、Mac Mini M4 配置及性能優化、Kotlin 項目環境搭建、Python 學習進展與心態復盤
---

> **時間窗口**：2025‑07‑01 00:00 — 2025‑07‑07 00:52  
> **關鍵詞**：Cursor、Claude Code、macOS、M4 性能調優、Kotlin 項目搭建、學習心態

---

## 1. Cursor 與 Claude Code 深入調研與實踐

### 1.1 工具鏈與 IDE 集成
- 深入理解 Cursor 與 Claude Code 的優勢：
  - 相較 Copilot 更貼近 IDE 內原生工作流。
  - 已規劃使用 Cursor+Claude 替代原有的 Copilot+ChatGPT 工具鏈。

### 1.2 Cursor 使用技巧積累
- 掌握 Cursor 命令菜單（`Cmd+K`）與文件結構導航。
- 已確定 `.cursorignore` 文件配置（避免上傳 Cursor 配置到 Git）。
  ```text
  .cursorignore
  .cursor/
  CLAUDE.md
  ```
  
---

## 2. Mac mini M4 開發環境搭建與性能優化

### 2.1 Mac mini M4 性能表現
- 新購入 Mac mini M4 (32GB RAM + 512GB SSD)：
  - 價格合理（用原有的鍵盤鼠標顯示器）。
  - 性能顯著提升，編譯速度相比 Windows AMD 6800H 快 5 倍以上。
  - 已正式投入 Kotlin 項目環境搭建（Gradle + JDK21）。
---

## 3. Kotlin 項目環境搭建（SpringBoot + Gradle）

### 3.1 項目技術棧
- Kotlin 2.0 + JDK 21 + SpringBoot 3 + MyBatis Plus 3.5.9 + MySQL 8.3。
- Gradle 性能調優設置：
  ```properties
  # 降低 JVM 內存需求（微服務場景）
  -Xmx4G -Xms1G
  ```
  
### 3.2 MyBatis Plus 最佳實踐
- 持續使用推薦的 Repository 接口設計模式：
  - 單查詢返回 `Entity?`，多查詢返回 `List<Entity>`。
  - `ktQuery().eq()` 與 `.in()` 方法統一使用。
  - 使用 Kotlin 數據類，字段註釋和非空類型（`@field:NotNull`）。

---

## 4. Python 學習進展

- 短期內投入不足：
  - 菜鳥教程基礎內容簡單瀏覽。
  - 後續明確計劃需提升投入時長及深度（自動化腳本、數據分析等場景）。

---

## 5. 工具與效率技巧碎片積累

### 5.1 Surge 代理規則技巧
- SLS 模糊查詢規則：
  ```bash
  _container_name_: service-name and content: xxx*
  ```

### 5.2 VSCode 快捷鍵配置（類 IDEA 快速文件定位）
- 快速搜索文件：`Cmd + P`（MacOS）

### 5.3 Sublime Text 跳轉技巧
- 類似 IDEA 的光標跳轉功能（Ctrl+Backspace）暫未找到完美對應，後續繼續探索插件支持。

---

## 6. 日常學習狀態與心態復盤

### 6.1 狀態管理
- 持續保持每週跑步頻率（3次），固定午睡習慣穩定狀態。
- 新工具（Mac Mini 環境搭建）投入耗費較長時間

### 6.2 慣性問題反思
- 每天有效學習時間較短（午休、晚上各約半小時到1小時），後續考慮結構化安排。

### 6.3 心態調整與社會比較
- 再次強調不被朋友圈“高光時刻”影響，專注自我成長。
- 已養成每週復盤習慣，記錄進展和問題，強化自我掌控感。

---

## 7. 下一步待辦（Next Steps）

- [ ] 深入實踐 Cursor + Claude Code，尤其代碼生成與項目內導航。
- [ ] 提升 Python 學習投入強度，實踐自動化腳本案例。
- [ ] 明確結構化學習時間規劃（尤其晚間碎片時間的高效利用）。

---

**Reflect clearly. Execute efficiently.** 🚀
