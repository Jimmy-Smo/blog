#!/usr/bin/env node
// 文章發佈工具。frontmatter 用行級正則改寫而不是引 YAML 庫:
// 模板的 frontmatter 結構固定, 這樣能原樣保留註釋、縮進和字段順序。
//
//   npm run post:list                              查看全部文章及發佈狀態
//   npm run post:new -- <topic/slug> "標題"         從模板新建
//   npm run post:publish -- <topic/slug>           只改 draft:false, 保留文章日期
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { comparePostDates, postTimestamp } from '../src/lib/post-dates.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONTENT = join(ROOT, 'content');
const TEMPLATE = join(CONTENT, '_template.md');

const ARTICLE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/;

function articlePath(id) {
	if (!ARTICLE_ID.test(id)) {
		console.error(`文章 ID 格式錯誤: ${id}`);
		console.error('應為小寫 topic/slug, 只使用字母、數字和短橫線。');
		process.exit(1);
	}
	const dest = resolve(CONTENT, `${id}.md`);
	const rel = relative(CONTENT, dest);
	if (rel.startsWith('..') || isAbsolute(rel)) {
		console.error(`文章路徑超出 content/: ${id}`);
		process.exit(1);
	}
	return dest;
}

/** 遞歸收集 content/ 下的正式文章, 跳過 weekly、README 和下劃線開頭的模板。 */
function collect(dir = CONTENT, out = []) {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) {
			if (name !== 'weekly') collect(p, out);
		} else if (/\.mdx?$/.test(name) && !name.startsWith('_') && name !== 'README.md') {
			out.push(p);
		}
	}
	return out;
}

const field = (src, key) => src.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1]?.trim() ?? '';

const bareDate = (value) => value.replace(/^(['"])(.*)\1$/, '$2');

function list() {
	const rows = collect()
		.map((p) => {
			const src = readFileSync(p, 'utf8');
			return {
				id: relative(CONTENT, p).replace(/\.mdx?$/, ''),
				draft: field(src, 'draft') === 'true',
				date: field(src, 'date'),
				status: field(src, 'status') || 'evergreen',
				title: field(src, 'title'),
			};
		})
		.sort((a, b) => Number(b.draft) - Number(a.draft) || comparePostDates(new Date(bareDate(a.date)), new Date(bareDate(b.date)), a.id, b.id));

	const pub = rows.filter((r) => !r.draft).length;
	console.log(`\n${rows.length} 篇 · 已發佈 ${pub} · 草稿 ${rows.length - pub}\n`);
	for (const r of rows) {
		const flag = r.draft ? '\x1b[33m草稿\x1b[0m' : '\x1b[32m已發佈\x1b[0m';
		console.log(`  ${flag}  ${r.date}  ${r.id.padEnd(46)} ${r.title}`);
	}
	if (rows.length - pub > 0) {
		console.log(`\n發佈某篇: npm run post:publish -- <topic/slug>`);
	}
	console.log();
}

function create(id, title) {
	if (!id || !title) {
		console.error('用法: npm run post:new -- <topic/slug> "標題"');
		process.exit(1);
	}
	const dest = articlePath(id);
	if (existsSync(dest)) {
		console.error(`已存在: ${relative(ROOT, dest)}`);
		process.exit(1);
	}
	mkdirSync(dirname(dest), { recursive: true });

	const d = postTimestamp();
	const src = readFileSync(TEMPLATE, 'utf8')
		.replace(/^title:.*$/m, `title: ${title}`)
		.replace(/^date:.*$/m, `date: ${d}`)
		.replace(/^updated:.*$/m, `updated: ${d}`);

	writeFileSync(dest, src);
	console.log(`已創建 ${relative(ROOT, dest)}`);
	console.log(`  寫完後發佈: npm run post:publish -- ${id}`);
}

function publish(id) {
	if (!id) {
		console.error('用法: npm run post:publish -- <topic/slug>');
		process.exit(1);
	}
	const dest = articlePath(id);
	if (!existsSync(dest)) {
		console.error(`找不到: ${relative(ROOT, dest)}`);
		process.exit(1);
	}
	const src = readFileSync(dest, 'utf8');
	if (field(src, 'draft') === 'false') {
		console.log(`${id} 已是發佈狀態, 未改動。`);
		return;
	}

	writeFileSync(
		dest,
		src.replace(/^draft:.*$/m, 'draft: false'),
	);

	console.log(`${id} → draft: false, date/updated 保持不變\n`);
	console.log('發佈前請自檢:');
	console.log('  [ ] 無密鑰、內部信息、未脫敏數據');
	console.log('  [ ] 版本敏感內容已標註版本與核驗日期');
	console.log('  [ ] 圖片走 R2 圖床 (npm run img)，無桌面絕對路徑');
	console.log('\n然後: npm run build 驗證 → 提交 → 合併到 main 自動部署');
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'list') list();
else if (cmd === 'new') create(rest[0], rest.slice(1).join(' '));
else if (cmd === 'publish') publish(rest[0]);
else {
	console.error('用法: node scripts/posts.mjs <list|new|publish> [參數...]');
	process.exit(1);
}
