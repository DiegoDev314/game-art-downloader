import {
	type AddOnReference,
	type ArtVersion,
	type DiscoveredImage,
	type ImageAsset,
	type ImageCategory,
	imageGroupOf,
	type ImageVariant
} from '../domain/ImageAsset.ts';
import type {ArchiveLayout, FileNamingStrategy} from '../ports/FileNamingStrategy.ts';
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
 * Images of an add-on (DLC) go to `dlc/<add-on name>/`, numbered from 01 inside that folder. Two
 * add-ons whose names give the same folder (the same name, or names that differ only in case or in
 * characters that file names cannot hold) get `<add-on name> (2)`, `(3)`… in display order.
 */
export class CategoryFolderNamingStrategy implements FileNamingStrategy {
	assignStems(images: readonly DiscoveredImage[]): ImageAsset[] {
		const counters = new Map<string, number>();
		return images.map((image) => {
			const kind = image.variant ? `${image.category}-${VARIANT_SLUGS[image.variant]}` : image.category;
			// Art of another language says which one, e.g. `cover-square-ja-jp-01`.
			const localised = image.locales?.[0] ? `${kind}-${image.locales[0]}` : kind;
			// Art that is not the current art says so, e.g. `cover-wide-seasonal-01` or `logo-archived-2021-01`.
			const base = image.version ? `${localised}-${versionSlug(image.version)}` : localised;
			// Each add-on has its own folder, so its numbers start again at 01.
			const counter = `${imageGroupOf(image)}|${base}`;
			const number = (counters.get(counter) ?? 0) + 1;
			counters.set(counter, number);
			return {...image, fileStem: `${base}-${String(number).padStart(2, '0')}`};
		});
	}

	archiveLayout(assets: readonly ImageAsset[]): ArchiveLayout {
		const folders = addOnFolders(assets);
		return (asset, extension) => {
			if (!asset.addOn) return `${CATEGORY_FOLDERS[asset.category]}/${asset.fileStem}.${extension}`;
			const folder = folders.get(asset.addOn.id) ?? addOnFolderName(asset.addOn);
			return `${ADD_ON_FOLDER}/${folder}/${asset.fileStem}.${extension}`;
		};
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

/** Part of a file name that tells an older or seasonal version: `seasonal`, `seasonal-past`, `archived-2021`. */
function versionSlug({kind, date}: ArtVersion): string {
	if (kind === 'seasonal') return 'seasonal';
	if (kind === 'pastSeasonal') return 'seasonal-past';
	const year = date?.slice(0, 4);
	return year && /^\d{4}$/.test(year) ? `archived-${year}` : 'archived';
}

/**
 * Sub-folder of each add-on of a list, by add-on id. A folder already taken, compared without case
 * (Windows and macOS do not tell `Pack` from `PACK`), gets the next free number.
 */
function addOnFolders(assets: readonly ImageAsset[]): Map<string, string> {
	const folders = new Map<string, string>();
	const taken = new Set<string>();
	for (const {addOn} of assets) {
		if (!addOn || folders.has(addOn.id)) continue;
		const name = addOnFolderName(addOn);
		let folder = name;
		for (let number = 2; taken.has(folder.toLowerCase()); number += 1) folder = `${name} (${number})`;
		taken.add(folder.toLowerCase());
		folders.set(addOn.id, folder);
	}
	return folders;
}

/** Sub-folder of an add-on: its name, or its id when the name has no usable characters. */
function addOnFolderName(addOn: AddOnReference): string {
	return sanitizeFileName(addOn.name, 80) || sanitizeFileName(addOn.id, 80) || 'add-on';
}
