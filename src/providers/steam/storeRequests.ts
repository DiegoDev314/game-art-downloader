import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {HttpClient} from '../../core/ports/HttpClient.ts';
import type {SteamLanguage} from './languages.ts';
import {
	appDetailsUrl,
	dlcSolrUrl,
	parseAppDetailsDlc,
	parseSolrDlc,
	parseStoreItems,
	STORE_ITEMS_PER_REQUEST,
	type StoreItem,
	storeItemsUrl,
} from './storeApi.ts';
import {legacyArtUrl, logoFileNames, logoImage} from './storeImages.ts';

/** What every request needs. */
export interface SteamRequestContext {
	readonly http: HttpClient;
	readonly signal?: AbortSignal;
}

/**
 * Reads the store items of some apps in one language, {@link STORE_ITEMS_PER_REQUEST} per request.
 * @param onBatch - Called after each request, with the number of requests done and to do.
 * @returns The items that the store knows, in the order of `appids`.
 * @throws {AppError} When a request fails.
 */
export async function readStoreItems(
	{http, signal}: SteamRequestContext,
	appids: readonly string[],
	language: SteamLanguage,
	onBatch?: (done: number, total: number) => void,
): Promise<StoreItem[]> {
	const batches: string[][] = [];
	for (let start = 0; start < appids.length; start += STORE_ITEMS_PER_REQUEST) {
		batches.push(appids.slice(start, start + STORE_ITEMS_PER_REQUEST));
	}
	const items: StoreItem[] = [];
	for (const [index, batch] of batches.entries()) {
		items.push(...parseStoreItems(await http.getText(storeItemsUrl(batch, language), {signal})));
		onBatch?.(index + 1, batches.length);
	}
	const order = new Map(appids.map((appid, index) => [appid, index]));
	return items.toSorted((a, b) => (order.get(a.appid) ?? 0) - (order.get(b.appid) ?? 0));
}

/**
 * Ids of the DLC of a game. The store details list them all; the Solr list (20 at most) is the
 * fallback when the details cannot be read.
 * @returns The ids, or an empty list when neither source answers.
 */
export async function readDlcIds({http, signal}: SteamRequestContext, appid: string): Promise<string[]> {
	try {
		const ids = parseAppDetailsDlc(await http.getText(appDetailsUrl(appid), {signal}), appid);
		if (ids.length > 0) return ids;
	} catch {
		signal?.throwIfAborted();
	}
	try {
		return parseSolrDlc(await http.getText(dlcSolrUrl(appid), {signal}), appid);
	} catch {
		signal?.throwIfAborted();
		return [];
	}
}

/**
 * Library logo of a game in one language. The API does not describe it, but the store keeps it
 * at a fixed path (`logo.png`, `logo_2x.png`, `logo_<language>.png`…): the largest file that
 * exists wins, checked with `HEAD` requests.
 * @param locale - Set for the logo of another language than the page.
 * @returns The logo, or `null` when the game has none in that language.
 */
export async function findLogo(
	{http, signal}: SteamRequestContext,
	appid: string,
	language: SteamLanguage,
	lastModified?: string,
	locale?: string,
): Promise<DiscoveredImage | null> {
	for (const file of logoFileNames(language)) {
		const url = legacyArtUrl(appid, file, lastModified);
		if (await http.exists(url, {signal})) return logoImage(url, url, locale);
	}
	return null;
}
