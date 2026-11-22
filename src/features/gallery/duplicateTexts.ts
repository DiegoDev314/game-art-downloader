import { useCallback } from 'react';
import type { ImageInspection } from '../../core/domain/ImageInspection.ts';
import type { DuplicateInfo, DuplicateReason } from '../../core/services/ImageAnalysisService.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';

/** Reasons in the order they are listed. */
const REASON_ORDER: readonly DuplicateReason[] = ['identical', 'lowerResolution'];

/** Texts that explain why images are duplicates. */
export interface DuplicateTexts {
  /**
   * Summary of several copies grouped by reason, e.g. "2 identical copies and 1 copy at a
   * lower resolution".
   */
  readonly summarize: (copies: readonly DuplicateInfo[]) => string;
  /**
   * Why one image is a copy, naming the image that is kept, e.g. "Copy of “Wide cover 1” at
   * a lower resolution: 1920 × 1080 instead of 3840 × 2160".
   */
  readonly describe: (
    info: DuplicateInfo,
    labels: ReadonlyMap<string, string>,
    inspections: ReadonlyMap<string, ImageInspection>,
    assetId: string,
  ) => string;
}

/** Translated texts about duplicates. */
export function useDuplicateTexts(): DuplicateTexts {
  const { t, intl } = useTranslation();

  const summarize = useCallback(
    (copies: readonly DuplicateInfo[]) =>
      intl.formatList(
        REASON_ORDER.map((reason) => ({ reason, count: copies.filter((copy) => copy.reason === reason).length }))
          .filter(({ count }) => count > 0)
          .map(({ reason, count }) => t(`duplicate.${reason}`, { count })),
        { type: 'conjunction' },
      ),
    [intl, t],
  );

  const describe = useCallback<DuplicateTexts['describe']>(
    (info, labels, inspections, assetId) => {
      const name = labels.get(info.keptId) ?? '';
      const size = inspections.get(assetId)?.dimensions;
      const keptSize = inspections.get(info.keptId)?.dimensions;
      if (info.reason === 'lowerResolution' && size && keptSize) {
        const format = ({ width, height }: { width: number; height: number }) =>
          t('image.resolution', { width: String(width), height: String(height) });
        return t('image.duplicateOf.lowerResolution', { name, size: format(size), keptSize: format(keptSize) });
      }
      return t('image.duplicateOf.identical', { name });
    },
    [t],
  );

  return { summarize, describe };
}
