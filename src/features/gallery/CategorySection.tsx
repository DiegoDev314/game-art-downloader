import { useId } from 'react';
import type { ImageAsset, ImageCategory } from '../../core/domain/ImageAsset.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import styles from './CategorySection.module.css';
import { ImageTile } from './ImageTile.tsx';
import type { Selection } from './selection.ts';

/** Props of {@link CategorySection}. */
export interface CategorySectionProps {
  readonly category: ImageCategory;
  /** Assets of this category, in display order. */
  readonly assets: readonly ImageAsset[];
  readonly labels: ReadonlyMap<string, string>;
  readonly selected: Selection;
  readonly downloading: ReadonlySet<string>;
  readonly onToggle: (asset: ImageAsset) => void;
  readonly onSetSelected: (ids: readonly string[], selected: boolean) => void;
  readonly onPreview: (asset: ImageAsset) => void;
  readonly onDownload: (asset: ImageAsset) => void;
}

/** A group of images of the same type, with a shortcut to (de)select the whole group. */
export function CategorySection({
  category,
  assets,
  labels,
  selected,
  downloading,
  onToggle,
  onSetSelected,
  onPreview,
  onDownload,
}: CategorySectionProps) {
  const { t, intl } = useTranslation();
  const headingId = useId();
  const ids = assets.map(({ id }) => id);
  const isFullySelected = ids.every((id) => selected.has(id));

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h3 id={headingId} className={styles.heading}>
          {t(`category.${category}`)}
          <span className={styles.count}>{intl.formatNumber(assets.length)}</span>
        </h3>
        <Button variant="ghost" size="sm" onClick={() => onSetSelected(ids, !isFullySelected)}>
          {isFullySelected ? t('section.deselectAll') : t('section.selectAll')}
        </Button>
      </div>
      <ul className={styles.grid}>
        {assets.map((asset) => {
          const label = labels.get(asset.id) ?? asset.fileStem;
          return (
            <ImageTile
              key={asset.id}
              asset={asset}
              label={label}
              isSelected={selected.has(asset.id)}
              isDownloading={downloading.has(asset.id)}
              onToggle={onToggle}
              onPreview={onPreview}
              onDownload={onDownload}
            />
          );
        })}
      </ul>
    </section>
  );
}
