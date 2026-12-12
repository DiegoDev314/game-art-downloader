import type {DiscoveredImage, ImageAsset} from '../domain/ImageAsset.ts';

/**
 * Path of an image inside a ZIP archive.
 * @param asset - Image to place in the archive.
 * @param extension - File extension without the dot.
 */
export type ArchiveLayout = (asset: ImageAsset, extension: string) => string;

/** Decides how downloaded files are named (Strategy pattern). */
export interface FileNamingStrategy {
	/**
	 * Gives every image a unique, stable file stem, preserving the order of the list.
	 * @param images - Images in display order.
	 */
	assignStems(images: readonly DiscoveredImage[]): ImageAsset[];

	/**
	 * Places the images of one ZIP archive: every path it gives is unique in that archive.
	 * @param assets - Every image that the archive may hold, in display order.
	 * @returns The path of an image inside the archive, e.g. `screenshots/screenshot-03.jpg`.
	 */
	archiveLayout(assets: readonly ImageAsset[]): ArchiveLayout;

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
