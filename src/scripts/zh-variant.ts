// 繁簡轉換與語言下拉菜單:
// 站點以繁體中文為默認源碼, 只有在用戶切換到簡體 (或已記住簡體偏好) 時才動態加載
// opencc-js/t2cn 詞典, 默認繁體與英文讀者零額外下載。

const STORAGE_KEY = 'zh-variant';
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP', 'TEXTAREA', 'NOSCRIPT']);
const CONVERT_ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'data-copied', 'data-collapse', 'data-expand'] as const;

type ConverterFn = (text: string) => string;
type ZhVariant = 'tc' | 'sc';

let converterPromise: Promise<ConverterFn> | null = null;
let observer: MutationObserver | null = null;
let isMutating = false;

const textOriginals = new WeakMap<Text, string>();
const trackedTexts = new Set<Text>();
const attrOriginals = new WeakMap<Element, Map<string, string>>();
const trackedElements = new Set<Element>();
let originalDocTitle: string | null = null;
let originalMetaDesc: string | null = null;

function readStoredVariant(): ZhVariant {
	try {
		return localStorage.getItem(STORAGE_KEY) === 'sc' ? 'sc' : 'tc';
	} catch {
		return 'tc';
	}
}

function writeStoredVariant(variant: ZhVariant) {
	try {
		if (variant === 'sc') localStorage.setItem(STORAGE_KEY, 'sc');
		else localStorage.removeItem(STORAGE_KEY);
	} catch {}
}

function loadConverter(): Promise<ConverterFn> {
	if (!converterPromise) {
		converterPromise = import('opencc-js/t2cn').then((mod) => {
			const create = mod.Converter ?? mod.default?.Converter;
			return create({ from: 'tw', to: 'cn' });
		});
	}
	return converterPromise;
}

function shouldSkipElement(el: Element): boolean {
	if (SKIP_TAGS.has(el.tagName)) return true;
	if (el.hasAttribute('data-no-convert')) return true;
	const lang = el.getAttribute('lang');
	if (lang && !lang.toLowerCase().startsWith('zh')) return true;
	return false;
}

function isInsideSkipped(node: Node): boolean {
	let cur: Node | null = node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode;
	while (cur && cur.nodeType === Node.ELEMENT_NODE) {
		if (shouldSkipElement(cur as Element)) return true;
		cur = cur.parentNode;
	}
	return false;
}

function convertSubtree(root: Node, convert: ConverterFn) {
	if (root.nodeType === Node.TEXT_NODE) {
		const textNode = root as Text;
		if (isInsideSkipped(textNode)) return;
		const val = textNode.nodeValue;
		if (!val || !val.trim()) return;
		if (!textOriginals.has(textNode)) {
			textOriginals.set(textNode, val);
			trackedTexts.add(textNode);
		}
		const src = textOriginals.get(textNode)!;
		const next = convert(src);
		if (textNode.nodeValue !== next) textNode.nodeValue = next;
		return;
	}

	if (root.nodeType !== Node.ELEMENT_NODE) return;
	const el = root as Element;
	if (shouldSkipElement(el)) return;

	for (const attr of CONVERT_ATTRS) {
		if (!el.hasAttribute(attr)) continue;
		const current = el.getAttribute(attr);
		if (!current) continue;
		let map = attrOriginals.get(el);
		if (!map) {
			map = new Map();
			attrOriginals.set(el, map);
			trackedElements.add(el);
		}
		if (!map.has(attr)) map.set(attr, current);
		const next = convert(map.get(attr)!);
		if (current !== next) el.setAttribute(attr, next);
	}

	for (const child of el.childNodes) {
		convertSubtree(child, convert);
	}
}

function startObserver(convert: ConverterFn) {
	if (observer || !document.body) return;
	observer = new MutationObserver((records) => {
		if (isMutating) return;
		isMutating = true;
		try {
			for (const rec of records) {
				for (const node of rec.addedNodes) {
					convertSubtree(node, convert);
				}
			}
		} finally {
			isMutating = false;
		}
	});
	observer.observe(document.body, { childList: true, subtree: true });
}

function stopObserver() {
	if (!observer) return;
	observer.disconnect();
	observer = null;
}

async function applySimplified() {
	const root = document.documentElement;
	root.lang = 'zh-CN';
	root.dataset.zhVariant = 'sc';
	syncMenuUI('sc');

	let convert: ConverterFn;
	try {
		convert = await loadConverter();
	} catch {
		delete root.dataset.zhPending;
		return;
	}
	// 異步加載期間用戶可能已切回繁體, 這裡再核對一次
	if (root.dataset.zhVariant !== 'sc') {
		delete root.dataset.zhPending;
		return;
	}

	isMutating = true;
	try {
		if (originalDocTitle === null) originalDocTitle = document.title;
		document.title = convert(originalDocTitle);

		const desc = document.querySelector('meta[name="description"]');
		if (desc) {
			if (originalMetaDesc === null) originalMetaDesc = desc.getAttribute('content') ?? '';
			desc.setAttribute('content', convert(originalMetaDesc));
		}

		if (document.body) convertSubtree(document.body, convert);
	} finally {
		isMutating = false;
		delete root.dataset.zhPending;
	}
	startObserver(convert);
}

