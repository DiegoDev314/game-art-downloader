import type { ProviderResult } from '../../core/domain/ExtractionResult.ts';
import {
  extractScriptElements,
  findDocumentTitle,
  findMetaContent,
  isJsonDataScript,
  isJsonLdScript,
  parseJsonScripts,
} from '../shared/html.ts';
import { HtmlPageProvider } from '../shared/HtmlPageProvider.ts';
import type { DiscoveredImage } from '../../core/domain/ImageAsset.ts';
import type { ExtractionContext } from '../../core/ports/ImageProvider.ts';
import { ImageCollection } from '../shared/ImageCollection.ts';
import { findJsonLdName } from '../shared/jsonLd.ts';
import { stripTitleSuffix } from '../shared/titles.ts';
import { createGmediaImage, scanGmediaAssets } from './gmediaCdn.ts';
import { collectAddOnImages } from './addOnImages.ts';
import { PLAYSTATION_HOSTS, toPlayStationLocale } from './hosts.ts';
import { createImageApiImage, isImageApiArtUrl } from './imageApiCdn.ts';
import { collectStoreMedia, storeMediaToImages } from './storeMedia.ts';

/** Slug of God of War Ragnarök, used by the "Try an example" action. */
const EXAMPLE_GAME_SLUG = 'god-of-war-ragnarok';

/**
 * Reads pages of PlayStation.com, typically game pages (`www.playstation.com/…/games/…`).
 *
 * The site's own artwork lives on Adobe Scene7 (gmedia) and is identified by name only.
 * Game pages also embed a PlayStation Store widget whose JSON adds the Store media
 * (covers, screenshots…), so both sources are combined.
 */
export class PlayStationWebsiteProvider extends HtmlPageProvider {
  override readonly id = 'playstation-website';
  override readonly displayName = 'PlayStation.com';
  override readonly pageHosts: readonly string[] = [...PLAYSTATION_HOSTS.website];
  override readonly assetHosts: readonly string[] = [PLAYSTATION_HOSTS.gmedia, PLAYSTATION_HOSTS.imageApi];

  override exampleUrl(locale: string): string {
    return `https://${PLAYSTATION_HOSTS.website[0]}/${toPlayStationLocale(locale)}/games/${EXAMPLE_GAME_SLUG}/`;
  }

  override canHandle(url: URL): boolean {
    return this.pageHosts.includes(url.hostname);
  }

  protected override parse(html: string): ProviderResult {
    const scripts = extractScriptElements(html);
    const images = new ImageCollection();
    images.addAll(storeMediaToImages(collectStoreMedia(parseJsonScripts(scripts.filter(isJsonDataScript)))));
    for (const asset of scanGmediaAssets(html)) {
      const image = createGmediaImage(asset);
      if (image) images.add(image);
    }
    // The sharing image is usually Store art that the widget data does not list.
    const shareImage = findMetaContent(html, 'og:image');
    if (shareImage && isImageApiArtUrl(shareImage)) images.add(createImageApiImage(shareImage, { category: 'other' }));

    const title =
      findJsonLdName(parseJsonScripts(scripts.filter(isJsonLdScript))) ??
      stripTitleSuffix(findMetaContent(html, 'og:title') ?? findDocumentTitle(html));
    return { title, images: images.toArray() };
  }

  /** Images of the add-ons (DLC) of the game, read from their own Store pages. */
  protected override extractRelated(html: string, url: URL, context: ExtractionContext): Promise<DiscoveredImage[]> {
    return collectAddOnImages(parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript)), url, context);
  }
}
