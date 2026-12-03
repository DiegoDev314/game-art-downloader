import type {DiscoveredImage, ImageVariant} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {readStoreHtml, storeConceptUrl} from './addOnImages.ts';
import {findStoreGameImages} from './storeGameImages.ts';
import {mapStorePages, StoreBlockGuard} from './storeRequests.ts';

/**
 * The layers of the PS5 game hub: the art of the characters and the background, without text,
 * as separate images (Store roles `HERO_CHARACTER` and `BACKGROUND_LAYER_ART`).
 *
 * PlayStation does not publish them in every regional Store. For Dark Souls III only the Asian
 * Stores have them; for Sekiro, only Japan and Korea; for Elden Ring, every Store but the
 * American one. The product id does not tell either: two Stores that sell the same product can
 * publish different media. So when the page of the user lacks a layer, the concept page of a few
 * representative Stores is read, and the missing layers are taken from there.
 */
export const CONSOLE_ART_VARIANTS: readonly ImageVariant[] = ['character', 'backgroundLayer'];

/**
 * Stores read to complete the console art, in order of preference: one for each large catalog
 * (America, Europe, Japan, Asia, Korea). Together they had the layers of every game tested.
 */
export const CONSOLE_ART_STORES: readonly string[] = ['en-us', 'en-gb', 'ja-jp', 'en-sg', 'ko-kr'];

/** Options of {@link collectConsoleArt}. */
export interface ConsoleArtOptions {
	/** Concept of the game, shared by every regional Store. */
	readonly conceptId: string;
	/** Locale of the page of the user: it is not read again. */
	readonly pageLocale: string | null;
	/** Images already found, to know which layers are missing. */
	readonly known: readonly DiscoveredImage[];
	/** Stores to read. Defaults to {@link CONSOLE_ART_STORES}. */
	readonly stores?: readonly string[];
}

/** Outcome of {@link collectConsoleArt}. */
export interface ConsoleArt {
	/** The layers found in the other Stores, without duplicates, in the order of the Stores. */
	readonly images: DiscoveredImage[];
	/** `true` when a Store refused the requests (HTTP 403 or 429). */
	readonly blocked: boolean;
	/**
	 * Missing layers that none of the Stores read has, so the game most likely has no such art.
	 * Empty when no Store was read or one refused the requests: the check is then not complete.
	 */
	readonly absent: readonly ImageVariant[];
}

/**
 * Completes the console art of a game (character and background layers) from other Stores.
 *
 * Nothing is read when the known images already have both layers. Otherwise the concept page of
 * each Store of {@link CONSOLE_ART_STORES} (but the one of the page) is read at the same time,
 * and only the images of the missing layers are kept. The layers have no text, so they are art
 * of the game whatever Store they come from: they carry no locale.
 * @param options - Concept, page locale and the images already found.
 * @param context - HTTP client and cancellation signal.
 * @throws When the signal is aborted.
 */
export async function collectConsoleArt(options: ConsoleArtOptions, context: Pick<ExtractionContext, 'http' | 'signal'>): Promise<ConsoleArt> {
	const missing = new Set(CONSOLE_ART_VARIANTS.filter((variant) => !options.known.some((image) => image.variant === variant)));
	if (missing.size === 0) return {images: [], blocked: false, absent: []};

	const stores = (options.stores ?? CONSOLE_ART_STORES).filter((locale) => locale !== options.pageLocale);
	const guard = new StoreBlockGuard(context.signal);
	const found = await mapStorePages(
		stores,
		async (locale, signal) => {
			const html = await readStoreHtml(storeConceptUrl(locale, options.conceptId), {http: context.http, signal});
			return html === null ? [] : findStoreGameImages(html).filter((image) => image.variant !== undefined && missing.has(image.variant));
		},
		guard,
		context.signal,
	);
	const known = new Set(options.known.map(({id}) => id));
	const images = found.flat().filter(({id}) => !known.has(id) && Boolean(known.add(id)));
	const absent = guard.blocked || stores.length === 0
		? []
		: [...missing].filter((variant) => !images.some((image) => image.variant === variant));
	return {images, blocked: guard.blocked, absent};
}
