
const MINUTES = 60;
const HOURS = 60 * MINUTES;
const DAYS = 24 * HOURS;
const WEEKS = 7 * DAYS;
const MONTHS = 30 * DAYS;
const YEARS = 365 * DAYS;

/**
 * Format an amount of seconds as a string in the format `
 * @param {number} seconds
 * @returns {string}
 */
export function formatTimeAgo(seconds) {
	switch (true) {
		case seconds < 0:
			return 'never';
		case seconds < 2:
			return 'a second ago';
		case seconds < 2 * MINUTES:
			return Math.floor(seconds) + ' seconds ago';
		case seconds < 2 * HOURS:
			return Math.floor(seconds / MINUTES) + ' minutes ago';
		case seconds < 2 * DAYS:
			return Math.floor(seconds / HOURS) + ' hours ago';
		case seconds < 2 * WEEKS:
			return Math.floor(seconds / DAYS) + ' days ago';
		case seconds < 2 * MONTHS:
			return Math.floor(seconds / WEEKS) + ' weeks ago';
		case seconds < 2 * YEARS:
			return Math.floor(seconds / MONTHS) + ' months ago';
		default:
			return Math.floor(seconds / YEARS) + ' years ago';
	}
}

/**
 * Format a number with thousands separators. The locale is fixed, so that server and browser render the same text.
 * @param {number} value
 * @returns {string}
 */
export function formatNumber(value) {
	return value.toLocaleString('en-US');
}

/**
 * @param {number} count
 * @param {string} noun The singular form of a noun with a regular plural.
 * @returns {string}
 */
export function pluralize(count, noun) {
	return `${formatNumber(count)} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * Format an amount of bytes with a binary unit.
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
	if (!Number.isFinite(bytes) || bytes < 1) {
		return '0 B';
	}
	const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
	const exponent = Math.min(Math.floor(Math.log2(bytes) / 10), units.length - 1);
	const value = bytes / 1024 ** exponent;
	return `${exponent === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}
