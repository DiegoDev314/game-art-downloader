import {type ImageAsset, sortImagesByGroup} from '../domain/ImageAsset.ts';
import type {ImageDimensions, ImageInspection} from '../domain/ImageInspection.ts';
import type {FileNamingStrategy} from '../ports/FileNamingStrategy.ts';
import type {ImageInspector} from '../ports/ImageInspector.ts';
import {mapSettledWithConcurrency} from '../utils/concurrency.ts';
import {haveDifferentDetails} from '../utils/detail.ts';
import {fingerprintDistance} from '../utils/fingerprint.ts';
import {areReframedCopies} from '../utils/reframing.ts';
import {InspectionQueue} from './InspectionQueue.ts';

/** Collaborators of {@link ImageAnalysisService}. */
export interface ImageAnalysisDependencies {
	readonly inspector: ImageInspector;
	readonly naming: FileNamingStrategy;
}

/** Options of {@link ImageAnalysisService.analyze}. */
export interface ImageAnalysisOptions {
	/** Cancels the analysis when aborted. */
	readonly signal?: AbortSignal;
	/** Maximum number of images inspected at the same time. Defaults to {@link DEFAULT_ANALYSIS_CONCURRENCY}. */
	readonly concurrency?: number;
	/** Called as soon as each image has been inspected, so the UI can show results progressively. */
	readonly onInspected?: (assetId: string, inspection: ImageInspection) => void;
}

/**
 * Why an image counts as a copy of another one:
 * - `identical`: the same picture at the same resolution (or at a resolution that is unknown);
 * - `lowerResolution`: the same picture with fewer pixels than the image that was kept;
 * - `reframed`: the same cover with another framing (zoomed or moved), usually from the store of
 *   another region in the same language.
 */
export type DuplicateReason = 'identical' | 'lowerResolution' | 'reframed';

/** Options of {@link ImageAnalysisService.deduplicate}. */
export interface DeduplicationOptions {
	/**
	 * Store locale of the page (`en-us`…). The images of the page itself have no locales: this one
	 * gives their language, to compare them with the images of other stores.
	 */
	readonly pageLocale?: string | null;
}

/** A copy of another image. */
export interface DuplicateInfo {
	/** Id of the image that is kept instead of this one. */
	readonly keptId: string;
	readonly reason: DuplicateReason;
}

/** Outcome of {@link ImageAnalysisService.deduplicate}. */
export interface DeduplicationResult {
	/** One image per picture, in display order, with file stems numbered again without gaps. */
	readonly assets: readonly ImageAsset[];
	/** The copies, keyed by their own id. */
	readonly duplicates: ReadonlyMap<string, DuplicateInfo>;
}

/**
 * Orders of the images inside each section:
 * - `aspectRatio`: from the widest to the narrowest picture (16:9, 4:3, 1:1, 2:3…);
 * - `resolution`: from the most to the fewest pixels;
 * - `date`: from the newest to the oldest version of the art (see {@link artTimeOf});
 * - `page`: the order of the page.
 */
export const IMAGE_SORT_ORDERS = ['aspectRatio', 'resolution', 'date', 'page'] as const;

/**
 * Group of an image inside its section (see {@link ImageAnalysisService.arrange}): the images of
 * a section are sorted by group first, from the lowest rank, and by the chosen order inside each
 * group.
 */
export interface ImageGroupKey {
	/** Identifier of the group, the same for every image of the group. */
	readonly key: string;
	/** Position of the group in its section, from the lowest. */
	readonly rank: number;
}

/** One of {@link IMAGE_SORT_ORDERS}. */
export type ImageSortOrder = (typeof IMAGE_SORT_ORDERS)[number];

/** Parallel inspections: they only read small files, so a few more than the ZIP export. */
export const DEFAULT_ANALYSIS_CONCURRENCY = 6;

/**
 * Highest fingerprint distance (out of 256 bits) at which two images count as the same picture.
 * Copies of one picture measure 0–3; different pictures of a series, about 25 or more.
 */
export const DUPLICATE_MAX_DISTANCE = 12;

/** Relative difference of aspect ratio tolerated between copies (resizing rounds sizes). */
const ASPECT_RATIO_TOLERANCE = 0.02;

/**
 * Use case: "learn the real resolution of the images and hide the copies of the same picture".
 *
 * Stores often publish one picture several times: under different URLs, in other formats or
 * at a lower resolution (for example, a 3840×2160 cover that also is a 1920×1080 background).
 * URLs cannot reveal these copies, so this service compares the pictures themselves.
 */
