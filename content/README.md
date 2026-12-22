# 内容目录

博客文章和可以公开查看的草稿都在这里，长期维护。

## 本地目录

`content/` 下的子目录只给写作时归类文件，站点不按目录做导航。读者从时间线和标签进文章。

现有分法（有文章再开新目录，不要用空目录占位）：

- `java/`：Java 语言、并发、业务开发与工程实践
- `jvm/`：JVM 原理、GC、诊断和性能分析
- `ai-tools/`：AI 编程工具、Agent 与开发者工作流
- `engineering/`：数据库、消息队列、网络、构建和交付实践
- `business/`：商业判断、战略、产品和长期生存，材料来自公开演讲与报道
- `reading/`：书的解读，一本一篇，索引页是 `hacker-news-book-list`
- `life/`：年度总结、旅行和日常好物
- `weekly/`：不定期发布的精选周刊（尚未纳入站点集合）

公开分类分两层，都写在 frontmatter 里。站点只认这两层，不认目录。

**主题 `topic`**：一级分类，每篇必须有且只有一个，五选一：`engineering`（后端、数据库、构建、网络与交付，Java/JVM 也在这里）、`ai`、`business`、`reading`、`life`（年度总结、旅行和日常好物）。主题少而固定，要加新主题，先改 `src/content.config.ts` 的枚举和 `src/lib/posts.ts` 的 `TOPICS`。主题页在 `/topics/<topic>/`。

**标签 `tags`**：二级关键词，英文小写 slug，页面上原样显示。可以比主题多，一般 1 到 2 个，没有合适的就留空（`tags: []`）。只打明年还可能再写的词，不要把章节名、人名、一次性细节做成标签。

现有标签：`java` `jvm` `kotlin` `spring-boot` `webservice` `git` `mysql` `gradle` `shopify` `elasticsearch` `mq` `proxy` `kubernetes` `delivery` `claude-code` `agent` `product` `startup` `investing` `macroeconomics` `strategy` `programming` `science-fiction` `annual-review`。新词只在你明确会再写一篇时才加。

一次成批发布的系列文章，frontmatter 加 `series: <key>`，并在 `src/lib/posts.ts` 的 `SERIES` 里登记索引页。首页「最新文章」会把整个系列折叠成一条，指向索引页；`/blog/`、主题页和标签页仍逐篇列出。现有系列：`hn-books`（索引页 `reading/hacker-news-book-list`）。

## 英文版

只给挑选过的文章做英文版，不做整站翻译。英文版放在 `content/en/` 下，路径和中文原文一致（例如 `content/en/ai-tools/agents-need-to-talk.md` 对应 `content/ai-tools/agents-need-to-talk.md`），URL 是 `/en/blog/<id>/`。frontmatter 字段和中文一样，`topic`、`tags`、`status`、日期跟原文保持一致。

两边会自动互相链接：中文页的元信息行出现 English 链接，右上角的中英切换按钮指向对应版本；英文页顶部自动注明「AI 辅助翻译，以中文原文为准」。站内链接指向有英文版的文章时用 `/en/blog/...`，没有英文版就链中文原文并注明 in Chinese。中文来源的参考资料在链接文字后加 (in Chinese)。

原文有实质修订时，英文版要同步，或者在英文版里注明落后于原文。

## 文章时间

新文章的 `date` 使用带时区、精确到秒的 ISO 时间，例如 `2026-11-06T23:25:49+08:00`。`npm run post:new` 自动填写；`post:publish` 保留原时间。列表与 RSS 按完整时间降序，同一时刻按文章 ID 稳定排序。不要为了排序重置旧文章时间；历史文章仅有日期时仍保留原值。页面显示日期统一使用 `Asia/Taipei`。

## 发布标准

一篇文章公开到博客前，应满足：

1. 主题单一，标题能直接表达写了什么。
2. 结论和事实可以追溯到实验、源码或可靠来源。
3. 版本敏感内容标明适用版本和核验日期。
4. 删除内部项目、个人身份、账号和未脱敏数据。
5. 图片用 `npm run img -- <topic/slug> <图片...>` 传到 R2 图床，正文引用返回的
   `https://img.jimmy42x.com/...` 绝对 URL，不提交大图进仓库、不引用桌面绝对路径。
6. `draft` 设置为 `false`。

图片下一段单独写一行斜体（`*图注*`），页面会显示成图注。

逐项介绍物品时，每一项都写成「加粗名称 + 行尾反斜杠 + 下一行说明」，页面会排成左名称、右说明的清单；只要有一项不这么写，整个列表按普通列表显示：

```markdown
- **闪极小灵充 67W**\
  体积够小，出门带这一颗头就够。
```

参考章节统一用 `## 参考资料`，英文版用 `## References`。页面会自动显示为紧凑的编号列表。

新文章从 [`_template.md`](_template.md) 开始。
