import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { ImageInspection } from '../../core/domain/ImageInspection.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { IconChevronLeft, IconChevronRight, IconClose, IconCompare, IconDownload, IconLink, IconOpen } from '../../shared/ui/icons.tsx';
import { Spinner } from '../../shared/ui/Spinner.tsx';
import { StableLabel } from '../../shared/ui/StableLabel.tsx';
import { DuplicateIcon } from './DuplicateIcon.tsx';
import { ZoomableImage } from './ZoomableImage.tsx';
import styles from './ImagePreviewDialog.module.css';
import type { ImageRelation } from './relations.ts';

/** Props of {@link ImagePreviewDialog}. */
export interface ImagePreviewDialogProps {
  /** Every asset, in display order; the dialog navigates through them. */
  readonly assets: readonly ImageAsset[];
  /** Position of the asset to show, or `null` to keep the dialog closed. */
  readonly index: number | null;
  readonly labels: ReadonlyMap<string, string>;
  /** Inspections received so far, keyed by asset id; used to show the real resolution. */
  readonly inspections: ReadonlyMap<string, ImageInspection>;
  /** Relation of an image (a copy of another one), if any. */
  readonly relationOf?: (asset: ImageAsset) => ImageRelation | undefined;
  /** Any image of the result, hidden copies included; used to compare an image with its relative. */
  readonly findAsset?: (id: string) => ImageAsset | undefined;
  readonly isSelected: (asset: ImageAsset) => boolean;
  readonly isDownloading: (asset: ImageAsset) => boolean;
  readonly copiedId: string | null;
  readonly onIndexChange: (index: number | null) => void;
  readonly onToggle: (asset: ImageAsset) => void;
  readonly onDownload: (asset: ImageAsset) => void;
  readonly onCopyLink: (asset: ImageAsset) => void;
}

/**
 * Large preview built on the native `<dialog>` element, which provides focus trapping,
 * `Esc` to close and an inert background. Arrow keys move to the previous or next image,
 * and the image can be zoomed (see {@link ZoomableImage}). A copy can be compared side by side
 * with the image that is kept.
 */
