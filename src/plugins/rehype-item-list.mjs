// 物品清单: 把「加粗名称 + 硬换行 + 说明」的无序列表转成 <dl class="item-list">,
// 样式里排成左名称、右说明两栏。Markdown 写法:
//
//   - **闪极小灵充 67W**\
//     体积够小, 出门带这一颗头就够。
//
// 硬换行是作者的显式开关: 整个列表每一项都这样写才转换, 普通的「**术语**: 解释」
// 列表不受影响。源文件在 GitHub 或 RSS 里仍是正常的列表。
const isBlank = (node) => node.type === 'text' && node.value.trim() === '';
const isTag = (node, name) => node?.type === 'element' && node.tagName === name;

function splitItem(li) {
	const nodes = li.children.filter((n) => !isBlank(n));
	// 列表项之间空行时, 内容会多包一层 <p>
	const parts = nodes.length === 1 && isTag(nodes[0], 'p') ? nodes[0].children : li.children;
	const start = parts.findIndex((n) => !isBlank(n));
	if (!isTag(parts[start], 'strong') || !isTag(parts[start + 1], 'br')) return null;
	const detail = parts.slice(start + 2);
	if (detail.every(isBlank)) return null;
	return { name: parts[start].children, detail };
}

const el = (tagName, children, properties = {}) => ({ type: 'element', tagName, properties, children });

function transform(parent) {
	for (const [i, child] of (parent.children ?? []).entries()) {
		if (isTag(child, 'ul')) {
			const items = child.children.filter((n) => isTag(n, 'li')).map(splitItem);
			if (items.length && items.every(Boolean)) {
				parent.children[i] = el(
					'dl',
					items.map(({ name, detail }) => el('div', [el('dt', name), el('dd', detail)])),
					{ className: ['item-list'] },
				);
				continue;
			}
		}
		transform(child);
	}
}

export default function rehypeItemList() {
	return transform;
}
