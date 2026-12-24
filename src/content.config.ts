import { glob } from 'astro/loaders';
import { defineCollection, z } from 'astro:content';

// 內容層直接指向倉庫根部的 content/, 不搬文章。
// 排除: 下劃線開頭的模板、各目錄 README、weekly (留到 V2 單開集合)、en/ (英文版單獨成集合)。
const postSchema = ({ image }: { image: () => z.ZodTypeAny }) =>
	z.object({
		title: z.string(),
		description: z.string(),
		/** 新文使用帶時區的 ISO 時間；舊文僅日期仍兼容。 */
		date: z.coerce.date(),
		updated: z.coerce.date().optional(),
		/** 主題: 少而固定, 見 src/lib/posts.ts 的 TOPICS。 */
		topic: z.enum(['engineering', 'ai', 'business', 'reading', 'life']),
		tags: z.array(z.string()).default([]),
		status: z.enum(['evergreen', 'versioned', 'archived']).default('evergreen'),
		draft: z.boolean().default(true),
		/** 系列 key, 見 src/lib/posts.ts 的 SERIES。 */
		series: z.string().optional(),
		heroImage: z.optional(image()),
	});

const blog = defineCollection({
	loader: glob({
		base: './content',
		pattern: ['**/[^_]*.{md,mdx}', '!**/README.md', '!weekly/**', '!en/**'],
	}),
	schema: postSchema,
});

// 英文版: content/en/<中文原文同一 id>.md, 只放挑選過的文章。
const en = defineCollection({
	loader: glob({
		base: './content/en',
		pattern: ['**/[^_]*.{md,mdx}', '!**/README.md'],
	}),
	schema: postSchema,
});

export const collections = { blog, en };
