import {
	type AddOnReference,
	IMAGE_CATEGORIES,
	type ImageAsset,
	type ImageCategory
} from '../../core/domain/ImageAsset.ts';
import type {DuplicateInfo} from '../../core/services/ImageAnalysisService.ts';

/** A block of the gallery: one category of the game, or one add-on (DLC). */
export interface GallerySection {
	/** Stable key: the category, or `addOn:<id>`. */
	readonly key: string;
	/** Set for the sections of the game. */
	readonly category?: ImageCategory;
	/** Set for the sections of an add-on. */
	readonly addOn?: AddOnReference;
	/** Visible images of the section, in display order. */
	readonly assets: readonly ImageAsset[];
	/** Copies of other images that belong to the section, visible or not. */
	readonly copies: readonly ImageAsset[];
}

/** Section an image is shown in: its category for the game, its add-on otherwise. */
export function sectionKeyOf(asset: Pick<ImageAsset, 'category' | 'addOn'>): string {
	return asset.addOn ? `addOn:${asset.addOn.id}` : asset.category;
}

/**
 * Splits the images into sections: the categories of the game in {@link IMAGE_CATEGORIES} order,
 * then one section per add-on in the order the add-ons were found. Empty sections are left out.
 * A section that only has hidden copies stays (so its copies can still be shown), unless all
 * those copies come from the stores of other languages: a regional add-on whose art is the same
 * as the one already shown is noise (the copies can still be shown with the heading toggle).
 * @param allAssets - Every image of the result, copies included.
 * @param visible - The images to show, in display order.
 * @param duplicates - Copies found by the analysis.
 */
export function buildSections(
	allAssets: readonly ImageAsset[],
	visible: readonly ImageAsset[],
	duplicates: ReadonlyMap<string, DuplicateInfo>,
): GallerySection[] {
	const addOns = new Map<string, AddOnReference>();
	for (const asset of allAssets) if (asset.addOn && !addOns.has(asset.addOn.id)) addOns.set(asset.addOn.id, asset.addOn);

	const sections: GallerySection[] = [
		...IMAGE_CATEGORIES.map((category) => ({key: category, category})),
		...[...addOns.values()].map((addOn) => ({key: sectionKeyOf({category: 'other', addOn}), addOn})),
	].map((section) => ({
		...section,
		assets: visible.filter((asset) => sectionKeyOf(asset) === section.key),
		copies: allAssets.filter((asset) => sectionKeyOf(asset) === section.key && duplicates.has(asset.id)),
	}));
	return sections.filter(
		(section) => section.assets.length > 0 || (section.copies.length > 0 && !section.copies.every((copy) => copy.locales?.length)),
	);
}

/** `id` of the element of a section, used by the index to jump to it. */
export function sectionDomId(sectionKey: string): string {
	return `section-${sectionKey.replace(/[^\w-]/g, '_')}`;
}
