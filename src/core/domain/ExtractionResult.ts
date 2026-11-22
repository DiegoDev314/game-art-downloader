import type { DiscoveredImage, ImageAsset } from './ImageAsset.ts';

/** What a provider returns after reading a page. */
export interface ProviderResult {
  /** Game title published by the page, or `null` when it cannot be found. */
  readonly title: string | null;
  /** Images referenced by the page, without duplicates. */
  readonly images: readonly DiscoveredImage[];
}

/** Final, UI-ready outcome of an extraction. */
export interface ExtractionResult {
  /** Identifier of the provider that read the page. */
  readonly providerId: string;
  /** Display name of that provider, e.g. "PlayStation Store". */
  readonly providerName: string;
  /** Normalised URL of the page that was read. */
  readonly sourceUrl: string;
  /** Game title, or `null` when the page does not expose one. */
  readonly title: string | null;
  /** Images sorted by category, each one with a unique file stem. */
  readonly assets: readonly ImageAsset[];
}