export function ImagePreviewDialog({
  assets,
  index,
  labels,
  inspections,
  relationOf,
  findAsset,
  isSelected,
  isDownloading,
  copiedId,
  onIndexChange,
  onToggle,
  onDownload,
  onCopyLink,
}: ImagePreviewDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const asset = index === null ? undefined : assets[index];
  // Comparison is a mode of the current image: it ends when another image is shown.
  const [comparedId, setComparedId] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (asset && !dialog.open) dialog.showModal();
    if (!asset && dialog.open) dialog.close();
  }, [asset]);

  const go = (step: number) => {
    if (index === null || assets.length === 0) return;
    onIndexChange((index + step + assets.length) % assets.length);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === 'ArrowLeft') go(-1);
    if (event.key === 'ArrowRight') go(1);
  };

  const label = asset ? (labels.get(asset.id) ?? asset.fileStem) : '';
  const dimensions = asset ? inspections.get(asset.id)?.dimensions : undefined;
  const relation = asset ? relationOf?.(asset) : undefined;
  const relative = relation ? findAsset?.(relation.otherId) : undefined;
  const isComparing = Boolean(asset && relative && comparedId === asset.id);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={() => onIndexChange(null)}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {asset && index !== null && (
        <div className={styles.layout}>
          <header className={styles.top}>
            <div className={styles.titleGroup}>
              <p id={titleId} className={styles.title}>
                {label}
              </p>
              {relation && (
                <p className={styles.duplicateNote}>
                  <DuplicateIcon reasons={[relation.reason]} width={16} height={16} />
                  {relation.description}
                </p>
              )}
            </div>
            {dimensions && (
              <p className={styles.resolution}>
                {t('image.resolution', { width: String(dimensions.width), height: String(dimensions.height) })}
              </p>
            )}
            <p className={styles.position}>{t('preview.position', { current: index + 1, total: assets.length })}</p>
            <Button
              variant="ghost"
              className={styles.onDark}
              icon={<IconClose />}
              aria-label={t('preview.close')}
              onClick={() => dialogRef.current?.close()}
            />
          </header>

          <div className={styles.stage}>
            <Button
              variant="ghost"
              className={styles.onDark}
              icon={<IconChevronLeft />}
              aria-label={t('preview.previous')}
              onClick={() => go(-1)}
            />
            {isComparing && relative ? (
              <div className={styles.compare}>
                <ComparedImage asset={asset} label={label} caption={t('preview.compare.this')} dimensions={dimensions} />
                <ComparedImage
                  asset={relative}
                  label={labels.get(relative.id) ?? relative.fileStem}
                  caption={t('preview.compare.kept')}
                  dimensions={inspections.get(relative.id)?.dimensions}
                />
              </div>
            ) : (
              <ZoomableImage key={asset.id} src={asset.largePreviewUrl} alt={asset.altText ?? label} />
            )}
            <Button
              variant="ghost"
              className={styles.onDark}
              icon={<IconChevronRight />}
              aria-label={t('preview.next')}
              onClick={() => go(1)}
            />
          </div>

          <footer className={styles.toolbar}>
            <label className={styles.include}>
              <input type="checkbox" checked={isSelected(asset)} onChange={() => onToggle(asset)} />
              {t('preview.include')}
            </label>
            <div className={styles.toolbarActions}>
              {relative && (
                <Button
                  className={styles.outlineOnDark}
                  icon={<IconCompare width={18} height={18} />}
                  aria-pressed={isComparing}
                  onClick={() => setComparedId(isComparing ? null : asset.id)}
                >
                  <StableLabel
                    text={isComparing ? t('preview.compare.stop') : t('preview.compare.kept.action')}
                    variants={[t('preview.compare.stop'), t('preview.compare.kept.action')]}
                  />
                </Button>
              )}
              <a className={styles.link} href={asset.downloadUrl} target="_blank" rel="noreferrer noopener">
                <IconOpen width={18} height={18} />
                {t('image.open')}
              </a>
              <Button
                className={styles.outlineOnDark}
                icon={<IconLink width={18} height={18} />}
                onClick={() => onCopyLink(asset)}
              >
                <StableLabel
                  text={copiedId === asset.id ? t('image.copied') : t('image.copyLink')}
                  variants={[t('image.copyLink'), t('image.copied')]}
                />
              </Button>
              <Button
                variant="primary"
                icon={isDownloading(asset) ? <Spinner /> : <IconDownload width={18} height={18} />}
                disabled={isDownloading(asset)}
                onClick={() => onDownload(asset)}
              >
                {t('image.download')}
              </Button>
            </div>
          </footer>
        </div>
      )}
    </dialog>
  );
}

/** One side of the comparison: the image, whose role it plays, its name and its resolution. */
function ComparedImage({
  asset,
  label,
  caption,
  dimensions,
}: {
  readonly asset: ImageAsset;
  readonly label: string;
  readonly caption: string;
  readonly dimensions?: { readonly width: number; readonly height: number };
}) {
  const { t } = useTranslation();
  return (
    <figure className={styles.comparedFigure}>
      <div className={styles.comparedFrame}>
        <img className={styles.comparedImage} src={asset.largePreviewUrl} alt={asset.altText ?? label} referrerPolicy="no-referrer" />
      </div>
      <figcaption className={styles.comparedCaption}>
        <span className={styles.comparedRole}>{caption}</span>
        <span className={styles.comparedName}>{label}</span>
        {dimensions && (
          <span className={styles.resolution}>{t('image.resolution', { width: String(dimensions.width), height: String(dimensions.height) })}</span>
        )}
      </figcaption>
    </figure>
  );
}
