import type { DiscoveredImage, ImageAsset } from './ImageAsset.ts';

/**
 * Something the user should know about a result, to be translated by the interface:
 * - `addOnsNotListed`: the page does not list the add-ons (DLC) of the game, although another
 *   page of the same game may do so (`alternativeUrl`).
 */
export interface ProviderNotice {
  readonly code: 'addOnsNotListed';
  /** A page where the missing information may be, e.g. a search on the publisher's site. */
  readonly alternativeUrl?: string;
}

/** What a provider returns after reading a page. */
export interface ProviderResult {
  /** Game title published by the page, or `null` when it cannot be found. */
  readonly title: string | null;
  /** Images referenced by the page, without duplicates. */
  readonly images: readonly DiscoveredImage[];
  /** Information for the user about the result. */
  readonly notices?: readonly ProviderNotice[];
}

/** UI-ready outcome of an extraction. */
export interface ExtractionResult {
  /** Identifier of the provider that read the page. */
  readonly providerId: string;
  /** Display name of that provider, e.g. "PlayStation Store". */
  readonly providerName: string;
  /** Normalised URL of the page that was read. */
  readonly sourceUrl: string;
  /** Game title, or `null` when the page does not expose one. */
  readonly title: string | null;
  /** Images sorted by group and category, each one with a stable file stem. */
  readonly assets: readonly ImageAsset[];
  /** Information for the user about the result. */
  readonly notices: readonly ProviderNotice[];
  /** Set when the page was read from a Wayback Machine snapshot (`sourceUrl` is then the snapshot). */
  readonly snapshot?: PageSnapshot;
  /**
   * `false` for the first, partial result: the images of the game itself, shown while the
   * related images (add-ons) are still being found. `true` for the final result.
   */
  readonly isComplete: boolean;
}

/** A page read as the Internet Archive captured it. */
export interface PageSnapshot {
  /** Capture timestamp, `YYYYMMDDhhmmss` (possibly shorter). */
  readonly timestamp: string;
  /** Capture date as ISO 8601, or `null` when the timestamp is not a valid date. */
  readonly capturedAt: string | null;
  /** URL of the page on its own site. */
  readonly originalUrl: string;
}
