// 给表格套一层 div.table-scroll: 列多时在容器里横向滚动。
// 不能直接给 table 设 display:block, 那样列少的表格会撑不满正文宽度。
function transform(parent) {
	for (const [i, child] of (parent.children ?? []).entries()) {
		if (child.type === 'element' && child.tagName === 'table') {
			parent.children[i] = {
				type: 'element',
				tagName: 'div',
				properties: { className: ['table-scroll'] },
				children: [child],
			};
			continue;
		}
		transform(child);
	}
}

export default function rehypeTableScroll() {
	return transform;
}
