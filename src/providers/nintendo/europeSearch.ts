import {asArray, asRecord, asText} from '../shared/json.ts';
import {NINTENDO_HOSTS} from './hosts.ts';

/**
 * Client of the search API of Nintendo of Europe, an Apache Solr index of its game pages:
 * `searching.nintendo-europe.com/<language>/select?q=*&fq=<field>:<value>&wt=json`.
 *
 * Each game document gives the ids of the game (page id `fs_id`, eShop ids `nsuid_txt`, application
 * id `application_id_s`) and its main art on the media library of Europe: the square image
 * (`image_url_sq_s`), the 2:1 and 16:9 banners and, for older games, the box art (`image_url`).
 */

/** Languages of the index. The other locales of Europe use English. */
const INDEX_LANGUAGES: ReadonlySet<string> = new Set(['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'ru']);

/** Fields with the main art of a game, from the most to the least useful. */
const IMAGE_FIELDS: readonly string[] = ['image_url_sq_s', 'image_url_h16x9_s', 'image_url_h2x1_s', 'image_url'];

/** Prefix of the eShop ids of games; bundles start with 7007 and add-ons with 7005. */
const GAME_NSUID_PREFIX = '7001';

/** What the search API knows about a game. */
export interface EuropeGameRecord {
	readonly title?: string;
	/** eShop id of the game in Europe (`7001…`), or of the product when it is not a game. */
	readonly nsuid?: string;
	/** Application id (title id) of the game, the same in every region. */
	readonly applicationId?: string;
	/** URLs of the main art, on the media library of Europe. */
	readonly imageUrls: readonly string[];
}

/** Field filters of the index, e.g. `{fs_id: '2168340'}` or `{nsuid_txt: '70010000053337'}`. */
export type EuropeSearchFilter = { readonly fs_id: string } | { readonly nsuid_txt: string };

/**
 * Language of the index for a locale of the European sites.
 * @param locale - Locale such as `es-es`, `de-at` or `fr-be`.
 */
export function europeSearchLanguage(locale: string | undefined): string {
	const language = locale?.slice(0, 2).toLowerCase() ?? '';
	return INDEX_LANGUAGES.has(language) ? language : 'en';
}

/**
 * URL of a query that returns the document of one game.
 * @param language - Language of the index, from {@link europeSearchLanguage}.
 * @param filter - Field and value that identify the game.
 */
export function europeSearchUrl(language: string, filter: EuropeSearchFilter): string {
	const [[field, value] = ['', '']] = Object.entries(filter);
	const query = new URLSearchParams({q: '*', fq: `${field}:${value}`, rows: '1', wt: 'json'});
	return `https://${NINTENDO_HOSTS.europeSearch}/${language}/select?${query.toString()}`;
}

/**
 * Reads the first document of an answer of the search API.
 * @param json - Body of the answer.
 * @returns The record, or `null` when the answer has no document or is not valid JSON.
 */
export function parseEuropeSearch(json: string): EuropeGameRecord | null {
	let answer: unknown;
	try {
		answer = JSON.parse(json);
	} catch {
		return null;
	}
	const document = asRecord(asArray(asRecord(asRecord(answer)?.response)?.docs)[0]);
	if (!document) return null;

	const nsuids = asArray(document.nsuid_txt).map(asText).filter((nsuid): nsuid is string => nsuid !== undefined);
	const nsuid = nsuids.find((id) => id.startsWith(GAME_NSUID_PREFIX)) ?? nsuids[0];
	const title = asText(document.title);
	const applicationId = asText(document.application_id_s);
	const imageUrls = [...new Set(IMAGE_FIELDS.map((field) => asText(document[field])).filter((url): url is string => url !== undefined))];
	return {
		...(title ? {title} : {}),
		...(nsuid ? {nsuid} : {}),
		...(applicationId ? {applicationId} : {}),
		imageUrls,
	};
}
