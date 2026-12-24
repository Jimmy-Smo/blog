# AGENTS.md

拾霧 (https://jimmy42x.com): a personal Chinese-language blog. Astro 7 static site, Tailwind 4, Pagefind search, served from Cloudflare Workers Static Assets (no adapter, no server code). Most of the repo is Markdown content; the code is a thin rendering layer.

## Commands

```bash
npm run dev            # astro dev; drafts ARE visible here
npm run build          # astro build -> dist/ + Pagefind index; drafts excluded
npm run cf:dev         # wrangler dev against dist/ (run build first)
npm run cf:deploy      # emergency manual deploy only; normal deploy is push to main

npm run post:list                          # all posts with draft/published state
npm run post:new -- <topic/slug> "標題"     # create from content/_template.md
npm run post:publish -- <topic/slug>       # flips draft:false only; date/updated untouched
npm run img -- <topic/slug> <images...>    # resize -> WebP -> upload to R2, record size
```

Verify a change with `npm test` (post date sorting and the `post:*` scripts) and `npm run build`, which validates every post's frontmatter against the content schema and fails on bad data. `.github/workflows/ci.yml` runs both on every PR, because merging to `main` deploys. There is no linter or `astro check` setup.

Wrangler commands are prefixed with `env -u all_proxy` because wrangler's undici fails behind the local socks5 proxy. Keep that prefix when adding wrangler calls.

## Architecture

**Content lives outside `src/`.** `src/content.config.ts` defines one `blog` collection whose glob loader points at the repo-root `content/` dir, excluding `_*` templates, `README.md` files, and `content/weekly/` (weekly is not yet a collection). `archive/weekly/` is old notes and is not loaded at all.

- Post ID = path under `content/` without extension (e.g. `java/soap-wsdl-parameter-order`), which becomes the URL `/blog/<id>/`. Subdirectories are for the author's filing only; the site navigates by date, topics (`/topics/<topic>/`), and tags (`/tags/<tag>/`), never by directory. Old shelf-tag URLs are redirected to topic pages in `public/_redirects`.
- `src/lib/posts.ts#getPublishedPosts` is the single gate for drafts: it filters `draft: true` only when `import.meta.env.PROD`. All pages (index, blog, topics, tags, RSS) go through it. Schema default is `draft: true`.
- English versions are a second collection `en` (`content/en/`, same id as the Chinese original, URL `/en/blog/<id>/`, index `/en/`). Only selected posts are translated. UI strings for both languages live in `src/lib/i18n.ts`; `BlogPost.astro` takes `lang` and `hasTranslation`. Source Chinese content is Traditional Chinese (`html[lang="zh-Hant"]`); the header language dropdown (`Header.astro` + `src/scripts/zh-variant.ts`) lets readers switch between Traditional Chinese (default), Simplified Chinese (client-side lazy-loaded `opencc-js/t2cn`, persisted in `localStorage['zh-variant']`, skipping code blocks and `[data-no-convert]`), and English (pointing to the counterpart page when one exists). Pagefind builds separate indexes per `html[lang]`.
- `/blog/` and `/topics/<topic>/` share `ListHead.astro` (title, note, topic nav) so switching topics only changes the list. `/blog/` is a one-line-per-post index without descriptions; the home page shows the newest item as a large lead and the rest as a compact list.
- `STATUS_META` in the same file drives the notices shown on posts. Only `archived` has a visible badge; `versioned` shows just a one-line reminder on the post page, never a label in lists.
- `TOPICS` holds the Chinese `label` and the `labelEn` used on English pages; the slug in URLs and frontmatter stays English.
- The post TOC (`nav#toc`, H2 only) renders as a right-side floating column of ticks at ≥1280px with a mouse (expands on hover, keyboard focus, or when pinned via `localStorage['toc-pinned']`), and below that (or on touch devices) as a bottom-right floating button (`#toc-fab`) opening a bottom sheet.
- `BlogPost.astro` links each post to its GitHub source at `content/<id>.md` on `main`, and computes "x 天前" at build time.

**Markdown pipeline** (`astro.config.mjs`), custom rehype plugins in `src/plugins/`:
- `rehype-code-fold`: wraps Shiki code blocks in `div.code-block` with a bar (language, copy button; line count only on long blocks). Blocks of 1–5 lines and plain `text` blocks have no bar (`code-block--bare`), just a floating copy button, and wrap unless the text is space-aligned (ASCII diagrams, columns), which scrolls. Blocks of 26+ lines get a ~14-line preview with an expand button, only when JS is on; without JS everything is shown. `text` blocks wrap. Labels switch to English for files under `content/en/`. After changing a rehype plugin, delete `.astro/data-store.json` (and `node_modules/.astro/data-store.json`) or the build reuses cached HTML.
- `rehype-item-list`: a `ul` whose every item is `- **name**\` (hard break) + description becomes `dl.item-list`, a two-column name/description list. Ordinary `**term**：…` lists are left alone.
- `rehype-prose-images`: wraps standalone images in `<figure>`, turns a directly following all-italic paragraph into `<figcaption>`, narrows known portrait images (`is-portrait`), and adds `loading=lazy`/`decoding=async` to body `<img>` and `width`/`height` from `src/data/image-sizes.json` (written by `npm run img`) to prevent layout shift.
- `rehype-table-scroll`: wraps each table in `div.table-scroll`, so wide tables scroll sideways instead of squeezing columns.
- `rehype-references`: an `## 參考` / `## 參考資料` section is wrapped in `section.references` and its `ul` becomes a numbered `ol`.
- Shiki uses dual themes with `defaultColor: false` (CSS variables switched in `prose.css`).
- Article body styles live in `src/styles/prose.css`, not in `BlogPost.astro`'s scoped `<style>`: slotted Markdown elements carry no `data-astro-cid`, so scoped `.prose ul` rules never match.
- `astro-mermaid` renders ```` ```mermaid ```` fences client-side; `autoTheme` follows `html[data-theme]`, which an inline script in `BaseHead.astro` always sets before first paint. Don't hardcode colors in `mermaidConfig.themeVariables`; it is shared by both themes.
- `pagefind()` must stay last in `integrations`; it indexes `dist/*.html` after build. Chrome (header, footer, list pages) is marked `data-pagefind-ignore`.

**Routing/hosting invariants:** `build.format: 'directory'` (trailing-slash URLs) matches Workers' default `auto-trailing-slash`. `site` must stay set or RSS/sitemap fail. `wrangler.jsonc` serves `./dist` with `404-page` handling; don't change `compatibility_date` casually.

## Writing and content rules

From `content/README.md` and `README.md`. Follow these when creating or editing posts:

- Start from `content/_template.md` (prefer `npm run post:new`). Title comes from frontmatter; never write an H1 in the body. Organize with H2/H3 (the TOC lists H2 only, shown when there are ≥2).
- `date` is the article date, maintained by hand and never bumped on publish. `updated` = last substantive revision.
- Classification has two layers. `topic` (required, exactly one): `engineering` `ai` `business` `reading` `life`; Java/JVM posts go under `engineering`. `tags`: English lowercase slugs shown as-is, usually 1–2, may be empty, chosen from the existing list in `content/README.md`. Only add a new tag word if another post on it is clearly coming. No one-off, chapter-name, or person tags.
- Version-sensitive content (versions, products, prices, policy) must state the version or verification date; use `status: versioned` where appropriate.
- Images: upload with `npm run img`, reference the returned `https://img.jimmy42x.com/...` absolute URL. Never commit large images or reference local/desktop paths. Commit the updated `src/data/image-sizes.json`.
- The repo is public, and drafts are public as source files. Never add internal work-project details, real accounts, keys, unredacted data, raw personal retrospectives, or large binaries.
- Prose is Traditional Chinese (OpenCC `s2tw` character forms only, keeping original technical terms and `「」` quotation marks); the author edits for natural, non-AI-sounding prose (see recent `docs(content)` commits).

## Branches and release

See `RELEASING.md`. Work on `dev`, PR `dev → main`; Cloudflare Workers Builds deploys `main` automatically and creates preview URLs for PRs. After merging, merge `origin/main` back into `dev` so `dev` is never behind `main`; never force-reset `dev`. Tags, if any, are bare versions without a `v` prefix (`0.3.0`).

Commit messages: conventional-commit prefix with a Chinese subject, e.g. `feat(markdown): …`, `docs(content): …`, `fix(markdown): …`.
