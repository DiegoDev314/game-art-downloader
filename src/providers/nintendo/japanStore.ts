import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import {findDocumentTitle, findMetaContent, unescapeEmbeddedUrls} from '../shared/html.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {asArray, asIdentifier, asRecord, asText} from '../shared/json.ts';
import {stripTitleSuffix} from '../shared/titles.ts';
import {createEshopImage, findEshopImageHash} from './cdn.ts';
import {NINTENDO_HOSTS} from './hosts.ts';

/**
 * Readers for Japan: the product pages of My Nintendo Store
 * (`store-jp.nintendo.com/item/software/D<nsuid>`) and the search API of Nintendo Japan.
 *
 * The store copies the eShop pictures of the product to its Salesforce Commerce Cloud catalogue,
 * keeping their SHA-256 names: `…/products/D<nsuid>/heroBanner/<sha256>.jpg` and
 * `…/screenShot/<sha256>.jpg`. They are read from the eShop CDN, byte for byte.
 *
 * The search API (`search.nintendo.jp/nintendo_soft/search.json?q=<text>`) adds the square icon of
 * the game with its Japanese logo (`siurl`, 1024 × 1024), together with the hero banner (`iurl`)
 * and the screenshots (`sslurl`), all as SHA-256 names. It only searches by text, so the item of
 * the product is recognised by its eShop id.
 */

/** Product pages: `/item/software/D<nsuid>`. */
export const JAPAN_STORE_PATH = /^\/item\/software\/D(\d{14})\/?$/i;

/** Matches the eShop pictures of a product in the catalogue; group 1 is the folder. */
const CATALOGUE_IMAGE_PATTERN = /\/products\/D\d{14}\/(heroBanner|screenShot)\/([\da-f]{64})\.jpe?g/gi;

/** Search answers to read: enough for the product among editions with similar names. */
const SEARCH_LIMIT = 20;

/** The eShop id in the catalogue paths of the page. */
const CATALOGUE_NSUID_PATTERN = /\/products\/D(\d{14})\//i;

/** The application id of the product, in the data of the page (`"c_applicationId":"…"`, maybe escaped). */
const APPLICATION_ID_PATTERN = /c_applicationId\\?"\s*:\s*\\?"([\da-f]{16})/i;

/** What a product page of the Japanese store gives. */
export interface JapanStorePage {
	readonly title: string | null;
	readonly images: readonly DiscoveredImage[];
	/** eShop id of the product, read from the paths of its pictures. */
	readonly nsuid?: string;
	/** Application id of the product, the same in every region. */
	readonly applicationId?: string;
}

/**
 * Extracts the title and the images of a product page of the Japanese store. It performs no I/O.
 * @param html - Full HTML document.
 */
export function parseJapanStorePage(html: string): JapanStorePage {
	const text = unescapeEmbeddedUrls(html);
	const images = new ImageCollection();
	for (const [, folder = '', hash = ''] of text.matchAll(CATALOGUE_IMAGE_PATTERN)) {
		const isHero = folder.toLowerCase() === 'herobanner';
		images.add(createEshopImage(hash.toLowerCase(), isHero ? {category: 'cover', variant: 'wide'} : {category: 'screenshot'}));
	}
	const title = asText(findMetaContent(html, 'og:title')) ?? stripTitleSuffix(findDocumentTitle(html));
	const nsuid = CATALOGUE_NSUID_PATTERN.exec(text)?.[1];
	const applicationId = APPLICATION_ID_PATTERN.exec(html)?.[1]?.toLowerCase();
	return {title: title ?? null, images: images.toArray(), ...(nsuid ? {nsuid} : {}), ...(applicationId ? {applicationId} : {})};
}

/**
 * URL of a text search on the search API of Nintendo Japan.
 * @param text - Text to search, usually the title of the game.
 */
export function japanSearchUrl(text: string): string {
	// Spaces must be `%20`: the API does not read `+` as a space (`URLSearchParams` writes `+`).
	return `https://${NINTENDO_HOSTS.japanSearch}/nintendo_soft/search.json?q=${encodeURIComponent(text)}&limit=${SEARCH_LIMIT}`;
}

/**
 * Reads the images of one product from an answer of the search API: the square icon, the hero
 * banner and the screenshots.
 * @param json - Body of the answer.
 * @param nsuid - eShop id of the product.
 * @returns The images, empty when the answer does not list the product.
 */
export function parseJapanSearch(json: string, nsuid: string): DiscoveredImage[] {
	let answer: unknown;
	try {
		answer = JSON.parse(json);
	} catch {
		return [];
	}
	const item = asArray(asRecord(asRecord(answer)?.result)?.items)
		.map(asRecord)
		.find((candidate) => asIdentifier(candidate?.nsuid) === nsuid || asIdentifier(candidate?.id) === nsuid);
	if (!item) return [];

	const images = new ImageCollection();
	const add = (value: unknown, image: (hash: string) => DiscoveredImage) => {
		const hash = findEshopImageHash(asText(value) ?? '');
		if (hash) images.add(image(hash));
	};
	add(item.siurl, (hash) => createEshopImage(hash, {category: 'cover', variant: 'square'}));
	add(item.iurl, (hash) => createEshopImage(hash, {category: 'cover', variant: 'wide'}));
	for (const screenshot of asArray(item.sslurl)) add(screenshot, (hash) => createEshopImage(hash, {category: 'screenshot'}));
	return images.toArray();
}
