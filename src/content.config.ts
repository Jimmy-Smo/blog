import { glob } from 'astro/loaders';
import { defineCollection, z } from 'astro:content';

// 内容层直接指向仓库根部的 content/, 不搬文章。
// 排除: 下划线开头的模板、各目录 README、weekly (留到 V2 单开集合)、en/ (英文版单独成集合)。
const postSchema = ({ image }: { image: () => z.ZodTypeAny }) =>
	z.object({
		title: z.string(),
		description: z.string(),
		/** 新文使用带时区的 ISO 时间；旧文仅日期仍兼容。 */
		date: z.coerce.date(),
		updated: z.coerce.date().optional(),
		/** 主题: 少而固定, 见 src/lib/posts.ts 的 TOPICS。 */
		topic: z.enum(['engineering', 'ai', 'business', 'reading', 'life']),
		tags: z.array(z.string()).default([]),
		status: z.enum(['evergreen', 'versioned', 'archived']).default('evergreen'),
		draft: z.boolean().default(true),
		/** 系列 key, 见 src/lib/posts.ts 的 SERIES。 */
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

// 英文版: content/en/<中文原文同一 id>.md, 只放挑选过的文章。
const en = defineCollection({
	loader: glob({
		base: './content/en',
		pattern: ['**/[^_]*.{md,mdx}', '!**/README.md'],
	}),
	schema: postSchema,
});

export const collections = { blog, en };
