const LANGUAGE_LABELS = {
	bash: 'Shell',
	css: 'CSS',
	dockerfile: 'Dockerfile',
	graphql: 'GraphQL',
	groovy: 'Groovy',
	html: 'HTML',
	java: 'Java',
	javascript: 'JavaScript',
	js: 'JavaScript',
	json: 'JSON',
	kotlin: 'Kotlin',
	markdown: 'Markdown',
	md: 'Markdown',
	plaintext: 'TEXT',
	py: 'Python',
	python: 'Python',
	sh: 'Shell',
	shell: 'Shell',
	sql: 'SQL',
	text: 'TEXT',
	toml: 'TOML',
	ts: 'TypeScript',
	tsx: 'TSX',
	txt: 'TEXT',
	typescript: 'TypeScript',
	xml: 'XML',
	yaml: 'YAML',
	yml: 'YAML',
	zsh: 'Shell',
};

// 代碼就是正文的一部分, 默認完整顯示。只有超過這個行數的長塊才在有 JS 時收成預覽,
// 底部漸隱加「展開全部」; 無 JS 時照樣全部展開, 不會把內容藏起來。
const LONG_BLOCK_MIN_LINES = 26;

// 不超過這個行數的短塊不要頂欄: 一行命令配一條頂欄, 高度會翻倍。
const BARE_MAX_LINES = 5;

// 純文本 (報錯信息、日誌、命令輸出) 自動換行, 不讓一行報錯被橫向截斷。
const WRAP_LANGUAGES = new Set(['text', 'plaintext', 'txt']);

// 界面文案按文章語言切換: content/en/ 下的英文版用英文。
const LABELS = {
	zh: {
		lines: (n) => `${n} 行`,
		copy: '複製',
		copied: '已複製',
		wrap: '自動換行',
		expand: (n) => `展開全部 ${n} 行`,
		collapse: '收起',
	},
	en: {
		lines: (n) => `${n} lines`,
		copy: 'Copy',
		copied: 'Copied',
		wrap: 'Wrap lines',
		expand: (n) => `Show all ${n} lines`,
		collapse: 'Collapse',
	},
};

// 圖標取自 Lucide (ISC), 線寬與站點頭部圖標一致。
const ICONS = {
	copy: [
		['rect', { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' }],
		['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }],
	],
	check: [['path', { d: 'M20 6 9 17l-5-5' }]],
	wrap: [
		['path', { d: 'm16 16-2 2 2 2' }],
		['path', { d: 'M3 12h15a3 3 0 1 1 0 6h-4' }],
		['path', { d: 'M3 18h7' }],
		['path', { d: 'M3 6h18' }],
	],
};

function icon(name, extraClass) {
	return {
		type: 'element',
		tagName: 'svg',
		properties: {
			className: ['code-block__icon', extraClass].filter(Boolean),
			viewBox: '0 0 24 24',
			width: '14',
			height: '14',
			fill: 'none',
			stroke: 'currentColor',
			strokeWidth: '2',
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
			ariaHidden: 'true',
		},
		children: ICONS[name].map(([tagName, properties]) => ({ type: 'element', tagName, properties, children: [] })),
	};
}

function isElement(node, tagName) {
	return node?.type === 'element' && node.tagName === tagName;
}

function collectText(node) {
	if (!node) return '';
	if (node.type === 'text') return node.value ?? '';
	if (!Array.isArray(node.children)) return '';
	return node.children.map(collectText).join('');
}

function codeLines(pre) {
	const code = pre.children.find((child) => isElement(child, 'code'));
	if (!code) return [''];
	// Shiki 把每行包進 <span class="line">, 換行落在 span 之間的文本節點裡。
	// 必須遞歸收集, 只數頂層文本會把 "a\nb" 數成 1 行。
	return collectText(code).replace(/\n$/, '').split('\n');
}

// 靠空格或製表符對齊的示意圖、對照表: 一換行就散架, 只能橫向滾動。
const isAligned = (lines) => lines.length > 1 && lines.some((line) => /\S {3,}\S|[\u2500-\u257f]|^\s*[|v]\s*$/.test(line));

const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });

function wrap(pre, t) {
	const rawLanguage = String(pre.properties?.dataLanguage ?? 'text').toLowerCase();
	const language = LANGUAGE_LABELS[rawLanguage] ?? rawLanguage.toUpperCase();
	const source = codeLines(pre);
	const lines = source.length;
	const long = lines >= LONG_BLOCK_MIN_LINES;

	const plain = WRAP_LANGUAGES.has(rawLanguage);
	// 短塊和純文本 (語言名沒有信息量) 只留代碼, 複製按鈕浮在右上角
	const bare = lines <= BARE_MAX_LINES || (plain && !long);

	const className = ['code-block'];
	if (bare) className.push('code-block--bare');
	if (lines === 1) className.push('code-block--single');
	if (long) className.push('code-block--long');
	if ((bare || plain) && !isAligned(source)) className.push('code-block--wrap');

	const children = [
		el('div', { className: ['code-block__bar'] }, [
			!bare && el('span', { className: ['code-block__lang'] }, [text(language)]),
			// 行數只對收起的長塊有意義
			long && el('span', { className: ['code-block__lines'] }, [text(t.lines(lines))]),
			// 換行開關只在代碼真的橫向溢出時由腳本顯示出來; 短塊本來就自動換行
			!bare && el(
				'button',
				{ type: 'button', className: ['code-block__btn', 'code-block__wrap'], ariaPressed: 'false', ariaLabel: t.wrap, title: t.wrap },
				[icon('wrap')],
			),
			el(
				'button',
				{ type: 'button', className: ['code-block__btn', 'code-block__copy'], ariaLabel: t.copy, title: t.copy, dataCopied: t.copied },
				[icon('copy', 'code-block__icon--idle'), icon('check', 'code-block__icon--done')],
			),
		].filter(Boolean)),
		text('\n'),
		pre,
	];
	if (long) {
		children.push(
			el(
				'button',
				{ type: 'button', className: ['code-block__expand'], ariaExpanded: 'false', dataCollapse: t.collapse },
				[text(t.expand(lines))],
			),
		);
	}
	return el('div', { className, dataLines: String(lines) }, children);
}

function transformChildren(parent, t) {
	if (!Array.isArray(parent.children)) return;

	parent.children = parent.children.map((child) => {
		if (isElement(child, 'pre') && child.children.some((node) => isElement(node, 'code'))) {
			return wrap(child, t);
		}

		transformChildren(child, t);
		return child;
	});
}

export default function rehypeCodeFold() {
	return (tree, file) => {
		const path = String(file?.path ?? file?.history?.[0] ?? '');
		const lang = /[\\/]content[\\/]en[\\/]/.test(path) ? 'en' : 'zh';
		transformChildren(tree, LABELS[lang]);
	};
}
