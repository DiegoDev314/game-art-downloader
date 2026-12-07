import type {LanguageSearch, LanguageSearchContext, LanguageSearchOutcome, LanguageSearchRequest} from '../../core/domain/ExtractionResult.ts';
import type {DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {mapSettledWithConcurrency} from '../../core/utils/concurrency.ts';
import {eshopTitleUrl} from './eshopTitle.ts';
import {scanEuropeMedia} from './europeMedia.ts';
import {orNull, resolvedEuropeMediaImages} from './europeProduct.ts';
import {europeSearchUrl, parseEuropeSearch} from './europeSearch.ts';
import {NINTENDO_HOSTS} from './hosts.ts';
import type {NintendoPlatform} from './platform.ts';
import {readAnyStorePage, type StorePageSource} from './storePages.ts';

/**
 * Search of the art of a Nintendo game in the stores of other regions.
 *
 * Each region sells a game under an eShop id (nsuid) of its own, but the application id (title id)
 * is the same in every region. Two public routes go from the application id to the store of a
 * region:
 *
 * - `ec.nintendo.com/apps/<application id>/<COUNTRY>` redirects to the page of the product in that
 *   country: the store page of the Americas (US, MX, BR), the product page of the Japanese store
 *   (JP), or the web eShop (AU, HK). The proxy follows the redirects, so the page that it returns
 *   is read like any store page.
 * - For Europe, the search API of Nintendo of Europe finds the game by application id
 *   (`application_id_s`), in the language of each store, with the address of its game page. That
 *   page has the art of the language (for example images with Spanish text).
 *
 * Countries whose address gives no product page are left out: Korea (a list of games), Taiwan and
 * Singapore (a page without the product).
 */

/** How a store is read. */
type StoreRoute =
	/** Through the address of the application in the eShop, which redirects to the product page. */
	| { readonly kind: 'application'; readonly country: string; readonly language: string }
	/** Through the search API of Nintendo of Europe and the game page of the language. */
	| { readonly kind: 'europe'; readonly language: string };

/** The stores where a Nintendo game is searched, by store locale, in display order. */
const STORE_ROUTES: Readonly<Record<string, StoreRoute>> = {
	'en-us': {kind: 'application', country: 'US', language: 'en'},
	'es-mx': {kind: 'application', country: 'MX', language: 'es'},
	'pt-br': {kind: 'application', country: 'BR', language: 'pt'},
	'en-gb': {kind: 'europe', language: 'en'},
	'es-es': {kind: 'europe', language: 'es'},
	'fr-fr': {kind: 'europe', language: 'fr'},
	'de-de': {kind: 'europe', language: 'de'},
	'it-it': {kind: 'europe', language: 'it'},
	'nl-nl': {kind: 'europe', language: 'nl'},
	'pt-pt': {kind: 'europe', language: 'pt'},
	'en-au': {kind: 'application', country: 'AU', language: 'en'},
	'ja-jp': {kind: 'application', country: 'JP', language: 'ja'},
	'zh-hant-hk': {kind: 'application', country: 'HK', language: 'zh'},
};

/** Store locales of the search, in display order. */
export const NINTENDO_STORE_LOCALES: readonly string[] = Object.keys(STORE_ROUTES);

/** Stores read at the same time. */
const STORE_CONCURRENCY = 3;

/** The game to search. */
export interface NintendoGame {
	/** Application id (title id), e.g. `010074f013262000`. */
	readonly applicationId: string;
	/** Platform of the page, to tell a game from its Nintendo Switch 2 Edition in Europe. */
	readonly platform?: NintendoPlatform;
}

/**
 * Store locale of a country and a language, as the search uses them (`AU`, `en` → `en-au`). The
 * eShop of Hong Kong is in traditional Chinese: `zh-hant-hk`.
 */
export function nintendoStoreLocale(country: string, language: string): string {
	const countryCode = country.toLowerCase();
	const languageCode = language.toLowerCase();
	return languageCode === 'zh' && countryCode === 'hk' ? 'zh-hant-hk' : `${languageCode}-${countryCode}`;
}

/**
 * Address of an application in the eShop of a country, which redirects to its product page.
 * @param applicationId - Application id of the game.
 * @param country - Country code, e.g. `JP`.
 */
export function eshopApplicationUrl(applicationId: string, country: string): string {
	return `https://${NINTENDO_HOSTS.eshop}/apps/${applicationId.toLowerCase()}/${country.toUpperCase()}`;
}

/**
 * The search of a game in the stores of other regions, ready for a provider result.
 * @param game - Application id and platform, or `undefined` when the page does not give them.
 * @param pageLocale - Store locale of the page itself, whose art is already in the result.
 * @returns `{ languageSearch }`, or an empty object without an application id.
 */
export function nintendoLanguageSearch(game: Partial<NintendoGame>, pageLocale: string | null): { languageSearch?: LanguageSearch } {
	const {applicationId, platform} = game;
	return applicationId ? {languageSearch: new NintendoRegionalSearch({applicationId, ...(platform ? {platform} : {})}, pageLocale)} : {};
}

/** {@link LanguageSearch} of a Nintendo game. */
export class NintendoRegionalSearch implements LanguageSearch {
	readonly pageLocale: string | null;
	readonly locales: readonly string[] = NINTENDO_STORE_LOCALES;
	/** The eShop of every region publishes a hero banner and screenshots; the stores, a square cover. */
	readonly expectedImageTypes: readonly ImageClassification[] = [
		{category: 'cover', variant: 'square'},
		{category: 'cover', variant: 'wide'},
		{category: 'screenshot'},
	];
	readonly #game: NintendoGame;
	/** Page of the game in each store read, by store locale. */
	readonly #pages = new Map<string, string>();

	constructor(game: NintendoGame, pageLocale: string | null) {
		this.#game = game;
		this.pageLocale = pageLocale;
	}

	/**
	 * Reads the stores. A store that does not sell the game, or that cannot be read, only makes the
	 * result smaller: the sites of Nintendo do not refuse these few requests, so the outcome is
	 * never `blocked`. The stop signal leaves the stores that did not start.
	 */
	async search({locales, includeAddOns}: LanguageSearchRequest, {http, signal, stopSignal, onProgress}: LanguageSearchContext): Promise<LanguageSearchOutcome> {
		const stores = locales.filter((locale) => locale !== this.pageLocale && STORE_ROUTES[locale] !== undefined);
		const context: ExtractionContext = {http, ...(signal ? {signal} : {})};
		let done = 0;
		onProgress?.({stage: 'languages', done, total: stores.length});

		const results = await mapSettledWithConcurrency(
			stores,
			STORE_CONCURRENCY,
			async (locale) => {
				if (stopSignal?.aborted) return [];
				try {
					const route = STORE_ROUTES[locale];
					if (!route) return [];
					const {images, page} = await readStore(route, this.#game, context);
					if (page) this.#pages.set(locale, page);
					return images;
				} finally {
					done += 1;
					onProgress?.({stage: 'languages', done, total: stores.length});
				}
			},
			signal,
		);

		const found = new Map<string, DiscoveredImage>();
		results.forEach((result, index) => {
			const locale = stores[index];
			if (result.status !== 'fulfilled' || !locale) return;
			for (const image of result.value) {
				if (image.addOn && !includeAddOns) continue;
				const known = found.get(image.id);
				found.set(image.id, known ? {...known, locales: [...(known.locales ?? []), locale]} : {...image, locales: [locale]});
			}
		});
		return {images: [...found.values()], blocked: false};
	}

	/**
	 * The page of the game in a store, once a search read it: its archived copies hold the older
	 * art of that store. Each region has its own kind of page and its own id for the game, so the
	 * address is known only after the store was read.
	 */
	storePage(locale: string): string | null {
		return this.#pages.get(locale) ?? null;
	}
}

/** The art of the game in one store, and the address of its page there when it is known. */
interface StoreArt {
	readonly images: readonly DiscoveredImage[];
	readonly page: string | null;
}

/** The art of the game in one store. */
async function readStore(route: StoreRoute, game: NintendoGame, context: ExtractionContext): Promise<StoreArt> {
	const {http, signal} = context;
	if (route.kind === 'application') {
		const {country, language} = route;
		const html = await http.getText(eshopApplicationUrl(game.applicationId, country), {signal});
		const page = await readAnyStorePage(html, context, (nsuid) => eshopTitleUrl(country, language, nsuid));
		// A redirect to a page of another game (a list, a home page) gives no images of this one.
		if (page.applicationId && page.applicationId !== game.applicationId.toLowerCase()) return {images: [], page: null};
		return {images: page.images, page: page.source ? storePageAddress(page.source, country, language) : null};
	}
	const record = parseEuropeSearch(await http.getText(europeSearchUrl(route.language, {application_id_s: game.applicationId}), {signal}), game.platform);
	if (!record) return {images: [], page: null};
	const pagePath = record.pagePath;
	const address = pagePath ? `https://${NINTENDO_HOSTS.website}${pagePath}` : null;
	const html = address ? await orNull(() => http.getText(address, {signal}), signal) : null;
	return {images: await resolvedEuropeMediaImages(scanEuropeMedia(...record.imageUrls, html ?? ''), context), page: address};
}

/**
 * Address of the page that the eShop address of an application redirected to, which the providers
 * of Nintendo read (the proxy follows the redirect without telling where it ended).
 * @param source - Kind of page and id of the product, as the page gives them.
 * @param country - Country of the store, e.g. `US`.
 * @param language - Language of the store, e.g. `es`.
 */
export function storePageAddress(source: StorePageSource, country: string, language: string): string {
	switch (source.kind) {
		case 'eshop':
			return eshopTitleUrl(country, language, source.nsuid);
		case 'americas': {
			// The store of the United States has no language in its address: `/us/…`.
			const segment = country.toUpperCase() === 'US' ? 'us' : `${language.toLowerCase()}-${country.toLowerCase()}`;
			return `https://${NINTENDO_HOSTS.website}/${segment}/store/products/${source.urlKey}/`;
		}
		case 'japan':
			return `https://${NINTENDO_HOSTS.japanStore}/item/software/D${source.nsuid}`;
	}
}
