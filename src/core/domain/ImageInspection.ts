/** Size of an image in pixels. */
export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

/**
 * What the app learns about an image after it has been found: facts that the page does not
 * publish and that need a look at the image itself. Every field is optional, because each
 * check can fail on its own (a slow CDN, an unknown format…).
 */
export interface ImageInspection {
  /** Real size of the downloadable file (`downloadUrl`), not of its preview. */
  readonly dimensions?: ImageDimensions;
  /**
   * Perceptual fingerprint of the picture, as a hexadecimal string. Two images with close
   * fingerprints look the same, even at different resolutions or in different formats.
   */
  readonly fingerprint?: string;
}
