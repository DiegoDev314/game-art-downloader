import { AppError } from '../domain/AppError.ts';
import type { ImageAsset } from '../domain/ImageAsset.ts';
import type { HttpClient } from '../ports/HttpClient.ts';
import { extensionFromMimeType, extensionFromUrl } from '../utils/fileNames.ts';

/** An image downloaded in memory, together with the extension of its real format. */
export interface DownloadedImage {
  readonly asset: ImageAsset;
  readonly blob: Blob;
  /** Extension without the dot, derived from the response type (e.g. `png`). */
  readonly extension: string;
}

const DEFAULT_EXTENSION = 'jpg';

/**
 * Downloads images and works out their real file type.
 * Shared by every download use case (Single Responsibility, no duplication).
 */
export class AssetDownloader {
  readonly #http: HttpClient;

  constructor({ http }: { readonly http: HttpClient }) {
    this.#http = http;
  }

  /**
   * @param asset - Image to download (its `downloadUrl` is used).
   * @param signal - Cancels the download when aborted.
   * @throws {AppError} `invalidContent` when the server does not answer with an image,
   *   or any error raised by the {@link HttpClient}.
   */
  async download(asset: ImageAsset, signal?: AbortSignal): Promise<DownloadedImage> {
    const blob = await this.#http.getBlob(asset.downloadUrl, { signal });
    if (blob.type !== '' && !blob.type.startsWith('image/')) {
      throw new AppError('invalidContent', `Expected an image but received ${blob.type}`);
    }
    const extension = extensionFromMimeType(blob.type) ?? extensionFromUrl(asset.downloadUrl) ?? DEFAULT_EXTENSION;
    return { asset, blob, extension };
  }
}
