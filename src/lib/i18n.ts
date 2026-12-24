// 站點以中文為主, 只有挑選過的文章有英文版 (content/en/, URL 前綴 /en/)。
// 這裡集中放兩種語言下的界面文案, 佈局和組件按 lang 取用。

export type Lang = 'zh' | 'en';

export const HTML_LANG: Record<Lang, string> = { zh: 'zh-Hant', en: 'en' };

/** 英文版文章的 URL 和對應中文原文的 URL, 兩邊 id 相同。 */
export const zhPostUrl = (id: string) => `/blog/${id}/`;
export const enPostUrl = (id: string) => `/en/blog/${id}/`;

export const UI = {
	zh: {
		toc: '本文目錄',
		tocPin: '固定目錄',
		tocClose: '關閉目錄',
		posts: '文章',
		postsHref: '/blog/',
		revised: '修訂',
		series: '系列：',
		seriesIndex: '系列目錄：',
		allPosts: '← 全部文章',
		morePosts: (topic: string) => `更多「${topic}」文章`,
		prevPost: '上一篇',
		nextPost: '下一篇',
		viewSource: '在 GitHub 上查看源文件',
		articleNav: '文章導航',
		langMenuLabel: '切換語言',
		switchLabel: 'EN',
		switchTitle: 'English',
		translationLink: 'English',
	},
	en: {
		toc: 'Contents',
		tocPin: 'Keep contents open',
		tocClose: 'Close contents',
		posts: 'English',
		postsHref: '/en/',
		revised: 'revised',
		series: 'Series: ',
		seriesIndex: 'Series: ',
		allPosts: '← All English posts',
		morePosts: () => '',
		prevPost: 'Previous',
		nextPost: 'Next',
		viewSource: 'View source on GitHub',
		articleNav: 'Article navigation',
		langMenuLabel: 'Language',
		switchLabel: '中',
		switchTitle: '中文',
		translationLink: '中文原文',
	},
} as const;

/** 英文版的維護狀態文案, 和 posts.ts 裡中文的 STATUS_META 一一對應。 */
export const STATUS_META_EN = {
	evergreen: {
		badge: undefined,
		staleness: undefined,
		revision: 'This post is maintained. The source lives on GitHub; issues and corrections are welcome.',
	},
	versioned: {
		badge: undefined,
		staleness: 'Details may change with versions or policies; check the dates given in the text.',
		revision: 'Found something outdated or wrong? Feel free to open an issue on GitHub.',
	},
	archived: {
		badge: 'Archived',
		staleness: 'This post is no longer maintained and may be out of date.',
		revision: 'This post is archived and kept for reference only.',
	},
} as const;
