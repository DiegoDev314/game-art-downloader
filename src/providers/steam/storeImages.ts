import type {AddOnReference, ArtVersion, DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import {STEAM_ASSET_BASE} from './hosts.ts';
import {DEFAULT_STEAM_LANGUAGE, type SteamLanguage} from './languages.ts';
import type {StoreAssetKey, StoreItem, StoreItemArt} from './storeApi.ts';

/**
 * Turns the store items of the Steam API into images of the gallery (pure functions).
 *
 * | Art                   | Size (normal / `_2x`)       | Category / variant     |
 * |-----------------------|-----------------------------|------------------------|
 * | `header`              | 460 × 215 / 920 × 430       | cover / wide           |
 * | `main_capsule`        | 616 × 353 / 1232 × 706      | cover / wide           |
 * | `small_capsule`       | 231 × 87 / 462 × 174        | cover / wide           |
 * | `hero_capsule`        | 374 × 448 / 748 × 896       | cover / portrait       |
 * | `library_capsule`     | 300 × 450 / 600 × 900       | cover / portrait       |
 * | `library_hero`        | 1920 × 620 / 3840 × 1240    | artwork / background   |
 * | `raw_page_background` | as uploaded                 | artwork / background   |
 * | logo (`logo.png`)     | as uploaded, transparent    | logo                   |
 * | screenshots           | as uploaded (often 4K)      | screenshot             |
 */
const ART_CLASSIFICATIONS: Readonly<Record<StoreAssetKey, ImageClassification>> = {
	header: {category: 'cover', variant: 'wide'},
	main_capsule: {category: 'cover', variant: 'wide'},
	small_capsule: {category: 'cover', variant: 'wide'},
	hero_capsule: {category: 'cover', variant: 'portrait'},
	library_capsule: {category: 'cover', variant: 'portrait'},
	library_hero: {category: 'artwork', variant: 'background'},
	raw_page_background: {category: 'artwork', variant: 'background'},
	// The blurred and darkened background that the store page builds from the raw one.
	page_background: {category: 'artwork', variant: 'background'},
};

/** Seasonal art replaces a file with one named `…_alt_assets_<n>…`. */
const SEASONAL_FILE = /_alt_assets_(\d+)/;

/** Options of {@link storeItemImages}. */
export interface StoreItemImageOptions {
	/** Set when the item is a DLC of the game. */
	readonly addOn?: AddOnReference;
	/** Set for the art of another language than the page (see `DiscoveredImage.locales`). */
	readonly locale?: string;
}

/**
 * Images of a store item: the art that the store shows now, the usual art when seasonal art
 * replaces it, and the screenshots. Seasonal art is marked with the version `seasonal`.
 */
export function storeItemImages(item: StoreItem, {addOn, locale}: StoreItemImageOptions = {}): DiscoveredImage[] {
	const extra = {...(addOn ? {addOn} : {}), ...(locale ? {locales: [locale]} : {})};
	const images = new Map<string, DiscoveredImage>();
	for (const art of [item.art, item.baseArt]) {
		for (const image of artImages(art)) if (!images.has(image.id)) images.set(image.id, {...image, ...extra});
	}
	for (const url of item.screenshots) {
		const id = withoutQuery(url);
		if (images.has(id)) continue;
		images.set(id, {
			id,
			category: 'screenshot',
			previewUrl: screenshotSize(url, '600x338'),
			largePreviewUrl: screenshotSize(url, '1920x1080'),
			downloadUrl: url,
			sourceName: fileName(url),
			...extra,
		});
	}
	return [...images.values()];
}

function artImages(art: StoreItemArt | undefined): DiscoveredImage[] {
	if (!art) return [];
	return [...art.files].flatMap(([key, {url, url2x}]) => {
		// The raw background is the original picture; the page background is made from it.
		if (key === 'page_background' && art.files.has('raw_page_background')) return [];
		const best = url2x ?? url;
		const version = seasonalVersion(best);
		return [{
			id: withoutQuery(best),
			...ART_CLASSIFICATIONS[key],
			previewUrl: url,
			largePreviewUrl: best,
			downloadUrl: best,
			sourceName: fileName(best),
			...(version ? {version} : {}),
		}];
	});
}

function seasonalVersion(url: string): ArtVersion | undefined {
	return SEASONAL_FILE.test(fileName(url)) ? {kind: 'seasonal'} : undefined;
}

/**
 * Number of the seasonal art that the store shows now (`alt_assets_9` → 9), or `null` when the
 * store shows the usual art.
 */
export function activeSeasonalNumber(item: StoreItem): number | null {
	const numbers = [...(item.art?.files.values() ?? [])].flatMap(({url}) => {
		const match = SEASONAL_FILE.exec(fileName(url));
		return match ? [Number(match[1])] : [];
	});
	return numbers.length > 0 ? Math.max(...numbers) : null;
}

/**
 * URL of a file in the folder of an app that the store does not rename when it changes (a
 * "legacy" path, without the hash folder of the current art), such as the library logo.
 * @param appid - Steam app id.
 * @param file - File name, e.g. `logo.png`.
 * @param lastModified - Cache key of the current art (`?t=`), so a stale cached copy is not used.
 */
export function legacyArtUrl(appid: string, file: string, lastModified?: string): string {
	return `${STEAM_ASSET_BASE}steam/apps/${appid}/${file}${lastModified ? `?t=${lastModified}` : ''}`;
}

/**
 * Files of the library logo of a language, the double size first: `logo_2x.png` and `logo.png`
 * for the base art, `logo_schinese_2x.png` and `logo_schinese.png` for simplified Chinese.
 */
export function logoFileNames(language: SteamLanguage): readonly [string, string] {
	const suffix = language === DEFAULT_STEAM_LANGUAGE ? '' : `_${language}`;
	return [`logo${suffix}_2x.png`, `logo${suffix}.png`];
}

/**
 * Image of a library logo (a transparent PNG with the name of the game).
 * @param url - URL of the largest file found.
 * @param previewUrl - URL of a smaller file, if any.
 * @param locale - Set for the logo of another language than the page.
 */
export function logoImage(url: string, previewUrl: string = url, locale?: string): DiscoveredImage {
	return {
		id: withoutQuery(url),
		category: 'logo',
		previewUrl,
		largePreviewUrl: url,
		downloadUrl: url,
		sourceName: fileName(url),
		...(locale ? {locales: [locale]} : {}),
	};
}

/**
 * URL of a screenshot at another size, which the CDN makes from the original:
 * `ss_<hash>.jpg` → `ss_<hash>.600x338.jpg`.
 */
export function screenshotSize(url: string, size: string): string {
	return url.replace(/(\/ss_[0-9a-f]+)\.jpg(?=$|\?)/i, `$1.${size}.jpg`);
}

/** The URL without its query string (the `?t=` cache key): the same file has one id. */
export function withoutQuery(url: string): string {
	const index = url.indexOf('?');
	return index === -1 ? url : url.slice(0, index);
}

/** Last part of the path of a URL. */
export function fileName(url: string): string {
	return withoutQuery(url).split('/').at(-1) ?? url;
}
