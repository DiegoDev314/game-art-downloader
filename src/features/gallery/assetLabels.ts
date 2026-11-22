import { useMemo } from 'react';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';

/**
 * Builds a readable, unique-enough label for every asset, e.g. "Screenshot 3" or "Portrait cover".
 * Numbers are only added when several assets share the same name.
 * @param assets - Assets in display order.
 * @param nameOf - Base name of an asset (its variant or its kind).
 * @param numbered - Combines a base name and a 1-based index.
 * @returns Labels keyed by asset id.
 */
export function buildAssetLabels(
  assets: readonly ImageAsset[],
  nameOf: (asset: ImageAsset) => string,
  numbered: (name: string, index: number) => string,
): Map<string, string> {
  const names = assets.map(nameOf);
  const totals = new Map<string, number>();
  for (const name of names) totals.set(name, (totals.get(name) ?? 0) + 1);

  const seen = new Map<string, number>();
  const labels = new Map<string, string>();
  assets.forEach((asset, position) => {
    const name = names[position];
    const index = (seen.get(name) ?? 0) + 1;
    seen.set(name, index);
    labels.set(asset.id, (totals.get(name) ?? 0) > 1 ? numbered(name, index) : name);
  });
  return labels;
}

/** Translated labels of the given assets, keyed by asset id. */
export function useAssetLabels(assets: readonly ImageAsset[]): ReadonlyMap<string, string> {
  const { t } = useTranslation();
  return useMemo(
    () =>
      buildAssetLabels(
        assets,
        (asset) => (asset.variant ? t(`variant.${asset.variant}`) : t(`kind.${asset.category}`)),
        (name, index) => t('image.numbered', { name, index }),
      ),
    [assets, t],
  );
}
