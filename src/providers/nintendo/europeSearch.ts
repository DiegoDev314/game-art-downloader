import {asArray, asRecord, asText} from '../shared/json.ts';
import {NINTENDO_HOSTS} from './hosts.ts';
import {type NintendoPlatform, readNintendoPlatform} from './platform.ts';

/**
 * Client of the search API of Nintendo of Europe, an Apache Solr index of its game pages:
 * `searching.nintendo-europe.com/<language>/select?q=*&fq=<field>:<value>&wt=json`.
 *
 * Each game document gives the ids of the game (page id `fs_id`, eShop ids `nsuid_txt`, application
 * id `application_id_s`), the path of its game page (`url`), its platform (`originally_for_t`) and
 * its main art on the media library of Europe: the square image (`image_url_sq_s`), the 2:1 and
 * 16:9 banners and, for older games, the box art (`image_url`).
 */

/** Languages of the index. The other locales of Europe use English. */
const INDEX_LANGUAGES: ReadonlySet<string> = new Set(['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'ru']);

/** Fields with the main art of a game, from the most to the least useful. */
const IMAGE_FIELDS: readonly string[] = ['image_url_sq_s', 'image_url_h16x9_s', 'image_url_h2x1_s', 'image_url'];

/** Prefix of the eShop ids of games; bundles start with 7007 and add-ons with 7005. */
const GAME_NSUID_PREFIX = '7001';

/**
 * Documents read for one query. An application id can name several documents: the game, its
 * Nintendo Switch 2 Edition (which keeps the application id) and their add-ons.
 */
const MAX_DOCUMENTS = 10;

/** What the search API knows about a game. */
export interface EuropeGameRecord {
	readonly title?: string;
	/** eShop id of the game in Europe (`7001…`), or of the product when it is not a game. */
	readonly nsuid?: string;
	/** Application id (title id) of the game, the same in every region. */
	readonly applicationId?: string;
	/** Platform of the game. */
	readonly platform?: NintendoPlatform;
	/** Path of the game page on Nintendo.com, e.g. `/es-es/Juegos/…-2168340.html`. */
	readonly pagePath?: string;
	/** URLs of the main art, on the media library of Europe. */
	readonly imageUrls: readonly string[];
}

/** Field filters of the index: the page id, an eShop id or the application id of a game. */
export type EuropeSearchFilter = { readonly fs_id: string } | { readonly nsuid_txt: string } | { readonly application_id_s: string };

/**
 * Language of the index for a locale of the European sites.
 * @param locale - Locale such as `es-es`, `de-at` or `fr-be`.
 */
export function europeSearchLanguage(locale: string | undefined): string {
	const language = locale?.slice(0, 2).toLowerCase() ?? '';
	return INDEX_LANGUAGES.has(language) ? language : 'en';
}

/**
 * URL of a query that returns the documents of a game.
 * @param language - Language of the index, from {@link europeSearchLanguage}.
 * @param filter - Field and value that identify the game.
 */
export function europeSearchUrl(language: string, filter: EuropeSearchFilter): string {
	const [[field, value] = ['', '']] = Object.entries(filter);
	const query = new URLSearchParams({q: '*', fq: `${field}:${value}`, rows: String(MAX_DOCUMENTS), wt: 'json'});
	return `https://${NINTENDO_HOSTS.europeSearch}/${language}/select?${query.toString()}`;
}

/**
 * Reads the game of an answer of the search API: a game document before the others (add-ons,
 * news), and among the games the one of the given platform.
 * @param json - Body of the answer.
 * @param platform - Platform of the wanted game, when it is known.
 * @returns The record, or `null` when the answer has no document or is not valid JSON.
 */
export function parseEuropeSearch(json: string, platform?: NintendoPlatform): EuropeGameRecord | null {
	let answer: unknown;
	try {
		answer = JSON.parse(json);
	} catch {
		return null;
	}
	const documents = asArray(asRecord(asRecord(answer)?.response)?.docs)
		.map(asRecord)
		.filter((document): document is Record<string, unknown> => document !== undefined);
	const games = documents.filter((document) => document.type === undefined || document.type === 'GAME');
	const document = games.find((game) => platform !== undefined && documentPlatform(game) === platform) ?? games[0] ?? documents[0];
	return document ? toRecord(document) : null;
}

function toRecord(document: Record<string, unknown>): EuropeGameRecord {
	const nsuids = asArray(document.nsuid_txt).map(asText).filter((nsuid): nsuid is string => nsuid !== undefined);
	const nsuid = nsuids.find((id) => id.startsWith(GAME_NSUID_PREFIX)) ?? nsuids[0];
	const title = asText(document.title);
	const applicationId = asText(document.application_id_s);
	const platform = documentPlatform(document);
	const pagePath = asText(document.url);
	const imageUrls = [...new Set(IMAGE_FIELDS.map((field) => asText(document[field])).filter((url): url is string => url !== undefined))];
	return {
		...(title ? {title} : {}),
		...(nsuid ? {nsuid} : {}),
		...(applicationId ? {applicationId} : {}),
		...(platform ? {platform} : {}),
		...(pagePath?.startsWith('/') ? {pagePath} : {}),
		imageUrls,
	};
}

function documentPlatform(document: Record<string, unknown>): NintendoPlatform | undefined {
	return readNintendoPlatform(document.originally_for_t) ?? readNintendoPlatform(asArray(document.playable_on_txt)[0]);
}
