/**
 * Helpers for the Wayback Machine of the Internet Archive (`web.archive.org`).
 *
 * A snapshot URL has the form `https://web.archive.org/web/<timestamp>[<modifier>]/<original URL>`,
 * where the timestamp is `YYYYMMDDhhmmss` (it may be shorter) and the optional modifier (`id_`,
 * `im_`…) chooses how the archive serves the page. The `id_` modifier returns the original bytes,
 * without the archive toolbar and without rewritten links, which is what a parser needs.
 *
 * This module is dependency-free: the proxy uses it too, to accept only snapshots of allowed sites.
 */

/** Host of the Wayback Machine. */
export const WAYBACK_HOST = 'web.archive.org';

/** A page as the Wayback Machine archived it. */
export interface ArchivedPage {
	/** URL of the page on its own site, e.g. `https://store.playstation.com/es-es/concept/228748`. */
	readonly originalUrl: URL;
	/** Capture timestamp, `YYYYMMDDhhmmss` (possibly shorter). */
	readonly timestamp: string;
}

const SNAPSHOT_PATH = /^\/web\/(\d{1,14})(?:[a-z]{2}_)?\/(.+)$/i;

/**
 * Reads a Wayback Machine snapshot URL.
 * @param url - Any URL.
 * @returns The archived page, or `null` when the URL is not a snapshot of a web page.
 */
export function parseArchivedUrl(url: URL): ArchivedPage | null {
	if (url.hostname.toLowerCase() !== WAYBACK_HOST) return null;
	const match = SNAPSHOT_PATH.exec(url.pathname);
	if (!match) return null;
	const [, timestamp = '', rest = ''] = match;
	// The archive keeps the query of the original URL in its own query string.
	const original = normalizeOriginal(`${decodeURIComponentSafe(rest)}${url.search}`);
	try {
		const originalUrl = new URL(original);
		if (originalUrl.protocol !== 'https:' && originalUrl.protocol !== 'http:') return null;
		originalUrl.protocol = 'https:';
		return {originalUrl, timestamp};
	} catch {
		return null;
	}
}

/**
 * URL of the raw snapshot of a page (`id_` modifier). The archive redirects to the closest
 * capture when there is none at that exact time.
 * @param timestamp - Capture timestamp, `YYYYMMDDhhmmss` (possibly shorter).
 * @param url - Original URL of the page.
 */
export function rawSnapshotUrl(timestamp: string, url: string): string {
	return `https://${WAYBACK_HOST}/web/${timestamp}id_/${url}`;
}

/** Path of the CDX server of the Wayback Machine, which lists the captures of a URL. */
const CDX_PATH = '/cdx/search/cdx';

/** What to ask the CDX server (see {@link cdxQueryUrl}). */
export interface CdxQuery {
	/** URL whose captures are listed, with or without its protocol, e.g. `cdn.example.com/a/b.jpg`. */
	readonly url: string;
	/** `prefix` also lists every URL that starts with `url` (other query strings, other files of a folder). */
	readonly matchType?: 'exact' | 'prefix';
	/** Fields of each row, in order, e.g. `['timestamp', 'original', 'digest']`. */
	readonly fields: readonly string[];
	/** Filters such as `statuscode:200` or `original:.*\.jpg` (a regular expression on a field). */
	readonly filters?: readonly string[];
	/** Most rows to return. */
	readonly limit?: number;
	/**
	 * Rows that follow each other and share this are collapsed into the first one: `digest` (the
	 * same content, the default) or `timestamp:8` (the same day).
	 */
	readonly collapse?: string;
	/** First capture time to list, inclusive, e.g. `YYYYMMDD`. */
	readonly from?: string;
	/** Last capture time to list, inclusive: `YYYYMMDD` covers the whole day. */
	readonly to?: string;
}

/**
 * Address of a query to the CDX server of the Wayback Machine, which lists the captures of a URL
 * as JSON rows (the first row names the fields). Rows of the same content are collapsed when they
 * follow each other (`collapse=digest`), unless the query collapses them by something else.
 */
export function cdxQueryUrl({url, matchType = 'exact', fields, filters = [], limit, collapse = 'digest', from, to}: CdxQuery): string {
	const params = new URLSearchParams({url, output: 'json', fl: fields.join(',')});
	if (matchType !== 'exact') params.set('matchType', matchType);
	for (const filter of filters) params.append('filter', filter);
	params.set('collapse', collapse);
	if (from !== undefined) params.set('from', from);
	if (to !== undefined) params.set('to', to);
	if (limit !== undefined) params.set('limit', String(limit));
	return `https://${WAYBACK_HOST}${CDX_PATH}?${params.toString()}`;
}

/** Path of the counts of captures per month that the calendar of the Wayback Machine draws. */
const SPARKLINE_PATH = '/__wb/sparkline';

/**
 * Address of the counts of captures of one URL per month (the "sparkline" of the calendar of the
 * Wayback Machine). It answers in a second, also when the CDX server is overloaded, but only for
 * that exact URL: another query string is another URL.
 */
