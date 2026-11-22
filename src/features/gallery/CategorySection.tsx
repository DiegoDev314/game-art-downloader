import { useId } from 'react';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { ImageInspection } from '../../core/domain/ImageInspection.ts';
import type { DuplicateInfo } from '../../core/services/ImageAnalysisService.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import styles from './CategorySection.module.css';
import { DuplicateIcon } from './DuplicateIcon.tsx';
import { useDuplicateTexts } from './duplicateTexts.ts';
import { ImageTile } from './ImageTile.tsx';
import type { GallerySection } from './sections.ts';
import type { Selection } from './selection.ts';

/** Props of {@link CategorySection}. */
export interface CategorySectionProps {
  /** A category of the game or an add-on, with its visible images and its copies. */
  readonly section: GallerySection;
  /** Whether the copies of the section are currently visible. */
  readonly areCopiesShown: boolean;
  /** Shows or hides the copies of the section. */
  readonly onToggleCopies: (sectionKey: string) => void;
  /** Short labels of the visible images, shown under each tile. */
  readonly labels: ReadonlyMap<string, string>;
  /** Labels that also name the add-on, used to name the image a copy duplicates. */
  readonly fullLabels: ReadonlyMap<string, string>;
  /** Inspections received so far, keyed by asset id. */
  readonly inspections: ReadonlyMap<string, ImageInspection>;
  /** Every copy of the result, keyed by its id. */
  readonly duplicates: ReadonlyMap<string, DuplicateInfo>;
  readonly selected: Selection;
  readonly downloading: ReadonlySet<string>;
  readonly onToggle: (asset: ImageAsset) => void;
  readonly onSetSelected: (ids: readonly string[], selected: boolean) => void;
  readonly onPreview: (asset: ImageAsset) => void;
  readonly onDownload: (asset: ImageAsset) => void;
}

/**
 * A group of images (a category of the game, or one add-on), with a shortcut to (de)select the whole group and,
 * when the group has copies of other images, a toggle that shows or hides them. The icon of
 * the toggle tells why they are copies, and its label gives the details.
 */
export function CategorySection({
  section,
  areCopiesShown,
  onToggleCopies,
  labels,
  fullLabels,
  inspections,
  duplicates,
  selected,
  downloading,
  onToggle,
  onSetSelected,
  onPreview,
  onDownload,
}: CategorySectionProps) {
  const { t, intl } = useTranslation();
  const { summarize, describe } = useDuplicateTexts();
  const { assets, copies, addOn } = section;
  const headingId = useId();
  const ids = assets.map(({ id }) => id);
  const isFullySelected = ids.length > 0 && ids.every((id) => selected.has(id));
  const copyInfos = copies.flatMap(({ id }) => duplicates.get(id) ?? []);
  const copiesLabel = copyInfos.length > 0 ? t(areCopiesShown ? 'section.duplicates.hide' : 'section.duplicates.show', { reasons: summarize(copyInfos) }) : '';

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h3 id={headingId} className={styles.heading}>
          {addOn ? <span className={styles.addOnName}>{addOn.name}</span> : t(`category.${section.category ?? 'other'}`)}
          {addOn && <span className={styles.addOnTag}>{addOn.kind ?? t('section.addOn')}</span>}
          <span className={styles.count}>{intl.formatNumber(assets.length)}</span>
        </h3>
        <div className={styles.headerActions}>
          {copyInfos.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className={styles.copiesToggle}
              icon={<DuplicateIcon reasons={copyInfos.map(({ reason }) => reason)} width={18} height={18} />}
              aria-pressed={areCopiesShown}
              aria-label={copiesLabel}
              title={copiesLabel}
              onClick={() => onToggleCopies(section.key)}
            >
              {intl.formatNumber(copyInfos.length)}
            </Button>
          )}
          {ids.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => onSetSelected(ids, !isFullySelected)}>
              {isFullySelected ? t('section.deselectAll') : t('section.selectAll')}
            </Button>
          )}
        </div>
      </div>
      {assets.length === 0 ? (
        <p className={styles.empty}>{t('section.duplicates.onlyHidden')}</p>
      ) : (
        <ul className={styles.grid}>
          {assets.map((asset) => {
            const label = labels.get(asset.id) ?? asset.fileStem;
            const duplicate = duplicates.get(asset.id);
            return (
              <ImageTile
                key={asset.id}
                asset={asset}
                label={label}
                dimensions={inspections.get(asset.id)?.dimensions}
                duplicate={duplicate && { reason: duplicate.reason, description: describe(duplicate, fullLabels, inspections, asset.id) }}
                isSelected={selected.has(asset.id)}
                isDownloading={downloading.has(asset.id)}
                onToggle={onToggle}
                onPreview={onPreview}
                onDownload={onDownload}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}
