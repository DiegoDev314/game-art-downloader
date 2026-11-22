import type { ProviderResult } from '../../core/domain/ExtractionResult.ts';
import { extractScriptElements, findDocumentTitle, isJsonDataScript, isJsonLdScript, parseJsonScripts } from '../shared/html.ts';
import { HtmlPageProvider } from '../shared/HtmlPageProvider.ts';
import type { DiscoveredImage } from '../../core/domain/ImageAsset.ts';
import type { ExtractionContext } from '../../core/ports/ImageProvider.ts';
import { ImageCollection } from '../shared/ImageCollection.ts';
import { findJsonLdName } from '../shared/jsonLd.ts';
import { stripTitleSuffix } from '../shared/titles.ts';
import { collectAddOnImages } from './addOnImages.ts';
import { PLAYSTATION_HOSTS, toPlayStationLocale } from './hosts.ts';
import { createImageApiImage, scanImageApiArtUrls } from './imageApiCdn.ts';
import { collectStoreMedia, storeMediaToImages } from './storeMedia.ts';

/** Store pages that describe a game: `/{locale}/concept/{id}` and `/{locale}/product/{id}`. */
const GAME_PAGE_PATH = /^\/(?:[a-z]{2}-[a-z]{2}\/)?(?:concept|product)\/[^/]+/i;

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
    const images = new ImageCollection();
    images.addAll(storeMediaToImages(collectStoreMedia(parseJsonScripts(scripts.filter(isJsonDataScript)))));

    if (images.size === 0) {
      // Fallback for pages without structured media: keep every art URL, uncategorised.
      images.addAll(scanImageApiArtUrls(html).map((url) => createImageApiImage(url, { category: 'other' })));
    }

    const title = findJsonLdName(parseJsonScripts(scripts.filter(isJsonLdScript))) ?? stripTitleSuffix(findDocumentTitle(html));
    return { title, images: images.toArray() };
  }

  /** Images of the add-ons (DLC) of the game, read from their own Store pages. */
  protected override extractRelated(html: string, url: URL, context: ExtractionContext): Promise<DiscoveredImage[]> {
    return collectAddOnImages(parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript)), url, context);
  }
}
