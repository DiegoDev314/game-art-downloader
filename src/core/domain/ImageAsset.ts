/**
 * Site-agnostic groups used to organise images in the gallery and in the ZIP archive.
 * The order of this list is the order in which categories are displayed.
 */
export const IMAGE_CATEGORIES = ['cover', 'screenshot', 'artwork', 'logo', 'other'] as const;

/** One of {@link IMAGE_CATEGORIES}. */
export type ImageCategory = (typeof IMAGE_CATEGORIES)[number];

/**
 * Optional refinement of a category, such as the shape of a cover.
 * Keep this vocabulary small and generic so that every provider can reuse it;
 * each value needs a translation (`variant.<value>`) and a file-name slug.
 */
export const IMAGE_VARIANTS = [
	'square',
	'portrait',
	'wide',
	'fourByThree',
	'edition',
	'background',
	'backgroundLayer',
	'character',
	'mobile',
] as const;

/** One of {@link IMAGE_VARIANTS}. */
export type ImageVariant = (typeof IMAGE_VARIANTS)[number];

/** Where an image belongs: its category and, optionally, a more specific variant. */
export interface ImageClassification {
	readonly category: ImageCategory;
	readonly variant?: ImageVariant;
}

/**
 * How an image relates to the art that the store shows today:
 * - `seasonal`: seasonal art (a sale, an event) that the store shows now instead of its usual art;
 * - `pastSeasonal`: the seasonal art of a past event, still on the CDN;
 * - `archived`: an earlier version of a file that the store has replaced since, as the Internet
 *   Archive kept it.
 */
export const ART_VERSION_KINDS = ['seasonal', 'pastSeasonal', 'archived'] as const;

/** One of {@link ART_VERSION_KINDS}. */
export type ArtVersionKind = (typeof ART_VERSION_KINDS)[number];

/** Marks an image that is not the usual, current art of the game (see {@link ART_VERSION_KINDS}). */
export interface ArtVersion {
	readonly kind: ArtVersionKind;
	/** When this version was seen, as an ISO 8601 date: for `archived`, its first capture. */
	readonly date?: string;
}

/** Downloadable content (DLC, add-on) of the game that an image belongs to. */
export interface AddOnReference {
	/** Identifier of the add-on in its store, unique within an extraction. */
	readonly id: string;
	/** Name of the add-on, as published by the store. It is not translated. */
	readonly name: string;
	/** Kind of add-on as the store calls it in the page language, e.g. "Costume" or "Expansion pass". */
	readonly kind?: string;
	/** Page of the add-on in its store, to open it from the gallery. */
	readonly pageUrl?: string;
}

/** An image found by a provider on a web page, before it is given a file name. */
export interface DiscoveredImage extends ImageClassification {
	/** Set when the image shows an add-on of the game instead of the game itself. */
	readonly addOn?: AddOnReference;
	/**
	 * Store locales (`ja-jp`, `zh-hant-hk`…) where the image was found, set only for images that
	 * come from the store of another language than the page the user gave. An image that the page
	 * itself shows has no locales, even when other stores show it too (the gallery still shows the
	 * store of the link on it, but its file name does not change).
	 */
	readonly locales?: readonly string[];
	/**
	 * Set for art that is not the usual, current art of the game: seasonal art, or an older
	 * version. The interface labels it, and its file name says so (`cover-wide-seasonal-01`).
	 */
	readonly version?: ArtVersion;
	/** Stable identifier, unique within an extraction (usually the canonical CDN URL). */
	readonly id: string;
	/** Small rendition used by the gallery grid. */
	readonly previewUrl: string;
	/** Optional responsive candidates for the grid, in `srcset` syntax. */
	readonly previewSrcSet?: string;
	/** Larger rendition used by the preview dialog. */
	readonly largePreviewUrl: string;
	/** Best rendition available: this is the file that gets downloaded. */
	readonly downloadUrl: string;
	/** Name of the asset on its CDN, kept for provenance. */
	readonly sourceName: string;
	/** Alternative text published by the source site, if any. */
	readonly altText?: string;
}

/** A discovered image with a stable, human-friendly file name. */
export interface ImageAsset extends DiscoveredImage {
	/**
	 * File name without extension, e.g. `cover-portrait-01`. It is unique among the images of
	 * the game, and among the images of each add-on (each add-on gets its own folder).
	 */
	readonly fileStem: string;
}

/**
 * Key of the group an image is shown in: `''` for the game itself, or the add-on id.
 * @param image - Any discovered image.
 */
export function imageGroupOf(image: Pick<DiscoveredImage, 'addOn'>): string {
	return image.addOn?.id ?? '';
}

/**
 * Stable sort used everywhere images are listed: the images of the game first, then each
 * add-on in the order it was first found; inside each group, by {@link IMAGE_CATEGORIES}.
 * @param images - Images in the order they were found.
 * @param tieBreak - Optional comparison applied inside a category (e.g. by aspect ratio).
 */
export function sortImagesByGroup<T extends DiscoveredImage>(images: readonly T[], tieBreak?: (a: T, b: T) => number): T[] {
	const groupOrder = new Map<string, number>([['', -1]]);
	for (const image of images) {
		const group = imageGroupOf(image);
		if (!groupOrder.has(group)) groupOrder.set(group, groupOrder.size);
	}
	const rank = (image: T): number => groupOrder.get(imageGroupOf(image)) ?? 0;
	return images.toSorted(
		(a, b) =>
			rank(a) - rank(b) ||
			IMAGE_CATEGORIES.indexOf(a.category) - IMAGE_CATEGORIES.indexOf(b.category) ||
			(tieBreak?.(a, b) ?? 0),
	);
}
