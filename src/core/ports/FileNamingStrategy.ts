import type { DiscoveredImage, ImageAsset } from '../domain/ImageAsset.ts';

/** Decides how downloaded files are named (Strategy pattern). */
export interface FileNamingStrategy {
  /**
   * Gives every image a unique, stable file stem, preserving the order of the list.
   * @param images - Images in display order.
   */
  assignStems(images: readonly DiscoveredImage[]): ImageAsset[];

  /**
   * Path of an image inside the ZIP archive, e.g. `screenshots/screenshot-03.jpg`.
   * @param asset - Image to place in the archive.
   * @param extension - File extension without the dot.
   */
  archivePath(asset: ImageAsset, extension: string): string;

  /**
   * Name of an image downloaded on its own.
   * @param asset - Image being downloaded.
   * @param extension - File extension without the dot.
   * @param title - Game title, if known.
   */
  standaloneFileName(asset: ImageAsset, extension: string, title: string | null): string;

  /**
   * Name of the ZIP archive.
   * @param title - Game title, if known.
   */
  archiveFileName(title: string | null): string;
}
