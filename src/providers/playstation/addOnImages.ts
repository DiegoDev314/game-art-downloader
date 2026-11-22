import { isAbortError } from '../../core/domain/AppError.ts';
import type { AddOnReference, DiscoveredImage } from '../../core/domain/ImageAsset.ts';
import type { ExtractionContext } from '../../core/ports/ImageProvider.ts';
import { mapSettledWithConcurrency } from '../../core/utils/concurrency.ts';
import { extractScriptElements, isJsonDataScript, parseJsonScripts } from '../shared/html.ts';
import { PLAYSTATION_HOSTS } from './hosts.ts';
import { createImageApiImage, isImageApiArtUrl } from './imageApiCdn.ts';
import { findAddOnProducts, findDefaultProductId, findProductMedia, hasAddOnList, type StoreAddOn } from './storeAddOns.ts';
import { storeMediaToImages } from './storeMedia.ts';

/** Add-on pages read at the same time: enough to be quick, few enough to be polite with the Store. */
const ADD_ON_CONCURRENCY = 6;

/** Locale used for Store URLs when the page URL does not contain one. */
const FALLBACK_LOCALE = 'en-us';

/**
 * Finds the images of the add-ons (DLC) of the game shown by a PlayStation page.
 *
 * 1. The add-ons come from the list embedded in the page. A concept page has no list, so the
 *    page of its main product is read to get it.
 * 2. The page of every add-on is read to get its own art (square and wide covers and, for the
 *    larger add-ons, backgrounds or screenshots). Only the media of the add-on product are kept:
 *    those pages also embed the art of the game.
 * 3. When an add-on page cannot be read, its square cover from the list is used instead.
 *
 * A failure never stops the extraction of the game: without add-ons, the result is simply
 * smaller. Only a cancellation is passed on.
 * @param documents - Parsed JSON scripts of the page the user asked for.
 * @param pageUrl - URL of that page; its locale (`/ja-jp/…`) is reused for the Store pages.
 * @param context - HTTP client, cancellation signal and progress callback.
 */
export async function collectAddOnImages(
  documents: readonly unknown[],
  pageUrl: URL,
  { http, signal, onRelatedProgress }: ExtractionContext,
): Promise<AddOnSearch> {
  const locale = localeOf(pageUrl);
  let isListed = hasAddOnList(documents);
  let addOns = findAddOnProducts(documents);

  if (!isListed) {
    const productId = findDefaultProductId(documents);
    // A product page without a list has nothing more to offer: its own page is this one.
    if (!productId || decodeURIComponent(pageUrl.pathname).includes(productId)) return { images: [], isListed };
    const productDocuments = await readStorePage(storeProductUrl(locale, productId), { http, signal });
    if (!productDocuments) return { images: [], isListed };
    isListed = hasAddOnList(productDocuments);
    addOns = findAddOnProducts(productDocuments);
  }

  let done = 0;
  if (addOns.length > 0) onRelatedProgress?.({ done, total: addOns.length });
  const results = await mapSettledWithConcurrency(
    addOns,
    ADD_ON_CONCURRENCY,
    async (addOn) => {
      try {
        const reference = toReference(addOn, storeProductUrl(locale, addOn.productId));
        const addOnDocuments = await readStorePage(storeProductUrl(locale, addOn.productId), { http, signal });
        const images = addOnDocuments ? storeMediaToImages(findProductMedia(addOnDocuments, addOn.productId)) : [];
        const fallback =
          images.length === 0 && addOn.boxArtUrl && isImageApiArtUrl(addOn.boxArtUrl)
            ? [createImageApiImage(addOn.boxArtUrl, { category: 'cover', variant: 'square' })]
            : [];
        return [...images, ...fallback].map((image) => ({ ...image, addOn: reference }));
      } finally {
        done += 1;
        if (!signal?.aborted) onRelatedProgress?.({ done, total: addOns.length });
      }
    },
    signal,
  );
  signal?.throwIfAborted();
  return { images: results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])), isListed };
}

/** Outcome of {@link collectAddOnImages}. */
export interface AddOnSearch {
  /** Images of the add-ons, each one tagged with its add-on. */
  readonly images: DiscoveredImage[];
  /**
   * `true` when a list of add-ons was found (even an empty one). `false` means that the Store
   * did not say whether the game has add-ons: they may be attached to another product.
   */
  readonly isListed: boolean;
}

/**
 * Downloads and parses a Store page.
 * @returns Its JSON scripts, or `null` when it cannot be read.
 * @throws When the signal is aborted.
 */
async function readStorePage(url: string, { http, signal }: ExtractionContext): Promise<unknown[] | null> {
  try {
    const html = await http.getText(url, { signal });
    return parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript));
  } catch (error) {
    if (isAbortError(error) || signal?.aborted) throw error;
    return null;
  }
}

/** Store page of a product, in the given locale. */
export function storeProductUrl(locale: string, productId: string): string {
  return `https://${PLAYSTATION_HOSTS.store}/${locale}/product/${encodeURIComponent(productId)}`;
}

/** Locale segment of a PlayStation URL (`/ja-jp/…`), lower case. */
function localeOf(url: URL): string {
  return /^\/([a-z]{2}-[a-z]{2})(?:\/|$)/i.exec(url.pathname)?.[1]?.toLowerCase() ?? FALLBACK_LOCALE;
}

function toReference(addOn: StoreAddOn, pageUrl: string): AddOnReference {
  return { id: addOn.productId, name: addOn.name, pageUrl, ...(addOn.kind ? { kind: addOn.kind } : {}) };
}
