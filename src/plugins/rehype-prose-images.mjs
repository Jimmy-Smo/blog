// 正文里的远程图片 (R2 图床) 不走 Astro 优化管线, 输出的是裸 <img>:
// 没有 lazy 属性, 文末配图也会首屏加载; 没有 width/height, 图片加载完成前
// 不占高度, 正文会跳版 (CLS)。
//
// 这里在构建期统一补齐:
//   - loading/decoding: 所有正文图都补, 配图没必要抢首屏带宽。
//   - width/height: 查 src/data/image-sizes.json (npm run img 上传时记录),
//     命中则补上, 浏览器按属性预留空间; 没记录的图只补 lazy, 不阻塞构建。
//   - figure: 单独成段的图片包成 <figure>; 紧跟着的整段斜体 (*图注*) 收成 <figcaption>。
//     已知尺寸的竖图加 is-portrait, 样式里收窄, 不让一张图占满一屏多。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MANIFEST = fileURLToPath(new URL('../data/image-sizes.json', import.meta.url));

const sizes = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

const isBlank = (node) => node.type === 'text' && node.value.trim() === '';

/** 段落里除空白外只有一个指定标签时返回它, 否则返回 undefined。 */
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
