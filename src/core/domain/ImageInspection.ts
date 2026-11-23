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
	/**
	 * Grey-scale thumbnail of the picture (base64, see `encodeDetail`). It confirms that two images
	 * with close fingerprints are copies: a translated logo or subtitle changes the details only.
	 */
	readonly detail?: string;
	/**
	 * Identity of the original file: its size in bytes and a hash of its first bytes. Two images
	 * with the same value are the same file published under two URLs, whatever their previews
	 * look like (the CDN does not always scale a preview the same way).
	 */
	readonly contentHash?: string;
}