export function sparklineUrl(url: string): string {
	const params = new URLSearchParams({output: 'json', url, collection: 'web'});
	return `https://${WAYBACK_HOST}${SPARKLINE_PATH}?${params.toString()}`;
}

/** Captures of a URL in one month (see {@link parseSparkline}). */
export interface MonthlyCaptures {
	/** Month, `YYYYMM`. */
	readonly month: string;
	/** Number of captures in that month. */
	readonly count: number;
}

/**
 * Reads the counts of a sparkline answer: `{"years": {"2021": [3, 7, …12 months]}}`.
 * @returns The months with at least one capture, oldest first; nothing for a malformed answer.
 */
export function parseSparkline(json: string): MonthlyCaptures[] {
	let years: unknown;
	try {
		years = (JSON.parse(json) as {years?: unknown}).years;
	} catch {
		return [];
	}
	if (typeof years !== 'object' || years === null) return [];
	return Object.entries(years)
		.filter(([year, counts]) => /^\d{4}$/.test(year) && Array.isArray(counts))
		.flatMap(([year, counts]) => (counts as unknown[]).map((count, index) => ({
			month: `${year}${String(index + 1).padStart(2, '0')}`,
			count: typeof count === 'number' && Number.isFinite(count) ? count : 0,
		})))
		.filter(({count}) => count > 0)
		.toSorted((a, b) => a.month.localeCompare(b.month));
}

/**
 * The months of captures in the order they are read: the most captures first, down to the
 * fewest, older months first among equals. The archive keeps more, and more complete, pages of
 * the months when a game drew attention (a launch, a season, a sale), which is also when its art
 * changed.
 */
export function monthsByCaptures(months: readonly MonthlyCaptures[]): MonthlyCaptures[] {
	return months.toSorted((a, b) => b.count - a.count || a.month.localeCompare(b.month));
}

/** The months of captures from the most recent to the oldest. */
export function monthsByRecency(months: readonly MonthlyCaptures[]): MonthlyCaptures[] {
	return months.toSorted((a, b) => b.month.localeCompare(a.month));
}

/**
 * Reads the capture times of a CDX answer whose first field is `timestamp` (rows after a header row).
 * @returns The valid times (`YYYYMMDDhhmmss`), in the order of the answer.
 * @throws {SyntaxError} When the answer is not JSON (a cut or HTML answer).
 */
export function parseCaptureTimes(json: string): string[] {
	const rows = JSON.parse(json) as unknown;
	if (!Array.isArray(rows)) return [];
	return rows.slice(1).flatMap((row) => {
		const timestamp: unknown = Array.isArray(row) ? row[0] : undefined;
		return typeof timestamp === 'string' && /^\d{14}$/.test(timestamp) ? [timestamp] : [];
	});
}

/**
 * Host whose captures a query of the archive lists: a CDX query (see {@link cdxQueryUrl}) or the
 * counts of a sparkline (see {@link sparklineUrl}).
 * @param url - Any URL.
 * @returns The host in lower case, or `null` when the URL is not such a query of one path of one host.
 */
export function archiveQueriedHost(url: URL): string | null {
	if (url.hostname.toLowerCase() !== WAYBACK_HOST || (url.pathname !== CDX_PATH && url.pathname !== SPARKLINE_PATH)) return null;
	// One URL per query: no wildcards, no host-wide listings, and a single `url` and `matchType`,
	// so the check never reads another parameter than the one the archive uses.
	const targets = url.searchParams.getAll('url');
	const matchTypes = url.searchParams.getAll('matchType');
	if (targets.length !== 1 || matchTypes.length > 1) return null;
	const [target] = targets;
	const matchType = matchTypes[0] ?? null;
	if (!target || target.includes('*') || matchType === 'domain' || matchType === 'host') return null;
	try {
		const parsed = new URL(normalizeOriginal(target));
		return parsed.pathname.length > 1 ? parsed.hostname.toLowerCase() : null;
	} catch {
		return null;
	}
}

/**
 * Date of a capture timestamp, in UTC (the archive uses UTC).
 * @returns An ISO 8601 date, or `null` when the timestamp is not a valid date.
 */
export function snapshotDate(timestamp: string): string | null {
	const padded = timestamp.padEnd(14, '0');
	const [year, month, day, hour, minute, second] = [0, 4, 6, 8, 10, 12].map((start, index) =>
		Number(padded.slice(start, index === 0 ? 4 : start + 2)),
	);
	const date = new Date(Date.UTC(year, Math.max(0, month - 1), Math.max(1, day), hour, minute, second));
	return Number.isNaN(date.getTime()) || year < 1990 ? null : date.toISOString();
}

/** The archive turns `https://` into `https:/` in some links; it may also drop the protocol. */
function normalizeOriginal(value: string): string {
	if (/^https?:\/\//i.test(value)) return value;
	if (/^https?:\//i.test(value)) return value.replace(/^(https?):\//i, '$1://');
	return `https://${value}`;
}

function decodeURIComponentSafe(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}
