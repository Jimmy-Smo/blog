// @ts-check

import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import { defineConfig, fontProviders } from 'astro/config';
import mermaid from 'astro-mermaid';
import pagefind from 'astro-pagefind';

import tailwindcss from '@tailwindcss/vite';
import rehypeCodeFold from './src/plugins/rehype-code-fold.mjs';
import rehypeItemList from './src/plugins/rehype-item-list.mjs';
import rehypeProseImages from './src/plugins/rehype-prose-images.mjs';
import rehypeReferences from './src/plugins/rehype-references.mjs';
import rehypeTableScroll from './src/plugins/rehype-table-scroll.mjs';

// https://astro.build/config
export default defineConfig({
  // 必填: sitemap / RSS / canonical 都靠它拼絕對 URL, 漏了會在構建 RSS 時報錯。
  site: 'https://jimmy42x.com',

  // 產出 /blog/xxx/index.html, URL 帶尾斜槓。
  // 與 Workers 的 html_handling 默認值 auto-trailing-slash 保持一致, 避免來回 301。
  build: { format: 'directory' },

  // pagefind() 必須排在最後: 它在構建結束後掃描 dist/*.html 生成靜態索引。
  // mermaid() 是客戶端渲染: 只有含 ```mermaid 圍欄的頁面才會拉 mermaid chunk,
  // autoTheme 跟隨 html[data-theme], 由 BaseHead 的內聯腳本保證該屬性始終存在。
  //
  // mermaidConfig 是靜態對象, 兩個主題共用, 所以這裡只能放與明暗無關的值。
  // 顏色交給 autoTheme 在 default/dark 兩套內置主題之間切換: 往 themeVariables
  // 裡塞死 hex 會讓其中一邊配色錯亂。字體不參與 mermaid 的顏色運算, 可以安全覆蓋,
  // 否則中文標籤會掉進 mermaid 默認的 trebuchet 棧, 和正文不一致。
  integrations: [
    mdx(),
    mermaid({
      theme: 'default',
      autoTheme: true,
      enableLog: false,
      mermaidConfig: {
        themeVariables: { fontFamily: 'var(--font-sans), sans-serif' },
      },
    }),
    sitemap(),
    pagefind(),
  ],

  // 代碼塊雙主題: 輸出 --shiki-light/--shiki-dark 兩組 CSS 變量,
  // global.css 裡按 prefers-color-scheme 切換。
  markdown: {
    processor: unified({ rehypePlugins: [rehypeCodeFold, rehypeItemList, rehypeProseImages, rehypeReferences, rehypeTableScroll] }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    },
  },

  fonts: [
      {
          // 代碼字體: JetBrains Mono 可變字重, 只取拉丁子集 (約 40KB), 中文註釋回落到系統字體。
          provider: fontProviders.local(),
          name: 'JetBrains Mono',
          cssVariable: '--font-code',
          fallbacks: ['monospace'],
          options: {
              variants: [
                  {
                      src: ['./node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'],
                      weight: '100 800',
                      style: 'normal',
                      display: 'swap',
                  },
              ],
          },
      },
	],

  vite: {
    plugins: [tailwindcss()],
  },
});
