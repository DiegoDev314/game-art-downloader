import type { ImageAsset, ImageCategory, ImageVariant } from '../../core/domain/ImageAsset.ts';

/** Typical aspect ratio (width / height) of each variant, used before the image has loaded. */
const VARIANT_RATIOS: Readonly<Partial<Record<ImageVariant, number>>> = {
  square: 1,
  portrait: 2 / 3,
  wide: 16 / 9,
  fourByThree: 4 / 3,
  edition: 16 / 9,
  background: 16 / 9,
  backgroundLayer: 16 / 9,
  character: 1,
  mobile: 3 / 4,
};

/** Fallback ratio of each category. */
const CATEGORY_RATIOS: Readonly<Record<ImageCategory, number>> = {
  cover: 1,
  screenshot: 16 / 9,
  artwork: 16 / 9,
  logo: 3,
  other: 16 / 9,
};

/** Ratios are clamped so that extreme images still produce usable tiles. */
const MIN_RATIO = 0.5;
const MAX_RATIO = 4;

/**
 * Aspect ratio to lay out a tile before its thumbnail has loaded, so the grid barely moves
 * once the real size is known.
 */
export function estimateAspectRatio(asset: Pick<ImageAsset, 'category' | 'variant'>): number {
  return (asset.variant && VARIANT_RATIOS[asset.variant]) || CATEGORY_RATIOS[asset.category];
}

/**
 * Keeps a measured ratio within the range the grid can display nicely.
 * @param width - Natural width of the image.
 * @param height - Natural height of the image.
 * @returns The clamped ratio, or `null` when the size is unknown.
 */
export function clampAspectRatio(width: number, height: number): number | null {
  if (width <= 0 || height <= 0) return null;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, width / height));
}
