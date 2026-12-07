import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {findDocumentTitle, findMetaContent} from '../shared/html.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {stripTitleSuffix} from '../shared/titles.ts';
import {parseAmericasStorePage} from './americasStore.ts';
import {eshopTitleImages, parseEshopTitlePage} from './eshopTitle.ts';
import {scanEuropeMedia} from './europeMedia.ts';
import {orNull, resolvedEuropeMediaImages} from './europeProduct.ts';
import {japanSearchUrl, parseJapanSearch, parseJapanStorePage} from './japanStore.ts';
import type {NintendoPlatform} from './platform.ts';

/**
 * Readers of the store pages of each region, for pages whose kind is not known in advance: the
 * page that an eShop address (`ec.nintendo.com/…`) redirects to.
 */

/** The art and the ids of a product, as a store page gives them. */
export interface StorePageContent {
	readonly title: string | null;
	readonly images: readonly DiscoveredImage[];
	/** Application id of the product, the same in every region. */
	readonly applicationId?: string;
	readonly platform?: NintendoPlatform;
	/** Kind of page and the id of the product in its address, when the page gives it. */
	readonly source?: StorePageSource;
}

/** What gives back the address of a store page (see `NintendoRegionalSearch.storePage`). */
export type StorePageSource =
	/** A title page of the web eShop: `ec.nintendo.com/<COUNTRY>/<language>/titles/<nsuid>`. */
	| { readonly kind: 'eshop'; readonly nsuid: string }
	/** A store page of the Americas: `www.nintendo.com/<locale>/store/products/<urlKey>/`. */
	| { readonly kind: 'americas'; readonly urlKey: string }
	/** A product page of the Japanese store: `store-jp.nintendo.com/item/software/D<nsuid>`. */
	| { readonly kind: 'japan'; readonly nsuid: string };

/**
 * Reads a product page of the Japanese store and adds the square icon of the search API of
 * Nintendo Japan, which comes first because it is the cover of the game.
 * @param html - The page.
 * @param nsuid - eShop id of the product; by default the one in the paths of its pictures.
 */
export async function readJapanStorePage(html: string, context: ExtractionContext, nsuid?: string): Promise<StorePageContent> {
	const page = parseJapanStorePage(html);
	const productNsuid = nsuid ?? page.nsuid;
	const content = {
		title: page.title,
		images: page.images,
		...(page.applicationId ? {applicationId: page.applicationId} : {}),
		...(productNsuid ? {source: {kind: 'japan', nsuid: productNsuid} as const} : {}),
	};
	if (context.isArchive || !page.title || !productNsuid) return content;

	const title = page.title;
	const searched = await orNull(async () => parseJapanSearch(await context.http.getText(japanSearchUrl(title), {signal: context.signal}), productNsuid), context.signal);
	const images = new ImageCollection();
	images.addAll((searched ?? []).filter(({variant}) => variant === 'square'));
	images.addAll(page.images);
	images.addAll(searched ?? []);
	return {...content, images: images.toArray()};
}

/**
 * Reads a store page of any region: a title page of the web eShop, a store page of the Americas,
 * a product page of the Japanese store or a game page of Europe.
 * @param html - The page.
 * @param context - HTTP client and cancellation, for the art that the page points to.
 * @param eshopAddOnUrl - Address of the eShop page of an add-on, for a page of the web eShop.
 */
export async function readAnyStorePage(html: string, context: ExtractionContext, eshopAddOnUrl?: (nsuid: string) => string): Promise<StorePageContent> {
	const eshop = parseEshopTitlePage(html);
	if (eshop) {
		return {
			title: eshop.name ?? stripTitleSuffix(findDocumentTitle(html)),
			images: eshopTitleImages(eshop, eshopAddOnUrl),
			...(eshop.applicationId ? {applicationId: eshop.applicationId} : {}),
			...(eshop.platform ? {platform: eshop.platform} : {}),
			...(eshop.nsuid ? {source: {kind: 'eshop', nsuid: eshop.nsuid} as const} : {}),
		};
	}
	const {urlKey, ...americas} = parseAmericasStorePage(html);
	if (americas.images.length > 0) return {...americas, ...(urlKey ? {source: {kind: 'americas', urlKey} as const} : {})};
	const japan = await readJapanStorePage(html, context);
	if (japan.images.length > 0) return japan;
	const title = stripTitleSuffix(findMetaContent(html, 'og:title') ?? findDocumentTitle(html));
	return {title, images: await resolvedEuropeMediaImages(scanEuropeMedia(html), context)};
}
