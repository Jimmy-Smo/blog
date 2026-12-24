import { getCollection, type CollectionEntry } from 'astro:content';
import { comparePostDates, formatPostDate } from './post-dates.mjs';

export type Post = CollectionEntry<'blog'>;
export type EnPost = CollectionEntry<'en'>;

/**
 * 已發佈文章, 按完整文章時間倒序。
 * draft 只在生產構建時過濾——`astro dev` 裡仍能預覽草稿。
 */
export async function getPublishedPosts(): Promise<Post[]> {
	const posts = await getCollection('blog', ({ data }) => !data.draft || !import.meta.env.PROD);
	return posts.sort((a, b) => comparePostDates(a.data.date, b.data.date, a.id, b.id));
}

/** 英文版文章, 和中文同樣的草稿規則, 按完整文章時間倒序。 */
export async function getEnglishPosts(): Promise<EnPost[]> {
	const posts = await getCollection('en', ({ data }) => !data.draft || !import.meta.env.PROD);
	return posts.sort((a, b) => comparePostDates(a.data.date, b.data.date, a.id, b.id));
}

/** 有英文版的中文文章 id 集合。 */
export async function getTranslatedIds(): Promise<Set<string>> {
	return new Set((await getEnglishPosts()).map((p) => p.id));
}

/** 彙總標籤及出現次數, 按數量倒序。 */
export function collectTags(posts: Post[]): Array<{ tag: string; count: number }> {
	const map = new Map<string, number>();
	for (const post of posts) {
		for (const tag of post.data.tags) {
			map.set(tag, (map.get(tag) ?? 0) + 1);
		}
	}
	return [...map.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** 按站點時區的年份分組, 新的年份在前。跨年才需要把結果渲染成帶標題的多段。 */
export function groupByYear(posts: Post[]): Array<{ year: number; posts: Post[] }> {
	const map = new Map<number, Post[]>();
	for (const post of posts) {
		const year = Number(formatPostDate(post.data.date).slice(0, 4));
		const list = map.get(year);
		if (list) list.push(post);
		else map.set(year, [post]);
	}
	return [...map.entries()]
		.sort((a, b) => b[0] - a[0])
		.map(([year, yearPosts]) => ({ year, posts: yearPosts }));
}

type Status = Post['data']['status'];

/**
 * 維護狀態的展示元數據。badge 只給「已歸檔」: 它會改變讀者要不要點開;
 * versioned 佔大多數, 在列表裡標出來沒有區分作用, 只在文章頁用一句 staleness 提醒。
 */
export const STATUS_META: Record<Status, { badge?: string; staleness?: string; revision: string }> = {
	evergreen: {
		revision:
			'這篇處於長期維護狀態，源文件放在 GitHub 倉庫裡。發現事實錯誤、版本對不上或結論有出入，歡迎直接提 Issue。',
	},
	versioned: {
		staleness: '內容可能隨版本或政策變化，請留意文中的日期。',
		revision: '發現內容過時或有出入，歡迎在 GitHub 上提 Issue。',
	},
	archived: {
		badge: '已歸檔',
		staleness: '這篇已停止維護，內容可能已過時，請謹慎參考。',
		revision: '這篇已歸檔，源文件還留在 GitHub 倉庫裡，僅作歷史參考。',
	},
};

/**
 * 主題: 站點的一級分類, 少而固定, 每篇必須有且只有一個 (frontmatter `topic`)。
 * 標籤 (`tags`) 是更細的二級關鍵詞, 可以多, 一律英文 slug。
 */
export const TOPICS = {
	engineering: { label: '工程', labelEn: 'Engineering', note: '後端、數據庫、構建、網絡與交付' },
	ai: { label: 'AI', labelEn: 'AI', note: 'AI 編程工具、Agent 與開發者工作流' },
	business: { label: '商業', labelEn: 'Business', note: '商業判斷、戰略與產品，材料來自公開演講與報道' },
	reading: { label: '閱讀', labelEn: 'Reading', note: '一本書一篇的解讀' },
	life: { label: '生活', labelEn: 'Life', note: '年度總結、旅行和日常好物' },
} as const;

export type Topic = keyof typeof TOPICS;

/** 主題及篇數, 按 TOPICS 裡的固定順序, 沒有文章的主題不返回。 */
export function collectTopics(posts: Post[]): Array<{ topic: Topic; count: number }> {
	return (Object.keys(TOPICS) as Topic[])
		.map((topic) => ({ topic, count: posts.filter((p) => p.data.topic === topic).length }))
		.filter((t) => t.count > 0);
}

/**
 * 系列: frontmatter 裡 `series: <key>` 的文章在首頁「最新文章」裡摺疊成一條,
 * 指向系列索引頁, 避免一次發一批時把首頁刷滿。/blog 和標籤頁仍逐篇列出。
 */
export const SERIES: Record<string, { index: string; label: string }> = {
	'digital-payments': { index: 'business/app-store-regions-and-subscription-pricing', label: '日常訂閱與跨境支付' },
	'hn-books': { index: 'reading/hacker-news-book-list', label: '二十本技術人的書' },
};

export type FeedItem = { post: Post; seriesCount?: number };

/** 首頁用的時間線: 同一系列只保留一條 (以系列索引頁代表), 位置取該系列最新一篇。 */
export function collapseSeries(posts: Post[]): FeedItem[] {
	const counts = new Map<string, number>();
	for (const p of posts) {
		const s = p.data.series;
		if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
	}
	const seen = new Set<string>();
	const items: FeedItem[] = [];
	for (const p of posts) {
		const s = p.data.series;
		const meta = s ? SERIES[s] : undefined;
		if (!s || !meta) {
			items.push({ post: p });
			continue;
		}
		const index = posts.find((x) => x.id === meta.index);
		// 索引未發佈時逐篇列出, 不能摺疊到一篇普通成員文章。
		if (!index) {
			items.push({ post: p });
			continue;
		}
		if (seen.has(s)) continue;
		seen.add(s);
		items.push({ post: index, seriesCount: counts.get(s) });
	}
	return items;
}

/** 同主題裡緊挨著的兩篇, posts 需已按時間倒序。prev 是更早的一篇, next 是更新的一篇。 */
export function topicNeighbors(posts: Post[], post: Post): { prev?: Post; next?: Post } {
	const same = posts.filter((p) => p.data.topic === post.data.topic);
	const i = same.findIndex((p) => p.id === post.id);
	return { prev: same[i + 1], next: same[i - 1] };
}
