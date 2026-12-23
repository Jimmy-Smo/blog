import { getCollection, type CollectionEntry } from 'astro:content';
import { comparePostDates, formatPostDate } from './post-dates.mjs';

export type Post = CollectionEntry<'blog'>;
export type EnPost = CollectionEntry<'en'>;

/**
 * 已发布文章, 按完整文章时间倒序。
 * draft 只在生产构建时过滤——`astro dev` 里仍能预览草稿。
 */
export async function getPublishedPosts(): Promise<Post[]> {
	const posts = await getCollection('blog', ({ data }) => !data.draft || !import.meta.env.PROD);
	return posts.sort((a, b) => comparePostDates(a.data.date, b.data.date, a.id, b.id));
}

/** 英文版文章, 和中文同样的草稿规则, 按完整文章时间倒序。 */
export async function getEnglishPosts(): Promise<EnPost[]> {
	const posts = await getCollection('en', ({ data }) => !data.draft || !import.meta.env.PROD);
	return posts.sort((a, b) => comparePostDates(a.data.date, b.data.date, a.id, b.id));
}

/** 有英文版的中文文章 id 集合。 */
export async function getTranslatedIds(): Promise<Set<string>> {
	return new Set((await getEnglishPosts()).map((p) => p.id));
}

/** 汇总标签及出现次数, 按数量倒序。 */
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

/** 按站点时区的年份分组, 新的年份在前。跨年才需要把结果渲染成带标题的多段。 */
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
 * 维护状态的展示元数据。badge 只给「已归档」: 它会改变读者要不要点开;
 * versioned 占大多数, 在列表里标出来没有区分作用, 只在文章页用一句 staleness 提醒。
 */
export const STATUS_META: Record<Status, { badge?: string; staleness?: string; revision: string }> = {
	evergreen: {
		revision:
			'这篇处于长期维护状态，源文件放在 GitHub 仓库里。发现事实错误、版本对不上或结论有出入，欢迎直接提 Issue。',
	},
	versioned: {
		staleness: '内容可能随版本或政策变化，请留意文中的日期。',
		revision: '发现内容过时或有出入，欢迎在 GitHub 上提 Issue。',
	},
	archived: {
		badge: '已归档',
		staleness: '这篇已停止维护，内容可能已过时，请谨慎参考。',
		revision: '这篇已归档，源文件还留在 GitHub 仓库里，仅作历史参考。',
	},
};

/**
 * 主题: 站点的一级分类, 少而固定, 每篇必须有且只有一个 (frontmatter `topic`)。
 * 标签 (`tags`) 是更细的二级关键词, 可以多, 一律英文 slug。
 */
export const TOPICS = {
	engineering: { label: '工程', labelEn: 'Engineering', note: '后端、数据库、构建、网络与交付' },
	ai: { label: 'AI', labelEn: 'AI', note: 'AI 编程工具、Agent 与开发者工作流' },
	business: { label: '商业', labelEn: 'Business', note: '商业判断、战略与产品，材料来自公开演讲与报道' },
	reading: { label: '阅读', labelEn: 'Reading', note: '一本书一篇的解读' },
	life: { label: '生活', labelEn: 'Life', note: '年度总结、旅行和日常好物' },
} as const;

export type Topic = keyof typeof TOPICS;

/** 主题及篇数, 按 TOPICS 里的固定顺序, 没有文章的主题不返回。 */
export function collectTopics(posts: Post[]): Array<{ topic: Topic; count: number }> {
	return (Object.keys(TOPICS) as Topic[])
		.map((topic) => ({ topic, count: posts.filter((p) => p.data.topic === topic).length }))
		.filter((t) => t.count > 0);
}

/**
 * 系列: frontmatter 里 `series: <key>` 的文章在首页「最新文章」里折叠成一条,
 * 指向系列索引页, 避免一次发一批时把首页刷满。/blog 和标签页仍逐篇列出。
 */
export const SERIES: Record<string, { index: string; label: string }> = {
	'digital-payments': { index: 'business/app-store-regions-and-subscription-pricing', label: '日常订阅与跨境支付' },
	'hn-books': { index: 'reading/hacker-news-book-list', label: '二十本技术人的书' },
};

export type FeedItem = { post: Post; seriesCount?: number };

/** 首页用的时间线: 同一系列只保留一条 (以系列索引页代表), 位置取该系列最新一篇。 */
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
		// 索引未发布时逐篇列出, 不能折叠到一篇普通成员文章。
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

/** 同主题里紧挨着的两篇, posts 需已按时间倒序。prev 是更早的一篇, next 是更新的一篇。 */
export function topicNeighbors(posts: Post[], post: Post): { prev?: Post; next?: Post } {
	const same = posts.filter((p) => p.data.topic === post.data.topic);
	const i = same.findIndex((p) => p.id === post.id);
	return { prev: same[i + 1], next: same[i - 1] };
}
