import type { ImageInspection } from '../domain/ImageInspection.ts';

/**
 * Remembers what is known about images, keyed by their URLs, so a picture already inspected is
 * not downloaded again (in a later search, or when the same game is opened from another link).
 * Implementations may lose entries at any time; a miss only costs a new inspection.
 */
export interface InspectionCache {
  /** The stored inspection, or `undefined` when there is none (or it is too old). */
  get(key: string): Promise<ImageInspection | undefined>;
  /** Stores an inspection. Failures are ignored: the cache is an optimisation. */
  set(key: string, inspection: ImageInspection): Promise<void>;
}
