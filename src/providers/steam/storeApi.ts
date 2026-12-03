import {asArray, asIdentifier, asRecord, asText, readPath} from '../shared/json.ts';
import {STEAM_ASSET_BASE, STEAM_HOSTS} from './hosts.ts';
import type {SteamLanguage} from './languages.ts';

/**
 * Requests and answers of the public Steam APIs that describe the art of a store item. None of
 * them needs an API key.
 *
 * - `IStoreBrowseService/GetItems` (Steam Web API) gives, for several apps at once, the name, the
 *   store and library art (`assets`), the usual art when seasonal art replaces it
 *   (`assets_without_overrides`), and the screenshots, in one language.
 * - `store.steampowered.com/api/appdetails` lists every DLC of a game.
 * - `IStoreBrowseService/GetDLCForAppsSolr` lists DLC too, but 20 at most: it is the fallback.
 */

/** Kinds of art that `GetItems` describes, each one with an optional `_2x` (double size) file. */
export const STORE_ASSET_KEYS = [
	'header',
	'main_capsule',
	'small_capsule',
	'hero_capsule',
	'library_capsule',
	'library_hero',
	'raw_page_background',
	'page_background',
] as const;

/** One of {@link STORE_ASSET_KEYS}. */
export type StoreAssetKey = (typeof STORE_ASSET_KEYS)[number];

/** The art of a store item, as absolute URLs. */
export interface StoreItemArt {
	/** URL of each kind of art, at its normal size, and at double size when there is one. */
	readonly files: ReadonlyMap<StoreAssetKey, {readonly url: string; readonly url2x?: string}>;
	/** Last change of the art (Unix time), the cache key that the store adds as `?t=`. */
	readonly lastModified?: string;
}

/** A store item (a game, a DLC…) as `GetItems` describes it. */
export interface StoreItem {
	readonly appid: string;
	readonly name: string | null;
	/** The art that the store shows now, seasonal art included. */
	readonly art?: StoreItemArt;
	/** The usual art: the same files as {@link art}, unless seasonal art replaces some. */
	readonly baseArt?: StoreItemArt;
	/** Screenshots, all-ages first, as absolute URLs of the original files. */
	readonly screenshots: readonly string[];
}

/**
 * Names that the API gives to art that was never uploaded: older items without a library capsule
 * get `portrait.png`, which does not exist on the CDN.
 */
const PLACEHOLDER_FILES: ReadonlySet<string> = new Set(['portrait.png']);

/** Largest number of items that one `GetItems` request asks for. */
export const STORE_ITEMS_PER_REQUEST = 50;

/**
 * URL of a `GetItems` request: the art and the screenshots of some apps, in one language.
 * @param appids - Steam app ids.
 * @param language - API name of the language of the art.
 */
export function storeItemsUrl(appids: readonly string[], language: SteamLanguage): string {
	const input = {
		ids: appids.map((appid) => ({appid: Number(appid)})),
		// The art depends on the language only. A country where the game is sold everywhere avoids
		// items hidden by regional restrictions.
		context: {language, country_code: 'US'},
		data_request: {include_assets: true, include_assets_without_overrides: true, include_screenshots: true},
	};
	return `https://${STEAM_HOSTS.api}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
}

/** URL of the store details of an app, which list its DLC. */
export function appDetailsUrl(appid: string): string {
	return `https://${STEAM_HOSTS.store}/api/appdetails?appids=${appid}&filters=basic`;
}

/** URL of the Solr list of the DLC of an app (at most 20). */
export function dlcSolrUrl(appid: string): string {
	const input = {appids: [Number(appid)], context: {language: 'english', country_code: 'US'}};
	return `https://${STEAM_HOSTS.api}/IStoreBrowseService/GetDLCForAppsSolr/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
}

/**
 * Reads a `GetItems` answer.
 * @returns The items that the store knows (`success: 1`), in the order of the answer.
 */
export function parseStoreItems(json: string): StoreItem[] {
	return asArray(readPath(parseJson(json), 'response', 'store_items')).flatMap((value) => {
		const item = asRecord(value);
		const appid = asIdentifier(item?.appid) ?? asIdentifier(item?.id);
		if (!item || item.success !== 1 || !appid || appid === '0') return [];
		const art = readArt(item.assets);
		const baseArt = readArt(item.assets_without_overrides);
		return [{
			appid,
			name: asText(item.name) ?? null,
			...(art ? {art} : {}),
			...(baseArt ? {baseArt} : {}),
			screenshots: readScreenshots(item.screenshots),
		}];
	});
}

/** Reads the DLC ids of an app from its store details. */
export function parseAppDetailsDlc(json: string, appid: string): string[] {
	const details = asRecord(asRecord(parseJson(json))?.[appid]);
	if (details?.success !== true) return [];
	return identifiers(readPath(details, 'data', 'dlc'));
}

/** Reads the DLC ids of an app from a Solr list. */
export function parseSolrDlc(json: string, appid: string): string[] {
	const list = asArray(readPath(parseJson(json), 'response', 'dlc_lists')).find(
		(value) => asIdentifier(asRecord(value)?.parent_appid) === appid,
	);
	return identifiers(asRecord(list)?.dlc_appids);
}

function readArt(value: unknown): StoreItemArt | undefined {
	const assets = asRecord(value);
	const format = asText(assets?.asset_url_format);
	if (!assets || !format?.includes('${FILENAME}')) return undefined;
	const files = new Map<StoreAssetKey, {url: string; url2x?: string}>();
	const url = (file: unknown) => {
		const name = asText(file);
		return name && !PLACEHOLDER_FILES.has(name) ? `${STEAM_ASSET_BASE}${format.replace('${FILENAME}', name)}` : undefined;
	};
	for (const key of STORE_ASSET_KEYS) {
		const normal = url(assets[key]);
		const double = url(assets[`${key}_2x`]);
		const main = normal ?? double;
		if (main) files.set(key, double && double !== main ? {url: main, url2x: double} : {url: main});
	}
	const lastModified = asIdentifier(assets.last_modified);
	return files.size > 0 ? {files, ...(lastModified ? {lastModified} : {})} : undefined;
}

function readScreenshots(value: unknown): string[] {
	const screenshots = asRecord(value);
	const lists = [screenshots?.all_ages_screenshots, screenshots?.mature_content_screenshots];
	return lists.flatMap((list) =>
		asArray(list)
			.map((entry) => ({file: asText(asRecord(entry)?.filename), ordinal: Number(asRecord(entry)?.ordinal ?? 0)}))
			.filter((entry): entry is {file: string; ordinal: number} => entry.file !== undefined)
			.toSorted((a, b) => a.ordinal - b.ordinal)
			.map(({file}) => `${STEAM_ASSET_BASE}${file}`),
	);
}

function identifiers(value: unknown): string[] {
	return [...new Set(asArray(value).map(asIdentifier).filter((id): id is string => id !== undefined && /^\d+$/.test(id)))];
}

function parseJson(json: string): unknown {
	try {
		return JSON.parse(json) as unknown;
	} catch {
		return undefined;
	}
}
