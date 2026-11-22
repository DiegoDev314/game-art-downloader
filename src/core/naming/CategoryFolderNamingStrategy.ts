import type { DiscoveredImage, ImageAsset, ImageCategory, ImageVariant } from '../domain/ImageAsset.ts';
import type { FileNamingStrategy } from '../ports/FileNamingStrategy.ts';
import { sanitizeFileName } from '../utils/fileNames.ts';

/** Folder used for each category inside the ZIP archive. */
const CATEGORY_FOLDERS: Readonly<Record<ImageCategory, string>> = {
  cover: 'covers',
  screenshot: 'screenshots',
  artwork: 'artwork',
  logo: 'logos',
  other: 'other',
};

/** Slug used for each variant in file names. */
const VARIANT_SLUGS: Readonly<Record<ImageVariant, string>> = {
  square: 'square',
  portrait: 'portrait',
  wide: 'wide',
  fourByThree: '4x3',
  edition: 'edition',
  background: 'background',
  backgroundLayer: 'background-layer',
  character: 'character',
  mobile: 'mobile',
};

const FALLBACK_ARCHIVE_NAME = 'game-images';

/**
 * Default naming strategy: one folder per category and a numbered stem per
 * category/variant pair, e.g. `covers/cover-portrait-01.jpg`.
 *
 * Numbers are assigned over the whole extraction, so an image keeps the same name
 * whichever subset of images is downloaded.
 */
export class CategoryFolderNamingStrategy implements FileNamingStrategy {
  assignStems(images: readonly DiscoveredImage[]): ImageAsset[] {
    const counters = new Map<string, number>();
    return images.map((image) => {
      const base = image.variant ? `${image.category}-${VARIANT_SLUGS[image.variant]}` : image.category;
      const number = (counters.get(base) ?? 0) + 1;
      counters.set(base, number);
      return { ...image, fileStem: `${base}-${String(number).padStart(2, '0')}` };
    });
  }

  archivePath(asset: ImageAsset, extension: string): string {
    return `${CATEGORY_FOLDERS[asset.category]}/${asset.fileStem}.${extension}`;
  }

  standaloneFileName(asset: ImageAsset, extension: string, title: string | null): string {
    const prefix = title ? sanitizeFileName(title, 80) : '';
    return prefix ? `${prefix} - ${asset.fileStem}.${extension}` : `${asset.fileStem}.${extension}`;
  }

  archiveFileName(title: string | null): string {
    const name = title ? sanitizeFileName(title, 100) : '';
    return `${name || FALLBACK_ARCHIVE_NAME}.zip`;
  }
}
