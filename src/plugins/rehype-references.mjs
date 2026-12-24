function textContent(node) {
	return node.value ?? node.children?.map(textContent).join('') ?? '';
}

// 僅包裝參考章節, 到下一個 h1/h2 為止, 避免影響正文和後續章節。
export default function rehypeReferences() {
	return (tree) => {
		for (let i = 0; i < tree.children.length; i++) {
			const heading = tree.children[i];
			if (heading.tagName !== 'h2' || !/^(?:[參参]考(?:[資资]料)?|References)$/i.test(textContent(heading).trim())) continue;
			let end = i + 1;
			while (end < tree.children.length && !/^h[12]$/.test(tree.children[end].tagName)) end++;
			const children = tree.children.slice(i, end);
			for (const child of children) {
				if (child.tagName === 'ul') child.tagName = 'ol';
			}
			tree.children.splice(i, end - i, {
				type: 'element',
				tagName: 'section',
				properties: { className: ['references'] },
				children,
			});
		}
	};
}
