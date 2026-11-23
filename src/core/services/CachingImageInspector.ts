import type {ImageAsset} from '../domain/ImageAsset.ts';
import type {ImageInspection} from '../domain/ImageInspection.ts';
import type {ImageInspector} from '../ports/ImageInspector.ts';
import type {InspectionCache} from '../ports/InspectionCache.ts';

/**
 * {@link ImageInspector} that answers from a cache first (Decorator pattern).
 *
 * The key is made of the two URLs the inspection reads: the original (for the size) and the
 * preview (for the fingerprint). CDN files at a given URL do not change, so a cached answer is
 * as good as a new one. Incomplete inspections are not stored, so a check that failed once
 * (a slow CDN…) is tried again next time, and so is an entry saved before a check existed.
 */
export class CachingImageInspector implements ImageInspector {
	readonly #inner: ImageInspector;
	readonly #cache: InspectionCache;

	constructor(inner: ImageInspector, cache: InspectionCache) {
		this.#inner = inner;
		this.#cache = cache;
	}

	async inspect(asset: ImageAsset, signal?: AbortSignal): Promise<ImageInspection> {
		const key = inspectionCacheKey(asset);
		const cached = await this.#cache.get(key).catch(() => undefined);
		// Entries saved by older versions have no detail thumbnail: they are inspected again.
		if (cached && isComplete(cached)) return cached;
		const inspection = await this.#inner.inspect(asset, signal);
		if (isComplete(inspection)) await this.#cache.set(key, inspection).catch(() => undefined);
		return inspection;
	}
}

/** An inspection worth keeping: every check succeeded. */
function isComplete(inspection: ImageInspection): boolean {
	return Boolean(inspection.dimensions && inspection.fingerprint && inspection.detail);
}

/**
 * Version of the inspections, part of the cache key. It changes when an inspection is computed
 * differently, so entries of an older version are never compared with new ones. Version 2 added
 * the file identity (`contentHash`).
 */
export const INSPECTION_VERSION = 2;

/** Cache key of an image: the version of the inspection and the URLs it reads. */
export function inspectionCacheKey(asset: Pick<ImageAsset, 'downloadUrl' | 'previewUrl'>): string {
	return `v${INSPECTION_VERSION}\n${asset.downloadUrl}\n${asset.previewUrl}`;
}
