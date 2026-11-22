import type { DiscoveredImage, ImageClassification } from '../../core/domain/ImageAsset.ts';
import { fileNameWithoutExtension, stripQueryAndHash } from '../../core/utils/url.ts';
import { unescapeEmbeddedUrls } from '../shared/html.ts';
import { PLAYSTATION_HOSTS } from './hosts.ts';

/**
 * Helpers for `image.api.playstation.com`, the CDN of the PlayStation Store artwork.
 *
 * The bare URL (no query string) serves the original file, e.g. a 3840×2160 screenshot.
 * The `w` parameter returns a resized copy that keeps the aspect ratio.
 */

/** Paths holding age-rating badges and content descriptors, which are not game art. */
const NON_ART_PATH_PREFIXES: readonly string[] = ['/grc/'];

const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp|gif|avif)$/i;
const IMAGE_API_URL_PATTERN = /https:\/\/image\.api\.playstation\.com\/[^\s"'<>\\)]+/gi;

/** Width of the grid thumbnails (the CDN rounds it to its own steps). */
const PREVIEW_WIDTH = 440;
/** Width used by the preview dialog. */
const LARGE_PREVIEW_WIDTH = 1920;

/**
 * Tells whether a URL points to game art on the Store CDN.
 * @param url - Absolute URL, with or without query string.
 */
export function isImageApiArtUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.hostname === PLAYSTATION_HOSTS.imageApi &&
    IMAGE_EXTENSION.test(parsed.pathname) &&
    !NON_ART_PATH_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))
  );
}

/**
 * URL of a resized copy of an image.
 * @param canonicalUrl - Image URL without query string.
 * @param width - Requested width in pixels.
 */
export function imageApiRendition(canonicalUrl: string, width: number): string {
  return `${canonicalUrl}?w=${width}&thumb=false`;
}

/**
 * Builds a {@link DiscoveredImage} for an image hosted on the Store CDN.
 * @param url - Image URL; any query string is discarded to reach the original file.
 * @param classification - Category and variant of the image.
 * @param altText - Alternative text published by the Store, if any.
 */
export function createImageApiImage(url: string, classification: ImageClassification, altText?: string): DiscoveredImage {
  const canonical = stripQueryAndHash(url);
  const preview = imageApiRendition(canonical, PREVIEW_WIDTH);
  return {
    id: canonical,
    category: classification.category,
    ...(classification.variant ? { variant: classification.variant } : {}),
    previewUrl: preview,
    previewSrcSet: `${preview} ${PREVIEW_WIDTH}w, ${imageApiRendition(canonical, PREVIEW_WIDTH * 2)} ${PREVIEW_WIDTH * 2}w`,
    largePreviewUrl: imageApiRendition(canonical, LARGE_PREVIEW_WIDTH),
    downloadUrl: canonical,
    sourceName: fileNameWithoutExtension(canonical),
    ...(altText ? { altText } : {}),
  };
}

/**
 * Finds every Store CDN art URL mentioned anywhere in a page.
 * Used as a fallback when the page has no structured media data.
 * @returns Canonical URLs (without query string), without duplicates, in document order.
 */
export function scanImageApiArtUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const [match] of unescapeEmbeddedUrls(html).matchAll(IMAGE_API_URL_PATTERN)) {
    const canonical = stripQueryAndHash(match);
    if (isImageApiArtUrl(canonical)) urls.add(canonical);
  }
  return [...urls];
}