function restoreTraditional() {
	stopObserver();
	const root = document.documentElement;
	root.lang = 'zh-Hant';
	delete root.dataset.zhVariant;
	delete root.dataset.zhPending;
	syncMenuUI('tc');

	isMutating = true;
	try {
		if (originalDocTitle !== null) document.title = originalDocTitle;
		const desc = document.querySelector('meta[name="description"]');
		if (desc && originalMetaDesc !== null) desc.setAttribute('content', originalMetaDesc);

		for (const node of trackedTexts) {
			if (!node.isConnected) {
				trackedTexts.delete(node);
				continue;
			}
			const orig = textOriginals.get(node);
			if (orig !== undefined && node.nodeValue !== orig) {
				node.nodeValue = orig;
			}
		}

		for (const el of trackedElements) {
			if (!el.isConnected) {
				trackedElements.delete(el);
				continue;
			}
			const map = attrOriginals.get(el);
			if (!map) continue;
			for (const [attr, orig] of map) {
				if (el.getAttribute(attr) !== orig) el.setAttribute(attr, orig);
			}
		}
	} finally {
		isMutating = false;
	}
}

function syncMenuUI(variant: ZhVariant) {
	const menu = document.querySelector<HTMLElement>('.lang-menu');
	if (!menu || menu.dataset.pageLang !== 'zh') return;

	const tcLabel = menu.querySelector<HTMLElement>('.lang-switch__label--tc');
	const scLabel = menu.querySelector<HTMLElement>('.lang-switch__label--sc');
	if (tcLabel) tcLabel.setAttribute('aria-hidden', String(variant === 'sc'));
	if (scLabel) scLabel.setAttribute('aria-hidden', String(variant !== 'sc'));

	menu.querySelectorAll<HTMLElement>('[data-zh-variant]').forEach((item) => {
		const active = item.dataset.zhVariant === variant;
		item.classList.toggle('is-active', active);
		item.setAttribute('aria-checked', String(active));
	});
}

function initLanguageMenu() {
	const menu = document.querySelector<HTMLElement>('.lang-menu');
	if (!menu) return;

	const toggle = menu.querySelector<HTMLButtonElement>('#lang-toggle');
	const popover = menu.querySelector<HTMLElement>('#lang-popover');
	if (!toggle || !popover) return;

	const isZhPage = menu.dataset.pageLang === 'zh';
	const items = () => Array.from(popover.querySelectorAll<HTMLElement>('.lang-option'));

	function isOpen() {
		return !popover!.hidden;
	}

	function openMenu(focusSelected = false) {
		popover!.hidden = false;
		toggle!.setAttribute('aria-expanded', 'true');
		if (focusSelected) {
			const list = items();
			const active = list.find((el) => el.getAttribute('aria-checked') === 'true') ?? list[0];
			active?.focus();
		}
	}

	function closeMenu(restoreFocus = false) {
		if (!isOpen()) return;
		popover!.hidden = true;
		toggle!.setAttribute('aria-expanded', 'false');
		if (restoreFocus) toggle!.focus();
	}

	toggle.addEventListener('click', (e) => {
		e.stopPropagation();
		if (isOpen()) closeMenu(false);
		else openMenu(false);
	});

	toggle.addEventListener('keydown', (e) => {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			openMenu(true);
		}
	});

	popover.addEventListener('keydown', (e) => {
		const list = items();
		const idx = list.indexOf(document.activeElement as HTMLElement);
		if (e.key === 'Escape') {
			e.preventDefault();
			closeMenu(true);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			list[(idx + 1) % list.length]?.focus();
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			list[(idx - 1 + list.length) % list.length]?.focus();
		} else if (e.key === 'Home') {
			e.preventDefault();
			list[0]?.focus();
		} else if (e.key === 'End') {
			e.preventDefault();
			list[list.length - 1]?.focus();
		} else if (e.key === 'Tab') {
			closeMenu(false);
		}
	});

	popover.addEventListener('click', (e) => {
		const option = (e.target as HTMLElement).closest<HTMLElement>('.lang-option');
		if (!option) return;

		const variant = option.dataset.zhVariant as ZhVariant | undefined;
		if (variant) {
			writeStoredVariant(variant);
			if (isZhPage) {
				e.preventDefault();
				if (variant === 'sc') void applySimplified();
				else restoreTraditional();
				closeMenu(true);
				return;
			}
			// 英文頁點擊 繁體中文 / 简体中文 時, 已先寫好偏好, 交給 <a href> 正常跳轉
		} else {
			closeMenu(false);
		}
	});

	document.addEventListener('click', (e) => {
		if (isOpen() && !menu.contains(e.target as Node)) closeMenu(false);
	});

	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && isOpen()) closeMenu(true);
	});

	// 頂欄滾動隱藏時順手關掉菜單, 避免浮層懸空
	window.addEventListener(
		'scroll',
		() => {
			if (isOpen() && document.querySelector('.site-header.is-hidden')) {
				closeMenu(false);
			}
		},
		{ passive: true },
	);

	// 中文頁初始化: 恢復用戶之前選過的簡體偏好
	if (isZhPage) {
		const stored = readStoredVariant();
		syncMenuUI(stored);
		if (stored === 'sc') {
			void applySimplified();
		}
	}
}

initLanguageMenu();
