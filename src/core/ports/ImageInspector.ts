import type { ImageAsset } from '../domain/ImageAsset.ts';
import type { ImageInspection } from '../domain/ImageInspection.ts';

/**
 * Looks at an image to learn its real resolution and a perceptual fingerprint.
 *
 * Implementations should read as little data as possible: the first bytes of the original
 * file are enough for its size, and a small preview is enough for its fingerprint.
 */
export interface ImageInspector {
  /**
   * @param asset - Image to inspect.
   * @param signal - Cancels the inspection when aborted.
   * @returns What could be learnt; a check that fails leaves its field out.
   * @throws {AppError} `aborted` when the signal is aborted.
   */
  inspect(asset: ImageAsset, signal?: AbortSignal): Promise<ImageInspection>;
}
