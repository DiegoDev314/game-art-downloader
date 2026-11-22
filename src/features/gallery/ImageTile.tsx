import { useState, type CSSProperties } from 'react';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { ImageDimensions } from '../../core/domain/ImageInspection.ts';
import type { DuplicateReason } from '../../core/services/ImageAnalysisService.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { classNames } from '../../shared/ui/classNames.ts';
import { IconCheck, IconDownload, IconEnlarge } from '../../shared/ui/icons.tsx';
import { Spinner } from '../../shared/ui/Spinner.tsx';
import { clampAspectRatio, estimateAspectRatio } from './aspectRatio.ts';
import { DuplicateIcon } from './DuplicateIcon.tsx';
import styles from './ImageTile.module.css';

/** Props of {@link ImageTile}. */
export interface ImageTileProps {
  readonly asset: ImageAsset;
  /** Readable name, e.g. "Screenshot 3". */
  readonly label: string;
  /** Real size of the original file, once it is known. */
  readonly dimensions?: ImageDimensions;
  /** Set for a copy of another image (shown only when the user shows duplicates): why it is a copy. */
  readonly duplicate?: { readonly reason: DuplicateReason; readonly description: string };
  readonly isSelected: boolean;
  readonly isDownloading: boolean;
  readonly onToggle: (asset: ImageAsset) => void;
  readonly onPreview: (asset: ImageAsset) => void;
  readonly onDownload: (asset: ImageAsset) => void;
}

/** Width hint for `srcset`: tiles are rarely wider than this. */
const TILE_SIZES = '(max-width: 40rem) 50vw, 360px';

/**
 * One image of the contact sheet, shown in its real proportions.
 *
 * Clicking the picture toggles whether it goes into the ZIP; excluded images fade back.
 * The tile grows in proportion to its aspect ratio, which justifies each row of the grid.
 */
export function ImageTile({ asset, label, dimensions, duplicate, isSelected, isDownloading, onToggle, onPreview, onDownload }: ImageTileProps) {
  const { t } = useTranslation();
  const [ratio, setRatio] = useState(() => estimateAspectRatio(asset));
  const [hasFailed, setHasFailed] = useState(false);

  return (
    <li
      className={classNames(styles.tile, !isSelected && styles.excluded)}
      style={{ '--ratio': ratio } as CSSProperties}
    >
      <div className={styles.frame}>
        <img
          className={styles.image}
          src={asset.previewUrl}
          srcSet={asset.previewSrcSet}
          sizes={asset.previewSrcSet ? TILE_SIZES : undefined}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={({ currentTarget }) => {
            const measured = clampAspectRatio(currentTarget.naturalWidth, currentTarget.naturalHeight);
            if (measured) setRatio(measured);
          }}
          onError={() => setHasFailed(true)}
        />
        {hasFailed && <span className={styles.unavailable}>{t('image.unavailable')}</span>}
        {duplicate && (
          <span className={styles.duplicateBadge} title={duplicate.description}>
            <DuplicateIcon reasons={[duplicate.reason]} width={14} height={14} />
            {t('image.duplicate')}
          </span>
        )}

        <label className={styles.selectArea}>
          <input
            className="visually-hidden"
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggle(asset)}
            aria-label={t('image.select', { name: label })}
          />
          <span className={styles.checkmark} aria-hidden="true">
            <IconCheck width={16} height={16} strokeWidth={3} />
          </span>
        </label>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.action}
            onClick={() => onPreview(asset)}
            aria-label={`${t('image.preview')}: ${label}`}
            title={t('image.preview')}
          >
            <IconEnlarge width={18} height={18} />
          </button>
          <button
            type="button"
            className={styles.action}
            onClick={() => onDownload(asset)}
            disabled={isDownloading}
            aria-label={`${t('image.download')}: ${label}`}
            title={t('image.download')}
          >
            {isDownloading ? <Spinner size={16} /> : <IconDownload width={18} height={18} />}
          </button>
        </div>
      </div>
      <p className={styles.caption} title={duplicate?.description ?? asset.altText ?? label}>
        <span className={styles.label}>{label}</span>
        {duplicate && <span className="visually-hidden">{duplicate.description}</span>}
        {dimensions && (
          <span className={styles.resolution}>
            {t('image.resolution', { width: String(dimensions.width), height: String(dimensions.height) })}
          </span>
        )}
      </p>
    </li>
  );
}
