import type { ImageAsset } from '../domain/ImageAsset.ts';
import type { ImageInspection } from '../domain/ImageInspection.ts';
import type { ImageInspector } from '../ports/ImageInspector.ts';
import type { InspectionCache } from '../ports/InspectionCache.ts';

/**
 * {@link ImageInspector} that answers from a cache first (Decorator pattern).
 *
 * The key is made of the two URLs the inspection reads: the original (for the size) and the
 * preview (for the fingerprint). CDN files at a given URL do not change, so a cached answer is
 * as good as a new one. Incomplete inspections are not stored, so a check that failed once
 * (a slow CDN…) is tried again next time.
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
    if (cached) return cached;
    const inspection = await this.#inner.inspect(asset, signal);
    if (inspection.dimensions && inspection.fingerprint) await this.#cache.set(key, inspection).catch(() => undefined);
    return inspection;
  }
}

/** Cache key of an image: the URLs its inspection reads. */
export function inspectionCacheKey(asset: Pick<ImageAsset, 'downloadUrl' | 'previewUrl'>): string {
  return `${asset.downloadUrl}\n${asset.previewUrl}`;
}
