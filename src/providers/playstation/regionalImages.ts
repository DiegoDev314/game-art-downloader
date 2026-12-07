import type {
	LanguageSearch,
	LanguageSearchContext,
	LanguageSearchOutcome,
	LanguageSearchRequest,
} from '../../core/domain/ExtractionResult.ts';
import type {AddOnReference, DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import {stripQueryAndHash} from '../../core/utils/url.ts';
import {extractScriptElements, isJsonDataScript, parseJsonScripts} from '../shared/html.ts';
import {readAddOnImages, readStoreHtml, readStorePage, storeConceptUrl, storeProductUrl, toReference} from './addOnImages.ts';
import {addOnGroupKey, findAddOnProducts, findDefaultProductId, type StoreAddOn} from './storeAddOns.ts';
import {findStoreGameImages} from './storeGameImages.ts';
import {REGIONAL_STORE_LOCALES} from './storeLocales.ts';
import {mapStorePages, StoreBlockGuard} from './storeRequests.ts';

/** What {@link RegionalLanguageSearch} needs to know about the page the user gave. */
export interface RegionalSearchOptions {
	/** Concept of the game, shared by every regional Store. */
	readonly conceptId: string;
	/** Locale of the page the user gave: its images are already known. */
	readonly pageLocale: string | null;
	/** Add-ons already found in the language of the page; their section and name are reused. */
	readonly knownAddOns: readonly {readonly addOn: StoreAddOn; readonly reference: AddOnReference}[];
	/** Stores that can be searched. Defaults to {@link REGIONAL_STORE_LOCALES}. */
	readonly locales?: readonly string[];
	/** Kinds of art known to be in no Store (see `collectConsoleArt`): they are not expected. */
	readonly absentImageTypes?: readonly ImageClassification[];
}

/**
 * Kinds of art that most PlayStation Store pages publish. Rarer kinds (4:3 cover, edition cover,
 * old PS4 background) are left out, so the notice of missing art does not show for every game.
 */
export const PLAYSTATION_EXPECTED_IMAGE_TYPES: readonly ImageClassification[] = [
	{category: 'cover', variant: 'square'},
	{category: 'cover', variant: 'portrait'},
	{category: 'cover', variant: 'wide'},
	{category: 'screenshot'},
	{category: 'logo'},
	{category: 'artwork', variant: 'backgroundLayer'},
	{category: 'artwork', variant: 'character'},
];

/** A regional add-on whose page must be read. */
interface AddOnToRead {
	readonly addOn: StoreAddOn;
	readonly locale: string;
	readonly reference: AddOnReference;
	readonly cover: string;
}

/**
 * Finds the art of a game, and of its add-ons, in the Stores of other regions, when the user
 * asks for it.
 *
 * Every regional Store shows the same concept, often with art of its own: a translated logo, a
 * localised cover or a different edition. A search reads only the stores the user picked:
 *
 * 1. The concept page of every store gives the art of the game in that language, and the id of
 *    its main product.
 * 2. When add-ons are wanted, the page of that product lists the add-ons of the region. Each
 *    region publishes its own add-on products, so they are joined with the add-ons already found
 *    by their label (see `addOnGroupKey`).
 * 3. The page of a regional add-on is read only when its square cover differs from every cover
 *    already seen: add-on art rarely changes between regions, and this avoids hundreds of
 *    identical pages. A cover is the same image wherever it appears, so a cover seen for one
 *    add-on is not read again for another one.
 *
 * The add-ons and covers seen are kept between searches, so a later search with more stores
 * reads only what is new. Every image carries the locale where it was found.
 *
 * A page that cannot be read only makes the result smaller. When the Store refuses a request
 * (HTTP 403 or 429), the search stops at once and returns what it found until then.
 */
export class RegionalLanguageSearch implements LanguageSearch {
	readonly pageLocale: string | null;
	readonly locales: readonly string[];
	readonly expectedImageTypes: readonly ImageClassification[];
	readonly #conceptId: string;
	/** Reference of every add-on, by group key: the first one found names its section. */
	readonly #references = new Map<string, AddOnReference>();
	/** Square covers whose art is already known (see `coverKey`). */
	readonly #seenCovers = new Set<string>();

	constructor({conceptId, pageLocale, knownAddOns, locales = REGIONAL_STORE_LOCALES, absentImageTypes = []}: RegionalSearchOptions) {
		this.#conceptId = conceptId;
		this.pageLocale = pageLocale;
		this.locales = locales;
		this.expectedImageTypes = PLAYSTATION_EXPECTED_IMAGE_TYPES.filter(
			(type) => !absentImageTypes.some((absent) => absent.category === type.category && absent.variant === type.variant),
		);
		for (const {addOn, reference} of knownAddOns) {
			const key = addOnGroupKey(addOn.productId);
			this.#references.set(key, reference);
			this.#seenCovers.add(coverKey(addOn));
		}
	}

	async search({locales, includeAddOns}: LanguageSearchRequest, context: LanguageSearchContext): Promise<LanguageSearchOutcome> {
		const {signal, stopSignal, onProgress} = context;
		const wanted = [...new Set(locales)].filter((locale) => locale !== this.pageLocale && this.locales.includes(locale));
		const guard = new StoreBlockGuard(signal, stopSignal);
		let done = 0;
		let total = wanted.length;
		const report = () => {
			if (!signal?.aborted) onProgress?.({stage: 'languages', done, total});
		};
		const counted = async <T>(work: () => Promise<T>): Promise<T> => {
			try {
				return await work();
			} finally {
				done += 1;
				report();
			}
		};
		report();

		// 1. The art of the game in every language, and the main product of each store.
		const stores = await mapStorePages(
			wanted,
			(locale, guarded) =>
				counted(async () => {
					const html = await readStoreHtml(storeConceptUrl(locale, this.#conceptId), {http: context.http, signal: guarded});
					if (html === null) return {locale, images: [], productId: null};
					const images = findStoreGameImages(html).map((image) => ({...image, locales: [locale]}));
					const productId = findDefaultProductId(parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript)));
					return {locale, images, productId};
				}),
			guard,
			signal,
		);
		const gameImages: DiscoveredImage[] = stores.flatMap(({images}) => images);
		if (!includeAddOns || guard.isEnded) return {images: gameImages, blocked: guard.blocked};

		// 2. The add-ons of every store, joined with the known ones by their label.
		const productStores = stores.filter((store): store is typeof store & {productId: string} => store.productId !== null);
		total += productStores.length;
		report();
		const addOnLists = await mapStorePages(
			productStores,
			({locale, productId}, guarded) =>
				counted(async () => {
					const documents = await readStorePage(storeProductUrl(locale, productId), {http: context.http, signal: guarded});
					return documents ? findAddOnProducts(documents).map((addOn) => ({addOn, locale})) : [];
				}),
			guard,
			signal,
		);
		if (guard.isEnded) return {images: gameImages, blocked: guard.blocked};

		// 3. The pages of the regional add-ons whose cover is new.
		const toRead = this.#addOnsToRead(addOnLists.flat());
		total += toRead.length;
		report();
		const addOnImages = await mapStorePages(
			toRead,
			(item, guarded) =>
				counted(async () => {
					const images = await readAddOnImages(item.addOn, item.locale, item.reference, {http: context.http, signal: guarded});
					// Only now is the art of this cover known: a refused page is read again by a later search.
					this.#seenCovers.add(item.cover);
					return images.map((image) => ({...image, locales: [item.locale]}));
				}),
			guard,
			signal,
		);
		return {images: [...gameImages, ...addOnImages.flat()], blocked: guard.blocked};
	}

	/**
	 * The concept page of the game in a store: the page that the search reads, whose archived
	 * copies hold the older art of that store.
	 */
	storePage(locale: string): string | null {
		return this.locales.includes(locale) ? storeConceptUrl(locale, this.#conceptId) : null;
	}

	/** The regional add-ons whose square cover has not been seen yet, one per cover. */
	#addOnsToRead(found: readonly {readonly addOn: StoreAddOn; readonly locale: string}[]): AddOnToRead[] {
		const planned = new Set<string>();
		const toRead: AddOnToRead[] = [];
		for (const {addOn, locale} of found) {
			const key = addOnGroupKey(addOn.productId);
			const cover = coverKey(addOn);
			if (this.#seenCovers.has(cover) || planned.has(cover)) continue;
			planned.add(cover);
			let reference = this.#references.get(key);
			if (!reference) {
				reference = toReference(addOn, locale);
				this.#references.set(key, reference);
			}
			toRead.push({addOn, locale, reference, cover});
		}
		return toRead;
	}
}

/** The square cover of an add-on identifies its art; without one, the product id does. */
function coverKey(addOn: StoreAddOn): string {
	return addOn.boxArtUrl ? stripQueryAndHash(addOn.boxArtUrl) : addOn.productId;
}
