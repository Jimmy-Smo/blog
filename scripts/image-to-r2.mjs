#!/usr/bin/env node
// 把本地圖片壓成 WebP 上傳到 R2 圖床, 輸出可直接粘貼的 Markdown。
//
// 用法:
//   npm run img -- <article-slug> <圖片...>
//   npm run img -- jvm/oom-diagnostics ~/Desktop/heapdump.png
//   → https://img.jimmy42x.com/images/2026/08/jvm/oom-diagnostics/heapdump.a1b2c3d4.webp
//
// 與手寫 wrangler 命令相比, 這裡多做了三件事:
//   1. 縮到 MAX_WIDTH 以內並轉 WebP —— 原始截圖動輒幾 MB, 直接傳是浪費。
//   2. 文件名帶內容哈希 —— 圖片帶 immutable 緩存頭, 同名覆蓋在 CDN 過期前不會生效。
//      哈希讓"改圖"自動變成新 key, 同時讓"重傳同一張圖"天然冪等。
//   3. 上傳後回讀公開 URL 校驗 —— 確認真的寫到了線上而不是本地模擬存儲。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync, statSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';

import { IMAGE_HOST } from '../src/consts.ts';

const BUCKET = 'blog-assets';
const QUALITY = 82; // 82 對截圖和照片都夠用
const MAX_WIDTH = 1600; // 博客正文寬 720px, 2x 屏也用不到更大

const [slug, ...images] = process.argv.slice(2);

if (!slug || images.length === 0) {
	console.error('用法: npm run img -- <article-slug> <圖片...>');
	console.error('例如: npm run img -- jvm/oom-diagnostics ~/Desktop/heap.png');
	process.exit(1);
}

const now = new Date();
const prefix = `images/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${slug}`;
const work = mkdtempSync(join(tmpdir(), 'img-r2-'));

try {
	const results = [];

	for (const src of images) {
		if (!existsSync(src)) {
			console.error(`跳過: ${src} 不存在`);
			continue;
		}

		const name = basename(src, extname(src));
		const meta = await sharp(src).metadata();

		// withoutEnlargement: 小圖保持原尺寸, 不要放大糊掉
		const buf = await sharp(src)
			.resize({ width: MAX_WIDTH, withoutEnlargement: true })
			.webp({ quality: QUALITY, effort: 6 })
			.toBuffer();

		const hash = createHash('sha256').update(buf).digest('hex').slice(0, 8);
		const file = `${name}.${hash}.webp`;
		const key = `${prefix}/${file}`;
		const local = join(work, file);
		writeFileSync(local, buf);

		// 轉碼後的真實尺寸 (resize 取整後再算比例會有半像素誤差), 記進清單。
		const out = await sharp(buf).metadata();

		const before = statSync(src).size;
		const pct = before ? ` (-${Math.round((1 - buf.length / before) * 100)}%)` : '';
		console.log(
			`==> ${basename(src)}  ${meta.width}×${meta.height} → ` +
				`${Math.min(meta.width ?? 0, MAX_WIDTH)}px, ` +
				`${(before / 1024).toFixed(0)}KB → ${(buf.length / 1024).toFixed(0)}KB${pct}`,
		);

		// --remote 必須加: 不加的話 wrangler 只寫本地模擬存儲, 線上什麼都沒有。
		// env -u all_proxy: wrangler 的 undici 不認 socks5 代理, 會直接 fetch failed。
		execFileSync(
			'env',
			[
				'-u',
				'all_proxy',
				'npx',
				'wrangler',
				'r2',
				'object',
				'put',
				`${BUCKET}/${key}`,
				`--file=${local}`,
				'--content-type=image/webp',
				'--cache-control=public, max-age=31536000, immutable',
				'--remote',
			],
			{ stdio: ['ignore', 'ignore', 'inherit'] },
		);

		const url = `${IMAGE_HOST}/${key}`;
		const res = await fetch(url, { method: 'HEAD' });
		if (!res.ok) {
			console.error(`    ⚠ 上傳後回讀失敗: ${res.status} ${url}`);
		}
		results.push({ name, url, w: out.width, h: out.height });
		console.log(`    ✓ ${url}`);
	}

	// 尺寸清單: rehype-prose-images 構建時讀它給 <img> 補 width/height,
	// 瀏覽器能預留高度, 正文不跳版。URL 帶內容哈希, 舊條目留著無害。
	const manifestPath = new URL('../src/data/image-sizes.json', import.meta.url);
	const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
	for (const { url, w, h } of results) if (w && h) manifest[url] = { w, h };
	writeFileSync(manifestPath, `${JSON.stringify(manifest, null, '\t')}\n`);

	if (results.length > 0) {
		console.log('\n==> 可直接粘貼到文章:\n');
		for (const { name, url } of results) console.log(`![${name}](${url})`);
	}
} finally {
	rmSync(work, { recursive: true, force: true });
}
