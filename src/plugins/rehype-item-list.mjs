// 物品清單: 把「加粗名稱 + 硬換行 + 說明」的無序列表轉成 <dl class="item-list">,
// 樣式裡排成左名稱、右說明兩欄。Markdown 寫法:
//
//   - **閃極小靈充 67W**\
//     體積夠小, 出門帶這一顆頭就夠。
//
// 硬換行是作者的顯式開關: 整個列表每一項都這樣寫才轉換, 普通的「**術語**: 解釋」
// 列表不受影響。源文件在 GitHub 或 RSS 裡仍是正常的列表。
const isBlank = (node) => node.type === 'text' && node.value.trim() === '';
const isTag = (node, name) => node?.type === 'element' && node.tagName === name;

function splitItem(li) {
	const nodes = li.children.filter((n) => !isBlank(n));
	// 列表項之間空行時, 內容會多包一層 <p>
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
