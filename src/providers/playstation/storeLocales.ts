/**
 * Locales of the PlayStation sites, as they appear in their URLs: a language, an optional script
 * and a region, in lower case (`es-es`, `ja-jp`, `zh-hant-hk`).
 */

/** Regular expression source of a locale segment. */
const LOCALE_SOURCE = '[a-z]{2}(?:-[a-z]{4})?-[a-z]{2}';

/** A whole string that is a PlayStation locale. */
const LOCALE_PATTERN = new RegExp(`^${LOCALE_SOURCE}$`, 'i');

/** The locale segment at the start of a URL path (`/ja-jp/…`). */
const LEADING_LOCALE = new RegExp(`^/(${LOCALE_SOURCE})(?:/|$)`, 'i');

/** Optional locale segment followed by a slash, to build path patterns (`/<locale>/concept/…`). */
export const OPTIONAL_LOCALE_SEGMENT = `(?:${LOCALE_SOURCE}/)?`;

/**
 * Stores read to find the art of a game in other languages, one per language that has a store
 * of its own. Several stores share the same art (for example most of Europe and the Americas),
 * and the duplicates are hidden afterwards; the list stays wide so that no language-specific
 * art is missed (a Spanish or a German logo, an Arabic edition…).
 */
export const REGIONAL_STORE_LOCALES: readonly string[] = [
	'en-us',
	'en-gb',
	'es-es',
	'es-mx',
	'fr-fr',
	'fr-ca',
	'de-de',
	'it-it',
	'pt-br',
	'pt-pt',
	'nl-nl',
	'pl-pl',
	'ru-ru',
	'tr-tr',
	'ar-ae',
	'ja-jp',
	'ko-kr',
	'zh-hant-hk',
	'zh-hant-tw',
	'zh-hans-hk',
	'zh-hans-cn',
	'en-sg',
	'th-th',
];

/**
 * Locale of a PlayStation URL.
 * @param url - Store or PlayStation.com URL.
 * @returns The locale in lower case, or `null` when the path has none.
 */
export function playStationLocaleOf(url: URL): string | null {
	return LEADING_LOCALE.exec(url.pathname)?.[1]?.toLowerCase() ?? null;
}

/**
 * Tells whether a string is a PlayStation locale.
 * @param value - Any text.
 */
export function isPlayStationLocale(value: string): boolean {
	return LOCALE_PATTERN.test(value);
}

/**
 * BCP 47 tag of a PlayStation locale, e.g. `zh-Hant-HK` for `zh-hant-hk`.
 * @param locale - PlayStation locale.
 */
export function toLanguageTag(locale: string): string {
	return locale
		.split('-')
		.map((part, index) => (index === 0 ? part.toLowerCase() : part.length === 4 ? part[0].toUpperCase() + part.slice(1).toLowerCase() : part.toUpperCase()))
		.join('-');
}
