/** 文章日曆日期統一使用臺北時區，排序使用完整時間戳。 */
export const SITE_TIME_ZONE = 'Asia/Taipei';

const formatter = new Intl.DateTimeFormat('en-CA', {
	timeZone: SITE_TIME_ZONE,
	year: 'numeric', month: '2-digit', day: '2-digit',
	hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** @param {Date} date */
function parts(date) {
	return Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
}

/** @param {Date} date */
export function formatPostDate(date) {
	const p = parts(date);
	return `${p.year}-${p.month}-${p.day}`;
}

/** 新文章記錄到秒，並顯式保留 +08:00，避免依賴運行構建的機器時區。
 * @param {Date} [date]
 */
export function postTimestamp(date = new Date()) {
	const p = parts(date);
	return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}+08:00`;
}

/** 同一時刻的文章按 ID 穩定排序，不偽造同批發布時間的先後。
 * @param {Date} a
 * @param {Date} b
 * @param {string} aId
 * @param {string} bId
 */
export function comparePostDates(a, b, aId, bId) {
	return b.valueOf() - a.valueOf() || (aId < bId ? -1 : aId > bId ? 1 : 0);
}
