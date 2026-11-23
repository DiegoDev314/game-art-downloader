import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import {extractScriptElements, findDocumentTitle, isJsonLdScript, parseJsonScripts} from '../shared/html.ts';
import {HtmlPageProvider, type RelatedImages} from '../shared/HtmlPageProvider.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {findJsonLdName} from '../shared/jsonLd.ts';
import {stripTitleSuffix} from '../shared/titles.ts';
import {collectRelatedImages} from './relatedImages.ts';
import {PLAYSTATION_HOSTS, toPlayStationLocale} from './hosts.ts';
import {OPTIONAL_LOCALE_SEGMENT, playStationLocaleOf} from './storeLocales.ts';
import {findStoreGameImages} from './storeGameImages.ts';

/** Store pages that describe a game: `/{locale}/concept/{id}` and `/{locale}/product/{id}`. */
const GAME_PAGE_PATH = new RegExp(`^/${OPTIONAL_LOCALE_SEGMENT}(?:concept|product)/[^/]+`, 'i');

/** Concept id of God of War Ragnarök, used by the "Try an example" action. */
const EXAMPLE_CONCEPT_ID = '10001850';

/**
 * Reads PlayStation Store game pages (`store.playstation.com/…/concept/…` or `…/product/…`).
 *
 * The Store embeds its data as JSON, where every image is described as `{ role, type, url }`.
 * Roles give precise categories (square cover, portrait cover, screenshot, logo…).
 */
export class PlayStationStoreProvider extends HtmlPageProvider {
	override readonly id = 'playstation-store';
	override readonly displayName = 'PlayStation Store';
	override readonly pageHosts: readonly string[] = [PLAYSTATION_HOSTS.store];
	override readonly assetHosts: readonly string[] = [PLAYSTATION_HOSTS.imageApi];

	override exampleUrl(locale: string): string {
		return `https://${PLAYSTATION_HOSTS.store}/${toPlayStationLocale(locale)}/concept/${EXAMPLE_CONCEPT_ID}`;
	}

	override canHandle(url: URL): boolean {
		return url.hostname === PLAYSTATION_HOSTS.store && GAME_PAGE_PATH.test(url.pathname);
	}

	protected override parse(html: string): ProviderResult {
		const scripts = extractScriptElements(html);
		const title = findJsonLdName(parseJsonScripts(scripts.filter(isJsonLdScript))) ?? stripTitleSuffix(findDocumentTitle(html));
		return {title, images: findStoreGameImages(html)};
	}

	/**
	 * Images of the add-ons (DLC) of the game, read from their own Store pages. When the Store
	 * does not list them, a notice points to a search on PlayStation.com, whose game pages
	 * often list add-ons that the Store attaches to another product of the game.
	 */
	protected override extractRelated(html: string, url: URL, context: ExtractionContext, base: ProviderResult): Promise<RelatedImages> {
		return collectRelatedImages(html, url, context, base, {
			unlistedAddOnsNotice: ({title}) => ({code: 'addOnsNotListed', alternativeUrl: playStationSearchUrl(url, title)}),
		});
	}
}

/** Search on PlayStation.com for a game, in the locale of the Store page. */
function playStationSearchUrl(storeUrl: URL, title: string | null): string {
	const locale = playStationLocaleOf(storeUrl) ?? 'en-us';
	const query = title ? `?q=${encodeURIComponent(title)}` : '';
	return `https://${PLAYSTATION_HOSTS.website[0]}/${locale}/search/${query}`;
}
