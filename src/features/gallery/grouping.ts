import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {ImageDimensions, ImageInspection} from '../../core/domain/ImageInspection.ts';
import type {ImageGroupKey} from '../../core/services/ImageAnalysisService.ts';
import {badgeLocalesOf} from './localeLabels.ts';

/**
 * How the images of each section can be grouped, under a heading per group:
 * - `none`: no groups;
 * - `resolution`: by size in pixels, from the largest;
 * - `aspectRatio`: by shape (16:9, 2:3…), from the widest;
 * - `date`: the current art, the seasonal art of past events, then the older art by year;
 * - `language`: by store, the store of the link first.
 */
export const IMAGE_GROUPINGS = ['none', 'resolution', 'aspectRatio', 'date', 'language'] as const;

/** One of {@link IMAGE_GROUPINGS}. */
export type ImageGrouping = (typeof IMAGE_GROUPINGS)[number];

/** What a group holds, for its heading. The interface turns it into text. */
export type ImageGroupLabel =
	| { readonly kind: 'resolution'; readonly dimensions: ImageDimensions | null }
	/** `ratio` is a name such as `16:9` or `2.14:1`; `null` for images of unknown size. */
	| { readonly kind: 'aspectRatio'; readonly ratio: string | null }
	| { readonly kind: 'date'; readonly period: 'current' | 'pastEvents' | 'unknown' | number }
	/** `locale` is `null` for the images of the page when its store is not known. */
	| { readonly kind: 'language'; readonly locale: string | null };

/** Group of an image: its key and rank (for the order) and what it holds (for its heading). */
export interface ImageGroup extends ImageGroupKey {
	readonly label: ImageGroupLabel;
}

/** A run of images of the same group, in display order. */
export interface ImageGroupRun {
	readonly key: string;
	readonly label: ImageGroupLabel;
	readonly assets: readonly ImageAsset[];
}

/** What the groups of some groupings depend on. */
export interface GroupingContext {
	/** Real sizes of the images. */
	readonly inspections: ReadonlyMap<string, ImageInspection>;
	/** Every image of the result, to rank the stores. */
	readonly assets: readonly ImageAsset[];
	/** Store of the link, which the images of the page itself belong to. */
	readonly pageLocale: string | null;
}

/**
 * Function that gives the group of each image for a grouping.
 * @returns `null` for `none`.
 */
export function createImageGrouper(grouping: ImageGrouping, context: GroupingContext): ((asset: ImageAsset) => ImageGroup) | null {
	switch (grouping) {
		case 'none':
			return null;
		case 'resolution':
			return (asset) => resolutionGroup(context.inspections.get(asset.id)?.dimensions);
		case 'aspectRatio':
			return (asset) => aspectRatioGroup(context.inspections.get(asset.id)?.dimensions);
		case 'date':
			return dateGroup;
		case 'language':
			return languageGrouper(context.assets, context.pageLocale);
	}
}

/**
 * Splits the images of a section into their groups, in the order of `ImageAnalysisService.arrange`
 * (by rank, then by key). Each group keeps the order of its images. Once the images are arranged,
 * the groups follow one another in display order; before (while the first analysis runs), the
 * images of a group are gathered all the same.
 * @param assets - Images of a section, in display order.
 * @param groupOf - Result of {@link createImageGrouper}.
 */
export function splitIntoGroups(assets: readonly ImageAsset[], groupOf: (asset: ImageAsset) => ImageGroup): ImageGroupRun[] {
	const groups = new Map<string, {key: string; rank: number; label: ImageGroupLabel; assets: ImageAsset[]}>();
	for (const asset of assets) {
		const {key, rank, label} = groupOf(asset);
		const group = groups.get(key);
		if (group) group.assets.push(asset);
		else groups.set(key, {key, rank, label, assets: [asset]});
	}
	return [...groups.values()]
		.toSorted((a, b) => a.rank - b.rank || (a.key < b.key ? -1 : 1))
		.map(({key, label, assets: members}) => ({key, label, assets: members}));
}

/** Largest size first; unknown sizes last. */
function resolutionGroup(dimensions: ImageDimensions | undefined): ImageGroup {
	if (!dimensions) return {key: 'unknown', rank: Number.POSITIVE_INFINITY, label: {kind: 'resolution', dimensions: null}};
	const {width, height} = dimensions;
	return {key: `${width}x${height}`, rank: -width * height, label: {kind: 'resolution', dimensions: {width, height}}};
}

/** Common shapes of art, as width and height. A shape within {@link RATIO_TOLERANCE} takes its name. */
const COMMON_RATIOS: readonly (readonly [number, number])[] = [
	[32, 9], [21, 9], [2, 1], [16, 9], [16, 10], [3, 2], [4, 3], [5, 4], [1, 1], [4, 5], [3, 4], [2, 3], [10, 16], [9, 16],
];

/** Relative difference tolerated between a shape and a common shape (sizes are rounded). */
const RATIO_TOLERANCE = 0.015;

/**
 * Name of the shape of an image: a common shape (`16:9`, `2:3`…) when it is close to one, or its
 * ratio to two decimals (`2.14:1`, `1:1.85`).
 */
export function aspectRatioName({width, height}: ImageDimensions): {readonly name: string; readonly ratio: number} {
	const ratio = width / height;
	for (const [w, h] of COMMON_RATIOS) {
		const common = w / h;
		if (Math.abs(ratio - common) / common <= RATIO_TOLERANCE) return {name: `${w}:${h}`, ratio: common};
	}
	const name = ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
	return {name, ratio};
}

/** Widest shape first; unknown sizes last. */
function aspectRatioGroup(dimensions: ImageDimensions | undefined): ImageGroup {
	if (!dimensions || dimensions.height === 0) return {key: 'unknown', rank: Number.POSITIVE_INFINITY, label: {kind: 'aspectRatio', ratio: null}};
	const {name, ratio} = aspectRatioName(dimensions);
	return {key: name, rank: -ratio, label: {kind: 'aspectRatio', ratio: name}};
}

/**
 * The art that the store shows now first, then the seasonal art of past events, the older art
 * from the newest year, and the older art without a date last.
 */
function dateGroup({version}: ImageAsset): ImageGroup {
	if (!version || version.kind === 'seasonal') return {key: 'current', rank: 0, label: {kind: 'date', period: 'current'}};
	if (version.kind === 'pastSeasonal') return {key: 'pastEvents', rank: 1, label: {kind: 'date', period: 'pastEvents'}};
	const year = version.date ? new Date(version.date).getUTCFullYear() : Number.NaN;
	if (Number.isNaN(year)) return {key: 'unknown', rank: Number.POSITIVE_INFINITY, label: {kind: 'date', period: 'unknown'}};
	return {key: String(year), rank: 2 - year / 10_000, label: {kind: 'date', period: year}};
}

/**
 * The store of the link first, then the other stores in alphabetical order of their locale. An
 * image found in several stores goes with the first one (the one of its badge).
 */
function languageGrouper(assets: readonly ImageAsset[], pageLocale: string | null): (asset: ImageAsset) => ImageGroup {
	const others = [...new Set(assets.flatMap(({locales}) => locales ?? []))].filter((locale) => locale !== pageLocale).toSorted();
	const ranks = new Map(others.map((locale, index) => [locale, index + 1]));
	return (asset) => {
		const locale = badgeLocalesOf(asset, pageLocale)[0] ?? null;
		const rank = locale === null || locale === pageLocale ? 0 : (ranks.get(locale) ?? others.length + 1);
		return {key: locale ?? 'page', rank, label: {kind: 'language', locale}};
	};
}
