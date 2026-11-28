import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import type {ExtractionContext, ImageProvider} from '../../core/ports/ImageProvider.ts';
import {findDocumentTitle, findMetaContent} from '../shared/html.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {stripTitleSuffix} from '../shared/titles.ts';
import {AMERICAS_STORE_PATH, parseAmericasStorePage} from './americasStore.ts';
import {scanEuropeMedia} from './europeMedia.ts';
import {europeMediaImages, readEuropeProductArt, resolvedEuropeMediaImages} from './europeProduct.ts';
import {europeSearchLanguage} from './europeSearch.ts';
import {NINTENDO_ASSET_HOSTS, NINTENDO_HOSTS} from './hosts.ts';
import {nintendoLanguageSearch} from './regionalImages.ts';

/**
 * Game pages of Nintendo of Europe: `/<locale>/<Games>/…/<Game>-<page id>.html`, where the games
 * section is translated (`Games`, `Juegos`, `Spiele`, `Jeux`, `Giochi`, `Jogos`). Group 1 is the
 * locale and group 2 the page id (`fs_id` in the search API).
 */
const EUROPE_GAME_PATH = /^\/([a-z]{2}-[a-z]{2})\/(?:Games|Juegos|Spiele|Jeux|Giochi|Jogos)\/(?:[^/]+\/)*[^/]+-(\d+)\.html$/i;

/** Pages of Xenoblade Chronicles 3, used by the "Try an example" action. */
const EXAMPLE_PAGES = {
	americas: 'store/products/xenoblade-chronicles-3-switch/',
	europe: {
		en: 'en-gb/Games/Nintendo-Switch-games/Xenoblade-Chronicles-3-2168340.html',
		es: 'es-es/Juegos/Juegos-de-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html',
		fr: 'fr-fr/Jeux/Jeux-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html',
		de: 'de-de/Spiele/Nintendo-Switch-Spiele/Xenoblade-Chronicles-3-2168340.html',
		it: 'it-it/Giochi/Giochi-per-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html',
		pt: 'pt-pt/Jogos/Jogos-para-a-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html',
	} as Readonly<Record<string, string>>,
};

/** Locales of Nintendo.com in the Americas, by interface language. */
const AMERICAS_LOCALES: Readonly<Record<string, string>> = {'en-us': 'us', 'pt-br': 'pt-br', 'es-mx': 'es-mx', 'en-ca': 'en-ca', 'fr-ca': 'fr-ca'};

/**
 * Reads the game pages of Nintendo.com:
 *
 * - Store pages of the Americas (`/us/store/products/…`): the eShop hero banner, the icon of the
 *   game, the screenshots and the hero banners of the add-ons, all in the data of the page.
 * - Game pages of Europe (`/es-es/Juegos/…-2168340.html`): the media files of the page (screenshots,
 *   character art, backgrounds…), completed with the main art of the search API (square image,
 *   banners, box art) and the eShop art of the product (hero banner, screenshots, add-ons).
 */
export class NintendoWebsiteProvider implements ImageProvider {
	readonly id = 'nintendo-website';
	readonly displayName = 'Nintendo.com';
	readonly pageHosts: readonly string[] = [NINTENDO_HOSTS.website, NINTENDO_HOSTS.websiteApex, NINTENDO_HOSTS.europeSearch];
	readonly assetHosts: readonly string[] = NINTENDO_ASSET_HOSTS;

	exampleUrl(locale: string): string {
		const normalized = locale.toLowerCase();
		const americas = AMERICAS_LOCALES[normalized];
		const path = americas ? `${americas}/${EXAMPLE_PAGES.americas}` : (EXAMPLE_PAGES.europe[normalized.slice(0, 2)] ?? EXAMPLE_PAGES.europe.en);
		return `https://${NINTENDO_HOSTS.website}/${path}`;
	}

	canHandle(url: URL): boolean {
		const isWebsite = url.hostname === NINTENDO_HOSTS.website || url.hostname === NINTENDO_HOSTS.websiteApex;
		return isWebsite && (AMERICAS_STORE_PATH.test(url.pathname) || EUROPE_GAME_PATH.test(url.pathname));
	}

	async extract(url: URL, context: ExtractionContext): Promise<ProviderResult> {
		const pageUrl = new URL(url);
		pageUrl.hostname = NINTENDO_HOSTS.website;
		pageUrl.hash = '';
		const html = await context.http.getText(pageUrl.href, {signal: context.signal});
		const europe = EUROPE_GAME_PATH.exec(url.pathname);
		if (europe) return this.#extractEuropeGame(html, europe[1] ?? '', europe[2] ?? '', context);

		const {title, images, applicationId, platform} = parseAmericasStorePage(html, url);
		return {title, images, ...nintendoLanguageSearch({applicationId, platform}, americasStoreLocale(url))};
	}

	/** The art of a European game page, completed with the search API and the eShop. */
	async #extractEuropeGame(html: string, locale: string, pageId: string, context: ExtractionContext): Promise<ProviderResult> {
		const pageTitle = stripTitleSuffix(findMetaContent(html, 'og:title') ?? findDocumentTitle(html));
		context.onPartialResult?.({title: pageTitle, images: europeMediaImages(scanEuropeMedia(html))});

		// A snapshot only has the page: the search API and the eShop are not archived.
		const art = context.isArchive
			? {record: null, eshopImages: []}
			: await readEuropeProductArt({language: europeSearchLanguage(locale), filter: {fs_id: pageId}}, context);
		const images = new ImageCollection();
		// The main art of the search API comes first: it is the key art of the game.
		images.addAll(await resolvedEuropeMediaImages(scanEuropeMedia(...(art.record?.imageUrls ?? []), html), context));
		images.addAll(art.eshopImages);
		return {
			title: art.record?.title ?? pageTitle,
			images: images.toArray(),
			...nintendoLanguageSearch({applicationId: art.record?.applicationId, platform: art.record?.platform}, locale.toLowerCase()),
		};
	}
}

/** Store locale of a store page of the Americas: `/us/…` is `en-us`, `/es-mx/…` is `es-mx`. */
function americasStoreLocale(url: URL): string | null {
	const segment = url.pathname.split('/')[1]?.toLowerCase();
	if (!segment) return null;
	return segment === 'us' ? 'en-us' : segment;
}
