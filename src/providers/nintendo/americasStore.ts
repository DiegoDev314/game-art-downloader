import type {AddOnReference, DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import {findMetaContent} from '../shared/html.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {asArray, asIdentifier, asRecord, asText, readPath} from '../shared/json.ts';
import {findNextData} from '../shared/nextJs.ts';
import {stripTitleSuffix} from '../shared/titles.ts';
import {createAmericasImage, createIconImage} from './cdn.ts';
import {NINTENDO_HOSTS} from './hosts.ts';
import {type NintendoPlatform, readNintendoPlatform} from './platform.ts';

/**
 * Reader of the store pages of Nintendo of America on Nintendo.com:
 * `www.nintendo.com/<locale>/store/products/<slug>/` (`us`, `es-mx`, `pt-br`, `en-ca`…).
 *
 * The page embeds the Apollo cache of the store in `__NEXT_DATA__`. Each `Product:{"sku":"…"}`
 * entry has the hero banner of the eShop (`productImage`, 1920 × 1080), the icon of the game
 * (`productImage({"shape":"square"})`, usually a Cloudinary `fetch` of the 1024 × 1024 console icon),
 * the screenshots and videos (`productGallery`) and the add-ons (`downloadableContents`), whose
 * entries are in the same cache. The images are on Cloudinary, named after their SHA-256.
 */

/** Store pages of the Americas: `/<locale>/store/products/<slug>/`. */
export const AMERICAS_STORE_PATH = /^\/(?:[a-z]{2}|[a-z]{2}-[a-z]{2})\/store\/products\/[^/]+\/?$/i;

const SQUARE_IMAGE_FIELD = 'productImage({"shape":"square"})';
const RELATIVE_URL_FIELD = 'url({"relative":true})';

/** What a store page of the Americas gives. */
export interface AmericasStorePage {
	readonly title: string | null;
	readonly images: readonly DiscoveredImage[];
	/** Application id of the product, the same in every region. */
	readonly applicationId?: string;
	readonly platform?: NintendoPlatform;
	/** Slug of the product in the address of its page (`urlKey`). */
	readonly urlKey?: string;
}

/**
 * Extracts the title and the images of a store page of the Americas. It performs no I/O.
 * @param html - Full HTML document.
 * @param url - URL of the page, to find the product when the page does not name it.
 */
export function parseAmericasStorePage(html: string, url?: URL): AmericasStorePage {
	const pageProps = readPath(findNextData(html), 'props', 'pageProps');
	const cache = asRecord(readPath(pageProps, 'initialApolloState')) ?? {};
	const product = findPageProduct(cache, asIdentifier(readPath(pageProps, 'analytics', 'product', 'nsuid')), url && slugOf(url));
	const fallbackTitle = stripTitleSuffix(findMetaContent(html, 'og:title'));
	if (!product) return {title: fallbackTitle, images: []};

	const images = new ImageCollection();
	images.addAll(productImages(product));
	for (const reference of asArray(product.downloadableContents)) {
		const addOn = asRecord(cache[asText(asRecord(reference)?.['__ref']) ?? '']);
		if (addOn) images.addAll(productImages(addOn, addOnReference(addOn)));
	}
	const applicationId = asText(product.applicationId);
	const platform = readNintendoPlatform(readPath(product, 'platform', 'code'));
	const urlKey = asText(product.urlKey);
	return {
		title: asText(product.name) ?? fallbackTitle,
		images: images.toArray(),
		...(applicationId ? {applicationId} : {}),
		...(platform ? {platform} : {}),
		...(urlKey ? {urlKey} : {}),
	};
}

/** The product that the page describes: the one of the analytics data, else the one of the URL slug. */
function findPageProduct(cache: Record<string, unknown>, nsuid: string | undefined, slug: string | undefined): Record<string, unknown> | undefined {
	const products = Object.entries(cache)
		.filter(([key]) => key.startsWith('Product:'))
		.map(([, value]) => asRecord(value))
		.filter((product): product is Record<string, unknown> => product !== undefined);
	return (
		(nsuid ? products.find((product) => asIdentifier(product.nsuid) === nsuid) : undefined) ??
		(slug ? products.find((product) => asText(product.urlKey) === slug) : undefined)
	);
}

/** Hero banner, icon and screenshots of a product. */
function productImages(product: Record<string, unknown>, addOn?: AddOnReference): DiscoveredImage[] {
	const extras = addOn ? {addOn} : {};
	const images: DiscoveredImage[] = [];
	const hero = asText(asRecord(product.productImage)?.publicId);
	if (hero) images.push(createAmericasImage(hero, {category: 'cover', variant: 'wide'}, extras));

	const square = asRecord(product[SQUARE_IMAGE_FIELD]);
	const squareId = asText(square?.publicId);
	const squareUrl = asText(square?.url);
	const icon = squareId && !squareId.startsWith('http') ? createAmericasImage(squareId, {category: 'cover', variant: 'square'}, extras) : createIconImage(squareId ?? squareUrl ?? '', extras);
	if (icon) images.push(icon);

	for (const item of asArray(product.productGallery)) {
		const asset = asRecord(item);
		const publicId = asText(asset?.publicId);
		if (publicId && asset?.resourceType === 'image') images.push(createAmericasImage(publicId, {category: 'screenshot'}, extras));
	}
	return images;
}

function addOnReference(product: Record<string, unknown>): AddOnReference {
	const nsuid = asIdentifier(product.nsuid) ?? asText(product.sku) ?? 'unknown';
	const kind = asText(readPath(product, 'dlcType', 'label'));
	const path = asText(product[RELATIVE_URL_FIELD]);
	return {
		id: `dlc:${nsuid}`,
		name: asText(product.name) ?? nsuid,
		...(kind ? {kind} : {}),
		...(path?.startsWith('/') ? {pageUrl: `https://${NINTENDO_HOSTS.website}${path}`} : {}),
	};
}

function slugOf(url: URL): string | undefined {
	return url.pathname.split('/').filter(Boolean).at(-1);
}
