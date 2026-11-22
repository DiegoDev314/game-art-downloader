/**
 * Site-agnostic groups used to organise images in the gallery and in the ZIP archive.
 * The order of this list is the order in which categories are displayed.
 */
export const IMAGE_CATEGORIES = ['cover', 'screenshot', 'artwork', 'logo', 'other'] as const;

/** One of {@link IMAGE_CATEGORIES}. */
export type ImageCategory = (typeof IMAGE_CATEGORIES)[number];

/**
 * Optional refinement of a category, such as the shape of a cover.
 * Keep this vocabulary small and generic so that every provider can reuse it;
 * each value needs a translation (`variant.<value>`) and a file-name slug.
 */
export const IMAGE_VARIANTS = [
  'square',
  'portrait',
  'wide',
  'fourByThree',
  'edition',
  'background',
  'backgroundLayer',
  'character',
  'mobile',
] as const;

/** One of {@link IMAGE_VARIANTS}. */
export type ImageVariant = (typeof IMAGE_VARIANTS)[number];

/** Where an image belongs: its category and, optionally, a more specific variant. */
export interface ImageClassification {
  readonly category: ImageCategory;
  readonly variant?: ImageVariant;
}

/** An image found by a provider on a web page, before it is given a file name. */
export interface DiscoveredImage extends ImageClassification {
  /** Stable identifier, unique within an extraction (usually the canonical CDN URL). */
  readonly id: string;
  /** Small rendition used by the gallery grid. */
  readonly previewUrl: string;
  /** Optional responsive candidates for the grid, in `srcset` syntax. */
  readonly previewSrcSet?: string;
  /** Larger rendition used by the preview dialog. */
  readonly largePreviewUrl: string;
  /** Best rendition available: this is the file that gets downloaded. */
  readonly downloadUrl: string;
  /** Name of the asset on its CDN, kept for provenance. */
  readonly sourceName: string;
  /** Alternative text published by the source site, if any. */
  readonly altText?: string;
}

/** A discovered image with a stable, human-friendly file name. */
export interface ImageAsset extends DiscoveredImage {
  /** File name without extension, unique within an extraction, e.g. `cover-portrait-01`. */
  readonly fileStem: string;
}
