import { useCallback, useMemo, useState } from 'react';
import type { ExtractionResult } from '../../core/domain/ExtractionResult.ts';
import { IMAGE_CATEGORIES, type ImageAsset } from '../../core/domain/ImageAsset.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { ExportBar } from '../export/ExportBar.tsx';
import { useAssetLabels } from './assetLabels.ts';
import { CategorySection } from './CategorySection.tsx';
import { ImagePreviewDialog } from './ImagePreviewDialog.tsx';
import styles from './ResultsView.module.css';
import { useSelection } from './selection.ts';
import { useCopyLink } from './useCopyLink.ts';
import { useSingleDownload } from './useSingleDownload.ts';

/** Props of {@link ResultsView}. */
export interface ResultsViewProps {
  readonly result: ExtractionResult;
}

/**
 * Everything shown after a successful search: the game heading, one section per category,
 * the preview dialog and the export bar. It owns the selection of the current result.
 */
export function ResultsView({ result }: ResultsViewProps) {
  const { t } = useTranslation();
  const { assets } = result;
  const labels = useAssetLabels(assets);
  const { selected, toggle, setSelected } = useSelection(assets);
  const singleDownload = useSingleDownload(result.title);
  const { copiedId, copy } = useCopyLink();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const sections = useMemo(
    () =>
      IMAGE_CATEGORIES.map((category) => ({ category, assets: assets.filter((asset) => asset.category === category) })).filter(
        (section) => section.assets.length > 0,
      ),
    [assets],
  );
  const selectedAssets = useMemo(() => assets.filter(({ id }) => selected.has(id)), [assets, selected]);

  const onToggle = useCallback((asset: ImageAsset) => toggle(asset.id), [toggle]);
  const onPreview = useCallback((asset: ImageAsset) => setPreviewIndex(assets.indexOf(asset)), [assets]);
  const onDownload = useCallback(
    (asset: ImageAsset) => singleDownload.download(asset, labels.get(asset.id) ?? asset.fileStem),
    [singleDownload, labels],
  );

  return (
    <div className={styles.results}>
      <header className={styles.header}>
        <h2 className={styles.title}>{result.title ?? t('results.untitled')}</h2>
        <p className={styles.meta}>
          <span>{t('results.count', { count: assets.length })}</span>
          <span>{t('results.source', { provider: result.providerName })}</span>
          <a href={result.sourceUrl} target="_blank" rel="noreferrer noopener">
            {t('results.openPage')}
          </a>
        </p>
      </header>

      <div className={styles.sections}>
        {sections.map((section) => (
          <CategorySection
            key={section.category}
            category={section.category}
            assets={section.assets}
            labels={labels}
            selected={selected}
            downloading={singleDownload.pending}
            onToggle={onToggle}
            onSetSelected={setSelected}
            onPreview={onPreview}
            onDownload={onDownload}
          />
        ))}
      </div>

      <ExportBar
        assets={selectedAssets}
        total={assets.length}
        title={result.title}
        sourceUrl={result.sourceUrl}
      />

      <ImagePreviewDialog
        assets={assets}
        index={previewIndex}
        labels={labels}
        isSelected={(asset) => selected.has(asset.id)}
        isDownloading={(asset) => singleDownload.pending.has(asset.id)}
        copiedId={copiedId}
        onIndexChange={setPreviewIndex}
        onToggle={onToggle}
        onDownload={onDownload}
        onCopyLink={copy}
      />
    </div>
  );
}
