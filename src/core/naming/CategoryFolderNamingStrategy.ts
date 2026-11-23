import {
	type AddOnReference,
	type DiscoveredImage,
	type ImageAsset,
	type ImageCategory,
	imageGroupOf,
	type ImageVariant
} from '../domain/ImageAsset.ts';
import type {FileNamingStrategy} from '../ports/FileNamingStrategy.ts';
import {sanitizeFileName} from '../utils/fileNames.ts';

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

/** Folder of the add-ons inside the ZIP archive; each add-on gets a sub-folder named after it. */
const ADD_ON_FOLDER = 'dlc';

/**
 * Default naming strategy: one folder per category and a numbered stem per
 * category/variant pair, e.g. `covers/cover-portrait-01.jpg`.
 *
 * Numbers are assigned over the whole extraction, so an image keeps the same name
 * whichever subset of images is downloaded.
 *
 * Images of an add-on (DLC) go to `dlc/<add-on name>/`, numbered from 01 inside that folder.
 */
export class CategoryFolderNamingStrategy implements FileNamingStrategy {
	assignStems(images: readonly DiscoveredImage[]): ImageAsset[] {
		const counters = new Map<string, number>();
		return images.map((image) => {
			const kind = image.variant ? `${image.category}-${VARIANT_SLUGS[image.variant]}` : image.category;
			// Art of another language says which one, e.g. `cover-square-ja-jp-01`.
			const base = image.locales?.[0] ? `${kind}-${image.locales[0]}` : kind;
			// Each add-on has its own folder, so its numbers start again at 01.
			const counter = `${imageGroupOf(image)}|${base}`;
			const number = (counters.get(counter) ?? 0) + 1;
			counters.set(counter, number);
			return {...image, fileStem: `${base}-${String(number).padStart(2, '0')}`};
		});
	}

	archivePath(asset: ImageAsset, extension: string): string {
		if (asset.addOn) return `${ADD_ON_FOLDER}/${addOnFolderName(asset.addOn)}/${asset.fileStem}.${extension}`;
		return `${CATEGORY_FOLDERS[asset.category]}/${asset.fileStem}.${extension}`;
	}

	standaloneFileName(asset: ImageAsset, extension: string, title: string | null): string {
		// The name of an add-on usually contains the name of the game.
		const name = asset.addOn?.name ?? title;
		const prefix = name ? sanitizeFileName(name, 80) : '';
		return prefix ? `${prefix} - ${asset.fileStem}.${extension}` : `${asset.fileStem}.${extension}`;
	}

	archiveFileName(title: string | null): string {
		const name = title ? sanitizeFileName(title, 100) : '';
		return `${name || FALLBACK_ARCHIVE_NAME}.zip`;
	}
}

/** Sub-folder of an add-on: its name, or its id when the name has no usable characters. */
function addOnFolderName(addOn: AddOnReference): string {
	return sanitizeFileName(addOn.name, 80) || sanitizeFileName(addOn.id, 80) || 'add-on';
}
