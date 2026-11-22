import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { ImageInspection } from '../../core/domain/ImageInspection.ts';
import type { DuplicateReason } from '../../core/services/ImageAnalysisService.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { IconChevronLeft, IconChevronRight, IconClose, IconDownload, IconLink, IconOpen } from '../../shared/ui/icons.tsx';
import { Spinner } from '../../shared/ui/Spinner.tsx';
import { DuplicateIcon } from './DuplicateIcon.tsx';
import { ZoomableImage } from './ZoomableImage.tsx';
import styles from './ImagePreviewDialog.module.css';

/** Props of {@link ImagePreviewDialog}. */
export interface ImagePreviewDialogProps {
  /** Every asset, in display order; the dialog navigates through them. */
  readonly assets: readonly ImageAsset[];
  /** Position of the asset to show, or `null` to keep the dialog closed. */
  readonly index: number | null;
  readonly labels: ReadonlyMap<string, string>;
  /** Inspections received so far, keyed by asset id; used to show the real resolution. */
  readonly inspections: ReadonlyMap<string, ImageInspection>;
  /** Why the image is a copy of another one, or `undefined` when it is not a copy. */
  readonly describeDuplicate?: (asset: ImageAsset) => { readonly reason: DuplicateReason; readonly description: string } | undefined;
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
 * and the image can be zoomed (see {@link ZoomableImage}).
 */
export function ImagePreviewDialog({
  assets,
  index,
  labels,
  inspections,
  describeDuplicate,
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
  const duplicate = asset ? describeDuplicate?.(asset) : undefined;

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
              {duplicate && (
                <p className={styles.duplicateNote}>
                  <DuplicateIcon reasons={[duplicate.reason]} width={16} height={16} />
                  {duplicate.description}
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
            <ZoomableImage key={asset.id} src={asset.largePreviewUrl} alt={asset.altText ?? label} />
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
              <a className={styles.link} href={asset.downloadUrl} target="_blank" rel="noreferrer noopener">
                <IconOpen width={18} height={18} />
                {t('image.open')}
              </a>
              <Button
                className={styles.outlineOnDark}
                icon={<IconLink width={18} height={18} />}
                onClick={() => onCopyLink(asset)}
              >
                {copiedId === asset.id ? t('image.copied') : t('image.copyLink')}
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
