import type { ImageAsset } from '../domain/ImageAsset.ts';
import type { FileNamingStrategy } from '../ports/FileNamingStrategy.ts';
import type { FileSaver } from '../ports/FileSaver.ts';
import type { AssetDownloader } from './AssetDownloader.ts';

/** Collaborators of {@link SingleImageDownloadService}. */
export interface SingleImageDownloadDependencies {
  readonly downloader: AssetDownloader;
  readonly naming: FileNamingStrategy;
  readonly saver: FileSaver;
}

/** Use case: "download this one image", without creating a ZIP file. */
export class SingleImageDownloadService {
  readonly #downloader: AssetDownloader;
  readonly #naming: FileNamingStrategy;
  readonly #saver: FileSaver;

  constructor({ downloader, naming, saver }: SingleImageDownloadDependencies) {
    this.#downloader = downloader;
    this.#naming = naming;
    this.#saver = saver;
  }

  /**
   * @param asset - Image to download.
   * @param title - Game title, used to name the file.
   * @param signal - Cancels the download when aborted.
   * @returns The name of the saved file.
   * @throws {AppError} When the image cannot be downloaded.
   */
  async download(asset: ImageAsset, title: string | null, signal?: AbortSignal): Promise<string> {
    const image = await this.#downloader.download(asset, signal);
    const fileName = this.#naming.standaloneFileName(asset, image.extension, title);
    this.#saver.save(image.blob, fileName);
    return fileName;
  }
}
