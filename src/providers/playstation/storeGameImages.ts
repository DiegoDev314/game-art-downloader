import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import {extractScriptElements, isJsonDataScript, parseJsonScripts} from '../shared/html.ts';
import {ImageCollection} from '../shared/ImageCollection.ts';
import {createImageApiImage, scanImageApiArtUrls} from './imageApiCdn.ts';
import {collectStoreMedia, storeMediaToImages} from './storeMedia.ts';

/**
 * Art of the game shown by a Store page (concept or product), without duplicates.
 *
 * The Store embeds its media as JSON (`{ role, type, url }`), which gives precise categories.
 * Pages without structured media fall back to every art URL found in the HTML, uncategorised.
 * @param html - HTML of a Store page.
 */
export function findStoreGameImages(html: string): DiscoveredImage[] {
	const images = new ImageCollection();
	images.addAll(storeMediaToImages(collectStoreMedia(parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript)))));
	if (images.size === 0) {
		images.addAll(scanImageApiArtUrls(html).map((url) => createImageApiImage(url, {category: 'other'})));
	}
	return images.toArray();
}
