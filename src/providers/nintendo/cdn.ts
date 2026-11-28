import type {AddOnReference, DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import {NINTENDO_HOSTS} from './hosts.ts';

/**
 * Builders of {@link DiscoveredImage}s for the image CDNs of Nintendo.
 *
 * - `img-eshop.cdn.nintendo.net/i/<sha256>.jpg`: the pictures of the eShop (hero banners,
 *   screenshots, square icons). The name is the SHA-256 of the file, so the same picture has the
 *   same name in every region and every store that shows it. The bare URL is the original file;
 *   `?w=` resizes it, but only to 640, 1000 or 1920 pixels (other widths answer 404). Some files
 *   are served as `application/octet-stream`.
 * - `atum-img-lp1.cdn.nintendo.net/i/c/<id>_<size>`: the icon of a game, as the console shows it,
 *   from 128 to 1024 pixels.
 * - `assets.nintendo.com` (Cloudinary of the Americas): the bare URL is the original file.
 * - `assets.nintendo.eu` (Cloudinary of Europe): every delivery is encoded again, even without
 *   parameters; `q_100` gives the closest copy of the original. Ids that Cloudinary generated
 *   (20 random letters and digits) are only served as `private`; named ids as `upload`.
 */

/** Optional information attached to an image. */
export interface ImageExtras {
	readonly addOn?: AddOnReference;
	readonly altText?: string;
}

/** A SHA-256 written in hexadecimal, as the eShop names its pictures. */
const SHA256_NAME = /(?:^|[/_])([\da-f]{64})(?:\.jpe?g)?(?=[?#]|$)/i;
const ICON_URL = /https:\/\/atum-img-lp1\.cdn\.nintendo\.net\/i\/c\/([\da-f]{32})(?:_\d+)?/i;
const GENERATED_CLOUDINARY_ID = /^[a-z\d]{16,32}$/;

const ESHOP_PREVIEW_WIDTH = 640;
const ESHOP_PREVIEW_WIDTH_2X = 1000;
const ESHOP_LARGE_WIDTH = 1920;
const ICON_PREVIEW_SIZE = 512;
const ICON_ORIGINAL_SIZE = 1024;
const CLOUDINARY_PREVIEW_WIDTH = 440;
const CLOUDINARY_LARGE_WIDTH = 1920;

/**
 * Finds the SHA-256 name of an eShop picture in any URL that serves it: the eShop CDN, or a
 * store CDN that keeps the name (`…/screenshots/<sha256>`, `…/heroBanner/<sha256>.jpg`…).
 * @returns The name in lower case, or `null` when the URL has none.
 */
export function findEshopImageHash(url: string): string | null {
	return SHA256_NAME.exec(url)?.[1]?.toLowerCase() ?? null;
}

/**
 * URL of the original file of an eShop picture.
 * @param hash - SHA-256 name of the picture.
 */
export function eshopImageUrl(hash: string): string {
	return `https://${NINTENDO_HOSTS.eshopImages}/i/${hash}.jpg`;
}

/**
 * Builds the image of an eShop picture, downloaded byte for byte from the eShop CDN.
 * @param hash - SHA-256 name of the picture.
 * @param classification - Category and variant of the image.
 * @param extras - Add-on and alternative text, if any.
 */
export function createEshopImage(hash: string, classification: ImageClassification, extras: ImageExtras = {}): DiscoveredImage {
	const original = eshopImageUrl(hash);
	const preview = `${original}?w=${ESHOP_PREVIEW_WIDTH}`;
	return {
		id: original,
		...classification,
		...extras,
		previewUrl: preview,
		previewSrcSet: `${preview} ${ESHOP_PREVIEW_WIDTH}w, ${original}?w=${ESHOP_PREVIEW_WIDTH_2X} ${ESHOP_PREVIEW_WIDTH_2X}w`,
		largePreviewUrl: `${original}?w=${ESHOP_LARGE_WIDTH}`,
		downloadUrl: original,
		sourceName: hash,
	};
}

/**
 * Builds the image of an eShop picture from any URL that serves it.
 * @returns `null` when the URL does not name an eShop picture.
 */
export function createEshopImageFromUrl(url: string, classification: ImageClassification, extras?: ImageExtras): DiscoveredImage | null {
	const hash = findEshopImageHash(url);
	return hash ? createEshopImage(hash, classification, extras) : null;
}

/**
 * Builds the image of the icon of a game, at its largest size (1024 × 1024).
 * @param url - Any URL that contains an icon URL, e.g. a Cloudinary `fetch` of it.
 * @returns `null` when the URL does not contain an icon URL.
 */
export function createIconImage(url: string, extras: ImageExtras = {}): DiscoveredImage | null {
	const id = ICON_URL.exec(url)?.[1]?.toLowerCase();
	if (!id) return null;
	const base = `https://${NINTENDO_HOSTS.icons}/i/c/${id}`;
	const original = `${base}_${ICON_ORIGINAL_SIZE}`;
	return {
		id: original,
		category: 'cover',
		variant: 'square',
		...extras,
		previewUrl: `${base}_${ICON_PREVIEW_SIZE}`,
		previewSrcSet: `${base}_${ICON_PREVIEW_SIZE} ${ICON_PREVIEW_SIZE}w, ${original} ${ICON_ORIGINAL_SIZE}w`,
		largePreviewUrl: original,
		downloadUrl: original,
		sourceName: id,
	};
}

/**
 * Builds an image of the Cloudinary CDN of the Americas, downloaded as the original file.
 * @param publicId - Cloudinary id, e.g. `store/software/switch/70010000053336/<sha256>`.
 */
export function createAmericasImage(publicId: string, classification: ImageClassification, extras: ImageExtras = {}): DiscoveredImage {
	const id = publicId.replace(/^\/+/, '');
	const base = `https://${NINTENDO_HOSTS.americasAssets}/image/upload/`;
	const rendition = (width: number) => `${base}c_limit,w_${width}/q_auto/f_auto/${id}`;
	return {
		id: `${base}${id}`,
		...classification,
		...extras,
		previewUrl: rendition(CLOUDINARY_PREVIEW_WIDTH),
		previewSrcSet: `${rendition(CLOUDINARY_PREVIEW_WIDTH)} ${CLOUDINARY_PREVIEW_WIDTH}w, ${rendition(CLOUDINARY_PREVIEW_WIDTH * 2)} ${CLOUDINARY_PREVIEW_WIDTH * 2}w`,
		largePreviewUrl: rendition(CLOUDINARY_LARGE_WIDTH),
		downloadUrl: `${base}${id}`,
		sourceName: lastSegment(id),
	};
}

/**
 * Builds an image of the Cloudinary CDN of Europe, downloaded at the highest quality it serves.
 * @param publicId - Cloudinary id: a path such as `MNS/NOE/<nsuid>/<name>` or a generated id.
 */
export function createEuropeImage(publicId: string, classification: ImageClassification, extras: ImageExtras = {}): DiscoveredImage {
	const id = publicId.trim().replace(/^\/+/, '');
	const base = `https://${NINTENDO_HOSTS.europeAssets}/image/${isGeneratedEuropeId(id) ? 'private' : 'upload'}/`;
	const rendition = (width: number) => `${base}f_auto,c_limit,w_${width},q_auto/${id}`;
	return {
		id: `${base}${id}`,
		...classification,
		...extras,
		previewUrl: rendition(CLOUDINARY_PREVIEW_WIDTH),
		previewSrcSet: `${rendition(CLOUDINARY_PREVIEW_WIDTH)} ${CLOUDINARY_PREVIEW_WIDTH}w, ${rendition(CLOUDINARY_PREVIEW_WIDTH * 2)} ${CLOUDINARY_PREVIEW_WIDTH * 2}w`,
		largePreviewUrl: rendition(CLOUDINARY_LARGE_WIDTH),
		downloadUrl: `${base}q_100/${id}`,
		sourceName: lastSegment(id),
	};
}

/** Tells whether a Cloudinary id of Europe was generated by Cloudinary (served as `private`). */
export function isGeneratedEuropeId(publicId: string): boolean {
	return GENERATED_CLOUDINARY_ID.test(publicId);
}

/** Last segment of a path without its image extension. Names may contain dots: `1.1_ProductTile_…`. */
function lastSegment(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1).replace(/\.(?:jpe?g|png|webp|gif|avif)$/i, '');
}