export class ImageAnalysisService {
	readonly #inspector: ImageInspector;
	readonly #naming: FileNamingStrategy;

	constructor({inspector, naming}: ImageAnalysisDependencies) {
		this.#inspector = inspector;
		this.#naming = naming;
	}

	/**
	 * Inspects every image. An image that cannot be inspected is left out of the result;
	 * it is never treated as a duplicate.
	 * @param assets - Images to inspect.
	 * @param options - Cancellation, concurrency and progress callback.
	 * @returns The inspections, keyed by asset id.
	 * @throws The abort reason when the signal is aborted.
	 */
	async analyze(assets: readonly ImageAsset[], options: ImageAnalysisOptions = {}): Promise<ReadonlyMap<string, ImageInspection>> {
		const {signal, onInspected} = options;
		const inspections = new Map<string, ImageInspection>();
		await mapSettledWithConcurrency(
			assets,
			options.concurrency ?? DEFAULT_ANALYSIS_CONCURRENCY,
			async (asset) => {
				const inspection = await this.#inspector.inspect(asset, signal);
				signal?.throwIfAborted();
				inspections.set(asset.id, inspection);
				onInspected?.(asset.id, inspection);
			},
			signal,
		);
		signal?.throwIfAborted();
		return inspections;
	}

	/**
	 * Inspects images that arrive over time: each image once, without starting again when the list
	 * grows. Dispose of the queue when its images are no longer needed.
	 * @param onSettled - Called once per image, with its inspection or `null` when it failed.
	 * @param concurrency - Images inspected at the same time.
	 */
	createQueue(
		onSettled: (assetId: string, inspection: ImageInspection | null) => void,
		concurrency = DEFAULT_ANALYSIS_CONCURRENCY,
	): InspectionQueue {
		return new InspectionQueue(this.#inspector, {concurrency, onSettled});
	}

	/**
	 * Keeps one image per picture: the one with the most pixels, or the first one shown when
	 * they are equal (the category order puts the most specific category first). Covers whose
	 * stores share a language are also kept once when they show the same art with another framing.
	 * @param assets - Images in display order.
	 * @param inspections - Result of {@link analyze}.
	 * @param options - The store of the page, for the language of its own images.
	 */
	deduplicate(assets: readonly ImageAsset[], inspections: ReadonlyMap<string, ImageInspection>, options: DeduplicationOptions = {}): DeduplicationResult {
		const groups = groupSamePictures(assets, inspections, options.pageLocale ?? null);
		const duplicates = new Map<string, DuplicateInfo>();
		const pixelsOf = (asset: ImageAsset): number => pixelCount(inspections.get(asset.id)?.dimensions);
		for (const group of groups) {
			const kept = group.reduce((best, candidate) => (pixelsOf(candidate) > pixelsOf(best) ? candidate : best));
			const keptInspection = inspections.get(kept.id);
			for (const asset of group) {
				if (asset === kept) continue;
				const inspection = inspections.get(asset.id);
				const isCopy = inspection && keptInspection && isSamePicture(inspection, keptInspection);
				const reason: DuplicateReason = !isCopy
					? 'reframed'
					: pixelsOf(asset) > 0 && pixelsOf(asset) < pixelsOf(kept) ? 'lowerResolution' : 'identical';
				duplicates.set(asset.id, {keptId: kept.id, reason});
			}
		}
		return {assets: this.arrange(assets, inspections, duplicates, () => false), duplicates};
	}

	/**
	 * The images to show, in display order: every image that is not a copy, plus the copies
	 * that `isShown` accepts, sorted inside each section by `order` (see {@link sortImages}).
	 * File stems are numbered again, so the names follow the new order and stay unique and
	 * without gaps whatever is shown.
	 * @param assets - Every image, in the order the provider found them.
	 * @param inspections - Result of {@link analyze}; it gives the real sizes.
	 * @param duplicates - Copies found by {@link deduplicate}.
	 * @param isShown - Tells whether a copy must be shown.
	 * @param order - Order of the images inside each section. Defaults to `aspectRatio`.
	 * @param groupOf - Group of each image inside its section, when the images are grouped.
	 */
	arrange(
		assets: readonly ImageAsset[],
		inspections: ReadonlyMap<string, ImageInspection>,
		duplicates: ReadonlyMap<string, DuplicateInfo>,
		isShown: (asset: ImageAsset) => boolean,
		order: ImageSortOrder = 'aspectRatio',
		groupOf?: (asset: ImageAsset) => ImageGroupKey,
	): readonly ImageAsset[] {
		const visible = assets.filter((asset) => !duplicates.has(asset.id) || isShown(asset));
		return this.#naming.assignStems(sortImages(visible, inspections, order, groupOf));
	}
}

/**
 * Sorts images by group and category (see {@link sortImagesByGroup}) and, inside each category,
 * by the group of `groupOf` and then by the chosen order. The sort is stable: equal images keep
 * the order of the page, and images of unknown size go last in their category.
 * @param assets - Images in the order they were found.
 * @param inspections - Real sizes of the images.
 * @param order - See {@link IMAGE_SORT_ORDERS}.
 * @param groupOf - Group of each image inside its section, when the images are grouped.
 */
export function sortImages(
	assets: readonly ImageAsset[],
	inspections: ReadonlyMap<string, ImageInspection>,
	order: ImageSortOrder,
	groupOf?: (asset: ImageAsset) => ImageGroupKey,
): ImageAsset[] {
	const byOrder = orderComparator(inspections, order);
	if (!groupOf) return sortImagesByGroup(assets, byOrder);
	const groups = new Map(assets.map((asset) => [asset.id, groupOf(asset)]));
	return sortImagesByGroup(assets, (a, b) => {
		const groupA = groups.get(a.id);
		const groupB = groups.get(b.id);
		if (groupA && groupB && groupA.key !== groupB.key) {
			return groupA.rank - groupB.rank || (groupA.key < groupB.key ? -1 : 1);
		}
		return byOrder?.(a, b) ?? 0;
	});
}

/** Comparison of two images of the same category for an order; none for the order of the page. */
function orderComparator(
	inspections: ReadonlyMap<string, ImageInspection>,
	order: ImageSortOrder,
): ((a: ImageAsset, b: ImageAsset) => number) | undefined {
	const pixelsOf = (asset: ImageAsset): number => pixelCount(inspections.get(asset.id)?.dimensions);
	const byRatio = aspectRatioComparator(inspections);
	switch (order) {
		case 'page':
			return undefined;
		case 'resolution':
			return (a, b) => pixelsOf(b) - pixelsOf(a);
		case 'date':
			// Images of the same date (the current art) sit by shape, for even rows.
			return (a, b) => compareTimes(artTimeOf(b), artTimeOf(a)) || byRatio(a, b);
		case 'aspectRatio':
			return byRatio;
	}
}

/**
 * When a version of the art was shown, as a number that sorts from the oldest to the newest: the
 * art that the store shows now (the usual art and the seasonal art) is the newest, the seasonal
 * art of a past event comes next (its date is not known, but it is recent art), then the archived
 * versions by date, and the archived versions without a date are the oldest.
 * @param asset - An image.
 * @returns A time in milliseconds, or ±`Infinity`.
 */
export function artTimeOf(asset: Pick<ImageAsset, 'version'>): number {
	const {version} = asset;
	if (!version || version.kind === 'seasonal') return Number.POSITIVE_INFINITY;
	if (version.kind === 'pastSeasonal') return MAX_DATE_MS;
	const time = version.date ? Date.parse(version.date) : Number.NaN;
	return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/** Latest time that a `Date` can hold (year 275760): later than any real version. */
const MAX_DATE_MS = 8.64e15;

/** Compares two times of {@link artTimeOf}, infinities included. */
function compareTimes(a: number, b: number): number {
	return a === b ? 0 : a < b ? -1 : 1;
}

/**
 * Sorts images by group and category (see {@link sortImagesByGroup}) and, inside each category, from
 * the widest to the narrowest (16:9, 4:3, 1:1, 2:3…), so images of the same shape sit together
 * and the justified grid gets even rows. Ratios are compared to two decimals, because resized
 * copies round their sizes. The sort is stable: images of the same shape keep their order, and
 * images of unknown size go last in their category.
 * @param assets - Images in the order they were found.
 * @param inspections - Real sizes of the images.
 */
export function sortByAspectRatio(
	assets: readonly ImageAsset[],
	inspections: ReadonlyMap<string, ImageInspection>,
): ImageAsset[] {
	return sortImagesByGroup(assets, aspectRatioComparator(inspections));
}

/** From the widest to the narrowest picture, to two decimals; unknown sizes last. */
function aspectRatioComparator(inspections: ReadonlyMap<string, ImageInspection>): (a: ImageAsset, b: ImageAsset) => number {
	const ratioOf = (asset: ImageAsset): number => {
		const dimensions = inspections.get(asset.id)?.dimensions;
		return dimensions ? Math.round((dimensions.width / dimensions.height) * 100) / 100 : 0;
	};
	return (a, b) => ratioOf(b) - ratioOf(a);
}

/**
 * Groups the images that show the same picture (connected components of the "looks the same"
 * relation), in display order. Images without a fingerprint are never grouped.
 * @param pageLocale - Store of the page, which gives the language of the images without locales.
 */
function groupSamePictures(assets: readonly ImageAsset[], inspections: ReadonlyMap<string, ImageInspection>, pageLocale: string | null): ImageAsset[][] {
	const parent = assets.map((_, index) => index);
	const find = (index: number): number => {
		let root = index;
		while (parent[root] !== root) root = parent[root];
		parent[index] = root;
		return root;
	};

	const languages = assets.map((asset) => languagesOf(asset, pageLocale));
	for (let i = 0; i < assets.length; i += 1) {
		const a = inspections.get(assets[i].id);
		if (!a?.fingerprint) continue;
		for (let j = i + 1; j < assets.length; j += 1) {
			const b = inspections.get(assets[j].id);
			if (!b?.fingerprint) continue;
			if (isSamePicture(a, b) || (find(i) !== find(j) && mayBeReframed(assets[i], assets[j], languages[i], languages[j]) && isReframedPicture(a, b))) {
				parent[find(j)] = find(i);
			}
		}
	}

	const groups = new Map<number, ImageAsset[]>();
	assets.forEach((asset, index) => {
		const root = find(index);
		const group = groups.get(root);
		if (group) group.push(asset);
		else groups.set(root, [asset]);
	});
	return [...groups.values()].filter((group) => group.length > 1);
}

/**
 * Close fingerprints, the same shape when both sizes are known (a crop is not a copy) and, when
 * both have one, the same details: the regional versions of a cover differ only in a small area
 * (a translated logo or subtitle), which the fingerprint cannot see.
 */
function isSamePicture(a: ImageInspection, b: ImageInspection): boolean {
	// The same file under two URLs: no need to look at the pictures.
	if (a.contentHash && a.contentHash === b.contentHash) return true;
	if (!a.fingerprint || !b.fingerprint) return false;
	if (fingerprintDistance(a.fingerprint, b.fingerprint) > DUPLICATE_MAX_DISTANCE || !haveSameShape(a, b)) return false;
	return !(a.detail && b.detail && haveDifferentDetails(a.detail, b.detail));
}

/**
 * Tells whether two images are worth the search of another framing (see `reframing.ts`): two
 * covers of the same kind whose stores share a language. Between stores of different languages,
 * a small change is usually a translated text, which the reframing tolerance could miss. The
 * search is slow (tens of milliseconds), so it is limited to the covers, which are few.
 */
function mayBeReframed(a: ImageAsset, b: ImageAsset, languagesA: ReadonlySet<string>, languagesB: ReadonlySet<string>): boolean {
	if (a.category !== 'cover' || b.category !== 'cover' || a.variant !== b.variant || a.addOn?.id !== b.addOn?.id) return false;
	return [...languagesA].some((language) => languagesB.has(language));
}

/** Same art with another framing: the same shape, and the details match once aligned. */
function isReframedPicture(a: ImageInspection, b: ImageInspection): boolean {
	return Boolean(a.dimensions && b.dimensions && a.detail && b.detail && haveSameShape(a, b) && areReframedCopies(a.detail, b.detail));
}

/** Languages of the stores where an image was found (`ja-jp` → `ja`); the store of the page for its own images. */
function languagesOf(asset: ImageAsset, pageLocale: string | null): ReadonlySet<string> {
	const locales = asset.locales && asset.locales.length > 0 ? asset.locales : pageLocale ? [pageLocale] : [];
	return new Set(locales.map((locale) => locale.split('-')[0]?.toLowerCase() ?? ''));
}

/** Same aspect ratio when both sizes are known; images of unknown size are given the benefit of the doubt. */
function haveSameShape(a: ImageInspection, b: ImageInspection): boolean {
	if (!a.dimensions || !b.dimensions) return true;
	const ratioA = a.dimensions.width / a.dimensions.height;
	const ratioB = b.dimensions.width / b.dimensions.height;
	return Math.abs(ratioA - ratioB) / Math.max(ratioA, ratioB) <= ASPECT_RATIO_TOLERANCE;
}

function pixelCount(dimensions: ImageDimensions | undefined): number {
	return dimensions ? dimensions.width * dimensions.height : 0;
}
