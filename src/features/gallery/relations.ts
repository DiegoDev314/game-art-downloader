import type { DuplicateInfo, DuplicateReason } from '../../core/services/ImageAnalysisService.ts';

/** How an image relates to another one, as shown by the gallery: a copy of the image that is kept. */
export interface ImageRelation {
  readonly kind: 'duplicate';
  readonly reason: DuplicateReason;
  /** Id of the image that is kept instead of this one. */
  readonly otherId: string;
  /** User-facing explanation, e.g. "Copy of “Wide cover 1” at a lower resolution: …". */
  readonly description: string;
}

/**
 * Relation of an image, if any.
 * @param assetId - Image to describe.
 * @param duplicates - Copies found by the analysis.
 * @param describe - Builds the user-facing description of a copy.
 */
export function relationOf(
  assetId: string,
  duplicates: ReadonlyMap<string, DuplicateInfo>,
  describe: (info: DuplicateInfo, assetId: string) => string,
): ImageRelation | undefined {
  const duplicate = duplicates.get(assetId);
  return duplicate && { kind: 'duplicate', reason: duplicate.reason, otherId: duplicate.keptId, description: describe(duplicate, assetId) };
}
