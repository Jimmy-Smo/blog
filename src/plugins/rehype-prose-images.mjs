// 正文裡的遠程圖片 (R2 圖床) 不走 Astro 優化管線, 輸出的是裸 <img>:
// 沒有 lazy 屬性, 文末配圖也會首屏加載; 沒有 width/height, 圖片加載完成前
// 不佔高度, 正文會跳版 (CLS)。
//
// 這裡在構建期統一補齊:
//   - loading/decoding: 所有正文圖都補, 配圖沒必要搶首屏帶寬。
//   - width/height: 查 src/data/image-sizes.json (npm run img 上傳時記錄),
//     命中則補上, 瀏覽器按屬性預留空間; 沒記錄的圖只補 lazy, 不阻塞構建。
//   - figure: 單獨成段的圖片包成 <figure>; 緊跟著的整段斜體 (*圖注*) 收成 <figcaption>。
//     已知尺寸的豎圖加 is-portrait, 樣式裡收窄, 不讓一張圖佔滿一屏多。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MANIFEST = fileURLToPath(new URL('../data/image-sizes.json', import.meta.url));

const sizes = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

const isBlank = (node) => node.type === 'text' && node.value.trim() === '';

/** 段落裡除空白外只有一個指定標籤時返回它, 否則返回 undefined。 */
function soleChild(node, tagName) {
	if (node?.type !== 'element' || node.tagName !== 'p') return undefined;
	const nodes = node.children.filter((n) => !isBlank(n));
	return nodes.length === 1 && nodes[0].tagName === tagName ? nodes[0] : undefined;
}

function wrapFigures(parent) {
	const { children } = parent;
	for (let i = 0; i < children.length; i++) {
		const img = soleChild(children[i], 'img');
		if (!img) continue;
		let next = i + 1;
		while (next < children.length && isBlank(children[next])) next++;
		const caption = soleChild(children[next], 'em');
		const size = sizes[img.properties.src];
		const figure = {
			type: 'element',
			tagName: 'figure',
			properties: size && size.h > size.w * 1.15 ? { className: ['is-portrait'] } : {},
			children: [img],
		};
		if (caption) {
			figure.children.push({ type: 'element', tagName: 'figcaption', properties: {}, children: caption.children });
		}
		children.splice(i, caption ? next - i + 1 : 1, figure);
	}
}

function transformChildren(parent) {
	if (!Array.isArray(parent.children)) return;
	wrapFigures(parent);

	for (const child of parent.children) {
		if (child.type === 'element' && child.tagName === 'img') {
			child.properties.loading ??= 'lazy';
			child.properties.decoding ??= 'async';
			const size = sizes[child.properties.src];
			if (size) {
				child.properties.width ??= size.w;
				child.properties.height ??= size.h;
			}
		} else {
			transformChildren(child);
		}
	}
}

export default function rehypeProseImages() {
	return transformChildren;
}
