import type { DiscoveredImage, ImageClassification } from '../../core/domain/ImageAsset.ts';
import { createImageApiImage, isImageApiArtUrl } from './imageApiCdn.ts';

/**
 * A media entry as embedded by PlayStation Store pages in their JSON data, e.g.
 * `{ "__typename": "Media", "role": "SCREENSHOT", "type": "IMAGE", "url": "https://image.api…" }`.
 */
export interface StoreMedia {
  /** What the media is used for: `MASTER`, `SCREENSHOT`, `LOGO`… */
  readonly role: string;
  /** `IMAGE` or `VIDEO`. */
  readonly type: string;
  readonly url: string;
  readonly altText?: string;
}

/**
 * How each Store media role maps onto the app's categories.
 * Unknown roles are kept under `other`, so new roles never get lost.
 */
const ROLE_CLASSIFICATION: Readonly<Partial<Record<string, ImageClassification>>> = {
  MASTER: { category: 'cover', variant: 'square' },
  PORTRAIT_BANNER: { category: 'cover', variant: 'portrait' },
  GAMEHUB_COVER_ART: { category: 'cover', variant: 'wide' },
  SIXTEEN_BY_NINE_BANNER: { category: 'cover', variant: 'wide' },
  FOUR_BY_THREE_BANNER: { category: 'cover', variant: 'fourByThree' },
  EDITION_KEY_ART: { category: 'cover', variant: 'edition' },
  SCREENSHOT: { category: 'screenshot' },
  BACKGROUND: { category: 'artwork', variant: 'background' },
  BACKGROUND_LAYER_ART: { category: 'artwork', variant: 'backgroundLayer' },
  HERO_CHARACTER: { category: 'artwork', variant: 'character' },
  LOGO: { category: 'logo' },
};

/**
 * Collects every media entry found anywhere inside the given JSON documents, in document order.
 *
 * The walk does not depend on where media live (concept, product, editions…): the Store
 * reorganises its JSON often, but media objects keep the same `{ role, type, url }` shape.
 * @param documents - Parsed JSON scripts of a Store (or PlayStation.com) page.
 */
export function collectStoreMedia(documents: readonly unknown[]): StoreMedia[] {
  const media: StoreMedia[] = [];
  const stack: unknown[] = documents.toReversed();
  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node !== 'object' || node === null) continue;
    if (!Array.isArray(node) && isStoreMedia(node)) {
      media.push(toStoreMedia(node));
      continue;
    }
    // Push children in reverse so that they are visited in document order.
    const children: unknown[] = Array.isArray(node) ? node : Object.values(node);
    for (let index = children.length - 1; index >= 0; index -= 1) stack.push(children[index]);
  }
  return media;
}

/**
 * Category and variant of a Store media role.
 * @param role - Role such as `PORTRAIT_BANNER`.
 */
export function classifyStoreRole(role: string): ImageClassification {
  return ROLE_CLASSIFICATION[role] ?? { category: 'other' };
}

/**
 * Converts Store media into discovered images, keeping game-art images only (no videos,
 * no rating badges).
 */
export function storeMediaToImages(media: readonly StoreMedia[]): DiscoveredImage[] {
  return media
    .filter(({ type, url }) => type === 'IMAGE' && isImageApiArtUrl(url))
    .map(({ role, url, altText }) => createImageApiImage(url, classifyStoreRole(role), altText));
}

/** Tells whether a JSON object has the shape of a Store media entry. */
function isStoreMedia(node: object): node is { role: string; type: string; url: string; altText?: unknown } {
  const candidate = node as Record<string, unknown>;
  return typeof candidate.role === 'string' && typeof candidate.type === 'string' && typeof candidate.url === 'string';
}

/** Copies the relevant fields of a media entry, dropping empty alternative texts. */
function toStoreMedia(node: { role: string; type: string; url: string; altText?: unknown }): StoreMedia {
  const altText = typeof node.altText === 'string' ? node.altText.trim() : '';
  return { role: node.role, type: node.type, url: node.url, ...(altText ? { altText } : {}) };
}
