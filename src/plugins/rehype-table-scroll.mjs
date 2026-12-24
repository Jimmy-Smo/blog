// 給表格套一層 div.table-scroll: 列多時在容器裡橫向滾動。
// 不能直接給 table 設 display:block, 那樣列少的表格會撐不滿正文寬度。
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
