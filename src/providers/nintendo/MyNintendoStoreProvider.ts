import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import {isAbortError} from '../../core/domain/AppError.ts';
import type {ExtractionContext, ImageProvider} from '../../core/ports/ImageProvider.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {scanEuropeMedia} from './europeMedia.ts';
import {readEuropeProductArt, resolvedEuropeMediaImages} from './europeProduct.ts';
import {europeSearchLanguage} from './europeSearch.ts';
import {EUROPE_STORE_PATH, parseEuropeStorePage} from './europeStore.ts';
import {NINTENDO_HOSTS} from './hosts.ts';
import {JAPAN_STORE_PATH, parseJapanStorePage} from './japanStore.ts';
import {nintendoLanguageSearch} from './regionalImages.ts';
import {readJapanStorePage} from './storePages.ts';

/** Product of Xenoblade Chronicles 3, used by the "Try an example" action. */
const EXAMPLE = {europe: 'xenoblade-chronicles-3-70010000053337', japan: 'item/software/D70010000053335'};

/** Locales of the European store, by interface language. */
const EUROPE_LOCALES: Readonly<Record<string, string>> = {es: 'es-es', fr: 'fr-fr', de: 'de-de', it: 'it-it', nl: 'nl-nl', pt: 'pt-pt'};

/**
 * Reads the product pages of My Nintendo Store:
 *
 * - Europe (`store.nintendo.com/<locale>/<slug>-<nsuid>`): the square tile and the screenshots of
 *   the product, completed with the main art of the search API of Nintendo of Europe and the eShop
 *   art of the product. The store sometimes answers with a waiting room (Queue-it) that the proxy
 *   cannot follow: the eShop id of the address is then enough to find the rest of the art.
 * - Japan (`store-jp.nintendo.com/item/software/D<nsuid>`): the eShop hero banner and screenshots,
 *   completed with the square icon of the game (with its Japanese logo) from the search API of
 *   Nintendo Japan.
 */
export class MyNintendoStoreProvider implements ImageProvider {
	readonly id = 'my-nintendo-store';
	readonly displayName = 'My Nintendo Store';
	readonly pageHosts: readonly string[] = [NINTENDO_HOSTS.europeStore, NINTENDO_HOSTS.japanStore, NINTENDO_HOSTS.japanSearch];
	readonly assetHosts: readonly string[] = [NINTENDO_HOSTS.europeAssets, NINTENDO_HOSTS.eshopImages, NINTENDO_HOSTS.website];

	exampleUrl(locale: string): string {
		const language = locale.slice(0, 2).toLowerCase();
		if (language === 'ja') return `https://${NINTENDO_HOSTS.japanStore}/${EXAMPLE.japan}`;
		return `https://${NINTENDO_HOSTS.europeStore}/${EUROPE_LOCALES[language] ?? 'en-gb'}/${EXAMPLE.europe}`;
	}

	canHandle(url: URL): boolean {
		return (
			(url.hostname === NINTENDO_HOSTS.europeStore && EUROPE_STORE_PATH.test(url.pathname)) ||
			(url.hostname === NINTENDO_HOSTS.japanStore && JAPAN_STORE_PATH.test(url.pathname))
		);
	}

	extract(url: URL, context: ExtractionContext): Promise<ProviderResult> {
		const pageUrl = new URL(url);
		pageUrl.hash = '';
		const japan = JAPAN_STORE_PATH.exec(url.pathname);
		if (url.hostname === NINTENDO_HOSTS.japanStore && japan) return this.#extractJapan(pageUrl.href, japan[1] ?? '', context);
		const [, locale = '', nsuid = ''] = EUROPE_STORE_PATH.exec(url.pathname) ?? [];
		return this.#extractEurope(pageUrl.href, locale, nsuid, context);
	}

	async #extractEurope(pageUrl: string, locale: string, nsuid: string, context: ExtractionContext): Promise<ProviderResult> {
		let pageError: unknown;
		let product: ReturnType<typeof parseEuropeStorePage> = null;
		try {
			product = parseEuropeStorePage(await context.http.getText(pageUrl, {signal: context.signal}));
		} catch (error) {
			// The waiting room of the store redirects to a host that the proxy does not reach.
			if (isAbortError(error) || context.signal?.aborted) throw error;
			pageError = error;
		}
		if (product && product.images.length > 0) context.onPartialResult?.({title: product.title ?? null, images: product.images});

		const art = context.isArchive
			? {record: null, eshopImages: []}
			: await readEuropeProductArt({language: europeSearchLanguage(locale), filter: {nsuid_txt: nsuid}, nsuid}, context);
		const images = new ImageCollection();
		images.addAll(product?.images ?? []);
		images.addAll(await resolvedEuropeMediaImages(scanEuropeMedia(...(art.record?.imageUrls ?? [])), context));
		images.addAll(art.eshopImages);
		if (images.size === 0 && pageError !== undefined) throw pageError;
		return {
			title: product?.title ?? art.record?.title ?? null,
			images: images.toArray(),
			...nintendoLanguageSearch({applicationId: product?.applicationId ?? art.record?.applicationId, platform: art.record?.platform}, locale.toLowerCase()),
		};
	}

	async #extractJapan(pageUrl: string, nsuid: string, context: ExtractionContext): Promise<ProviderResult> {
		const html = await context.http.getText(pageUrl, {signal: context.signal});
		const {title, images} = parseJapanStorePage(html);
		context.onPartialResult?.({title, images});
		// The square icon of the search API comes first: it is the cover of the game.
		const page = await readJapanStorePage(html, context, nsuid);
		return {title: page.title, images: page.images, ...nintendoLanguageSearch({applicationId: page.applicationId}, 'ja-jp')};
	}
}
