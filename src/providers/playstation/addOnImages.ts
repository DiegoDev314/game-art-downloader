import {isAbortError, isBlockedError} from '../../core/domain/AppError.ts';
import type {AddOnReference, DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {mapStorePages, StoreBlockGuard} from './storeRequests.ts';
import {extractScriptElements, isJsonDataScript, parseJsonScripts} from '../shared/html.ts';
import {PLAYSTATION_HOSTS} from './hosts.ts';
import {createImageApiImage, isImageApiArtUrl} from './imageApiCdn.ts';
import {
	addOnGroupKey,
	findAddOnProducts,
	findDefaultProductId,
	findProductMedia,
	hasAddOnList,
	type StoreAddOn
} from './storeAddOns.ts';
import {playStationLocaleOf} from './storeLocales.ts';
import {storeMediaToImages} from './storeMedia.ts';

/** Locale used for Store URLs when the page URL does not contain one. */
const FALLBACK_LOCALE = 'en-us';

/** What reading a Store page needs: an HTTP client and, optionally, a cancellation signal. */
export type StoreReadContext = Pick<ExtractionContext, 'http' | 'signal'>;

/**
 * Finds the images of the add-ons (DLC) of the game shown by a PlayStation page.
 *
 * 1. The add-ons come from the list embedded in the page. A concept page has no list, so the
 *    page of its main product is read to get it.
 * 2. The page of every add-on is read to get its own art (square and wide covers and, for the
 *    larger add-ons, backgrounds or screenshots). Only the media of the add-on product are kept:
 *    those pages also embed the art of the game.
 * 3. When an add-on page cannot be read, its square cover from the list is used instead.
 *
 * A failure never stops the extraction of the game: without add-ons, the result is simply
 * smaller. When the Store refuses a request (see `StoreBlockGuard`), no more pages are read and
 * `blocked` is set. Only a cancellation is passed on.
 * @param documents - Parsed JSON scripts of the page the user asked for.
 * @param pageUrl - URL of that page; its locale (`/ja-jp/…`) is reused for the Store pages.
 * @param context - HTTP client, cancellation signal and progress callback.
 */
export async function collectAddOnImages(documents: readonly unknown[], pageUrl: URL, context: ExtractionContext): Promise<AddOnSearch> {
	const {signal, onRelatedProgress} = context;
	const locale = playStationLocaleOf(pageUrl) ?? FALLBACK_LOCALE;
	const guard = new StoreBlockGuard(signal);
	let isListed = hasAddOnList(documents);
	let addOns = findAddOnProducts(documents);

	if (!isListed) {
		const productId = findDefaultProductId(documents);
		// A product page without a list has nothing more to offer: its own page is this one.
		if (!productId || decodeURIComponent(pageUrl.pathname).includes(productId)) return {...NO_ADD_ONS, isListed};
		let productDocuments: unknown[] | null;
		try {
			productDocuments = await guard.run((guarded) => readStorePage(storeProductUrl(locale, productId), {...context, signal: guarded}));
		} catch (error) {
			signal?.throwIfAborted();
			if (guard.isStop(error)) return {...NO_ADD_ONS, isListed, blocked: true};
			throw error;
		}
		if (!productDocuments) return {...NO_ADD_ONS, isListed};
		isListed = hasAddOnList(productDocuments);
		addOns = findAddOnProducts(productDocuments);
	}

	let done = 0;
	const report = () => {
		if (!signal?.aborted) onRelatedProgress?.({stage: 'addOns', done, total: addOns.length});
	};
	if (addOns.length > 0) report();
	const images = await mapStorePages(
		addOns,
		async (addOn, guarded) => {
			try {
				return await readAddOnImages(addOn, locale, toReference(addOn, locale), {...context, signal: guarded});
			} finally {
				done += 1;
				report();
			}
		},
		guard,
		signal,
	);
	return {
		images: images.flat(),
		isListed,
		addOns: addOns.map((addOn) => ({addOn, reference: toReference(addOn, locale)})),
		blocked: guard.blocked,
	};
}

/** Outcome of {@link collectAddOnImages}. */
export interface AddOnSearch {
	/** Images of the add-ons, each one tagged with its add-on. */
	readonly images: DiscoveredImage[];
	/**
	 * `true` when a list of add-ons was found (even an empty one). `false` means that the Store
	 * did not say whether the game has add-ons: they may be attached to another product.
	 */
	readonly isListed: boolean;
	/** The add-ons found, with the reference their images carry. */
	readonly addOns: readonly {readonly addOn: StoreAddOn; readonly reference: AddOnReference}[];
	/** `true` when the Store refused a request, so the search stopped early. */
	readonly blocked: boolean;
}

const NO_ADD_ONS: AddOnSearch = {images: [], isListed: false, addOns: [], blocked: false};

/**
 * Images of one add-on, read from its Store page in a given locale. Only the media of the add-on
 * product are kept; when the page cannot be read, the square cover of the list is used instead.
 * @param addOn - Add-on as listed by a product page.
 * @param locale - Store locale to read the page in.
 * @param reference - Reference the images carry (which section they go to).
 * @param context - HTTP client and cancellation signal.
 * @throws When the signal is aborted or the Store refuses the request.
 */
export async function readAddOnImages(
	addOn: StoreAddOn,
	locale: string,
	reference: AddOnReference,
	context: StoreReadContext,
): Promise<DiscoveredImage[]> {
	const documents = await readStorePage(storeProductUrl(locale, addOn.productId), context);
	const images = documents ? storeMediaToImages(findProductMedia(documents, addOn.productId)) : [];
	const fallback =
		images.length === 0 && addOn.boxArtUrl && isImageApiArtUrl(addOn.boxArtUrl)
			? [createImageApiImage(addOn.boxArtUrl, {category: 'cover', variant: 'square'})]
			: [];
	return [...images, ...fallback].map((image) => ({...image, addOn: reference}));
}

/**
 * Downloads and parses a Store page.
 * @returns Its JSON scripts, or `null` when it cannot be read.
 * @throws When the signal is aborted or the Store refuses the request.
 */
export async function readStorePage(url: string, {http, signal}: StoreReadContext): Promise<unknown[] | null> {
	const html = await readStoreHtml(url, {http, signal});
	return html === null ? null : parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript));
}

