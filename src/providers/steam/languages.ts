/**
 * Languages of the Steam store. The store art can be localised per language (a translated logo,
 * a capsule with the Chinese title), not per country, so each language is one "store" of the
 * search in other regions. Each one gets a store locale with a country, which places it in a
 * region of the interface; the country is the one that usually goes with the language.
 */
const LANGUAGE_LOCALES = {
	english: 'en-us',
	latam: 'es-419',
	brazilian: 'pt-br',
	spanish: 'es-es',
	french: 'fr-fr',
	german: 'de-de',
	italian: 'it-it',
	dutch: 'nl-nl',
	portuguese: 'pt-pt',
	polish: 'pl-pl',
	czech: 'cs-cz',
	hungarian: 'hu-hu',
	romanian: 'ro-ro',
	bulgarian: 'bg-bg',
	greek: 'el-gr',
	danish: 'da-dk',
	finnish: 'fi-fi',
	norwegian: 'nb-no',
	swedish: 'sv-se',
	russian: 'ru-ru',
	ukrainian: 'uk-ua',
	turkish: 'tr-tr',
	arabic: 'ar-sa',
	japanese: 'ja-jp',
	koreana: 'ko-kr',
	schinese: 'zh-hans-cn',
	tchinese: 'zh-hant-tw',
	thai: 'th-th',
	vietnamese: 'vi-vn',
	indonesian: 'id-id',
} as const satisfies Record<string, string>;

/** API name of a Steam language, e.g. `schinese`. */
export type SteamLanguage = keyof typeof LANGUAGE_LOCALES;

/** Language of the store when the link names none. Its art is the base art of every game. */
export const DEFAULT_STEAM_LANGUAGE: SteamLanguage = 'english';

/** Every language of the store, in display order. */
export const STEAM_LANGUAGES = Object.keys(LANGUAGE_LOCALES) as readonly SteamLanguage[];

/** Store locales of the search in other regions, in display order. */
export const STEAM_STORE_LOCALES: readonly string[] = STEAM_LANGUAGES.map((language) => LANGUAGE_LOCALES[language]);

/** @returns `true` for an API name of a Steam language. */
export function isSteamLanguage(value: string): value is SteamLanguage {
	return Object.hasOwn(LANGUAGE_LOCALES, value);
}

/** Store locale of a Steam language (`schinese` → `zh-hans-cn`). */
export function steamStoreLocale(language: SteamLanguage): string {
	return LANGUAGE_LOCALES[language];
}

/** Steam language of a store locale (`zh-hans-cn` → `schinese`), or `undefined`. */
export function steamLanguageOfLocale(locale: string): SteamLanguage | undefined {
	return STEAM_LANGUAGES.find((language) => LANGUAGE_LOCALES[language] === locale);
}

/**
 * Language of a store link: its `l` parameter (`?l=japanese`), as the store reads it.
 * @returns The language, or {@link DEFAULT_STEAM_LANGUAGE} when the link names none or an unknown one.
 */
export function steamLanguageOfUrl(url: URL): SteamLanguage {
	const value = url.searchParams.get('l')?.trim().toLowerCase() ?? '';
	return isSteamLanguage(value) ? value : DEFAULT_STEAM_LANGUAGE;
}

/** Steam language for each language of the interface. */
const INTERFACE_LANGUAGES: Readonly<Record<string, SteamLanguage>> = {
	en: 'english',
	es: 'spanish',
	de: 'german',
	fr: 'french',
	pt: 'brazilian',
	ru: 'russian',
	ja: 'japanese',
	zh: 'schinese',
};

/**
 * Steam language that matches a language of the interface (`ja-JP` → `japanese`).
 * @param locale - BCP 47 tag of the interface language.
 */
export function steamLanguageForInterface(locale: string): SteamLanguage {
	const [language = ''] = locale.toLowerCase().split('-');
	if (locale.toLowerCase() === 'es-419' || locale.toLowerCase() === 'es-mx') return 'latam';
	if (language === 'pt' && locale.toLowerCase() === 'pt-pt') return 'portuguese';
	return INTERFACE_LANGUAGES[language] ?? DEFAULT_STEAM_LANGUAGE;
}