/**
 * Downloads a Store page.
 * @returns Its HTML, or `null` when it cannot be read.
 * @throws When the signal is aborted or the Store refuses the request (HTTP 403 or 429).
 */
export async function readStoreHtml(url: string, {http, signal}: StoreReadContext): Promise<string | null> {
	try {
		return await http.getText(url, {signal});
	} catch (error) {
		// A refusal of the Store is passed on, so the search can stop (see `StoreBlockGuard`).
		if (isAbortError(error) || signal?.aborted || isBlockedError(error)) throw error;
		return null;
	}
}

/** Store page of a product, in the given locale. */
export function storeProductUrl(locale: string, productId: string): string {
	return `https://${PLAYSTATION_HOSTS.store}/${locale}/product/${encodeURIComponent(productId)}`;
}

/** Store page of a concept, in the given locale. */
export function storeConceptUrl(locale: string, conceptId: string): string {
	return `https://${PLAYSTATION_HOSTS.store}/${locale}/concept/${encodeURIComponent(conceptId)}`;
}

/**
 * Reference carried by the images of an add-on. Its id joins the regional versions of the same
 * add-on (see {@link addOnGroupKey}), so they share one gallery section.
 */
export function toReference(addOn: StoreAddOn, locale: string): AddOnReference {
	return {
		id: addOnGroupKey(addOn.productId),
		name: addOn.name,
		pageUrl: storeProductUrl(locale, addOn.productId),
		...(addOn.kind ? {kind: addOn.kind} : {}),
	};
}
