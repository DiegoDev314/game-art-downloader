import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServices } from '../../app/useServices.ts';
import type { ExtractionResult, PageSnapshot } from '../../core/domain/ExtractionResult.ts';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { RelatedProgress } from '../../core/ports/ImageProvider.ts';
import type { DuplicateInfo } from '../../core/services/ImageAnalysisService.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { IconHistory } from '../../shared/ui/icons.tsx';
import { Spinner } from '../../shared/ui/Spinner.tsx';
import { ExportBar } from '../export/ExportBar.tsx';
import { useAssetLabels } from './assetLabels.ts';
import { CategorySection } from './CategorySection.tsx';
import { useDuplicateTexts } from './duplicateTexts.ts';
import { ImagePreviewDialog } from './ImagePreviewDialog.tsx';
import styles from './ResultsView.module.css';
import { buildSections, sectionKeyOf } from './sections.ts';
import { useSelection } from './selection.ts';
import { useCopyLink } from './useCopyLink.ts';
import { useImageAnalysis } from './useImageAnalysis.ts';
import { useSingleDownload } from './useSingleDownload.ts';

const NO_DUPLICATES: ReadonlyMap<string, DuplicateInfo> = new Map();
const NO_SECTIONS: ReadonlySet<string> = new Set();

/** Props of {@link ResultsView}. */
export interface ResultsViewProps {
  readonly result: ExtractionResult;
  /** Progress of the search for add-ons while `result` is still partial. */
  readonly related?: RelatedProgress | null;
  /** Stops the search for add-ons, keeping the images already found. */
  readonly onStopRelated?: () => void;
}

/**
 * Everything shown after a successful search: the game heading, one section per category of the
 * game and one per add-on (DLC), the preview dialog and the export bar. It owns the selection of
 * the current result.
 *
 * Copies of the same picture are hidden once the background analysis has found them. Each
 * section can show its own copies again; the heading can show or hide all of them at once.
 * Copies start excluded from the ZIP.
 */
export function ResultsView({ result, related = null, onStopRelated }: ResultsViewProps) {
  const { t, intl } = useTranslation();
  const { analysis: analysisService } = useServices();
  const analysis = useImageAnalysis(result.assets);
  const { deduplication, inspections } = analysis;
  const duplicates = deduplication?.duplicates ?? NO_DUPLICATES;
  // Sections (see `sectionKeyOf`) whose copies are visible.
  const [shownSections, setShownSections] = useState<ReadonlySet<string>>(NO_SECTIONS);
  const assets = useMemo(
    () =>
      deduplication
        ? analysisService.arrange(result.assets, inspections, duplicates, (asset) => shownSections.has(sectionKeyOf(asset)))
        : result.assets,
    [analysisService, deduplication, duplicates, inspections, result.assets, shownSections],
  );
  const { short: labels, full: fullLabels } = useAssetLabels(assets);
  const { selected, toggle, setSelected } = useSelection(result.assets);
  // Copies start excluded, so showing them never adds them to the ZIP by surprise.
  useEffect(() => {
    if (duplicates.size > 0) setSelected([...duplicates.keys()], false);
  }, [duplicates, setSelected]);
  const singleDownload = useSingleDownload(result.title);
  const { copiedId, copy } = useCopyLink();
  const { describe } = useDuplicateTexts();
  const describeDuplicate = useCallback(
    (asset: ImageAsset) => {
      const info = duplicates.get(asset.id);
      return info && { reason: info.reason, description: describe(info, fullLabels, inspections, asset.id) };
    },
    [describe, duplicates, fullLabels, inspections],
  );
  // The preview follows an image, not a position: the list changes when duplicates are hidden.
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewIndex = previewId === null ? -1 : assets.findIndex(({ id }) => id === previewId);
  const onPreviewIndexChange = useCallback(
    (index: number | null) => setPreviewId(index === null ? null : (assets[index]?.id ?? null)),
    [assets],
  );

  const sections = useMemo(() => buildSections(result.assets, assets, duplicates), [assets, duplicates, result.assets]);
  const selectedAssets = useMemo(() => assets.filter(({ id }) => selected.has(id)), [assets, selected]);
  const hiddenCount = useMemo(
    () => result.assets.filter((asset) => duplicates.has(asset.id) && !shownSections.has(sectionKeyOf(asset))).length,
    [duplicates, result.assets, shownSections],
  );

  const onToggle = useCallback((asset: ImageAsset) => toggle(asset.id), [toggle]);
  const onPreview = useCallback((asset: ImageAsset) => setPreviewId(asset.id), []);
  const onDownload = useCallback(
    (asset: ImageAsset) => singleDownload.download(asset, fullLabels.get(asset.id) ?? asset.fileStem),
    [singleDownload, fullLabels],
  );
  const onToggleCopies = useCallback((sectionKey: string) => {
    setShownSections((current) => {
      const next = new Set(current);
      if (!next.delete(sectionKey)) next.add(sectionKey);
      return next;
    });
  }, []);
  const setAllCopiesShown = (shown: boolean) =>
    setShownSections(shown ? new Set(sections.filter(({ copies }) => copies.length > 0).map(({ key }) => key)) : NO_SECTIONS);

  /**
   * A full date (8 figures or more) names a capture; a year or a month only asks the archive for
   * the closest capture, so the text says so and shows no more precision than the user gave.
   */
  const describeSnapshot = ({ timestamp, capturedAt }: PageSnapshot) => {
    if (!capturedAt) return t('results.snapshotNear', { date: timestamp });
    const date = new Date(capturedAt);
    if (timestamp.length >= 8) return t('results.snapshot', { date: intl.formatDate(date, { dateStyle: 'long', timeZone: 'UTC' }) });
    const options: Intl.DateTimeFormatOptions = timestamp.length >= 6 ? { year: 'numeric', month: 'long', timeZone: 'UTC' } : { year: 'numeric', timeZone: 'UTC' };
    return t('results.snapshotNear', { date: intl.formatDate(date, options) });
  };

  const addOnNotice = result.notices.find(({ code }) => code === 'addOnsNotListed');

  return (
    <div className={styles.results}>
      <header className={styles.header}>
        <h2 className={styles.title}>{result.title ?? t('results.untitled')}</h2>
        <p className={styles.meta}>
          <span>{t('results.count', { count: assets.length })}</span>
          {analysis.isRunning && (
            <span role="status">{t('results.analyzing', { done: analysis.inspectedCount, total: result.assets.length })}</span>
          )}
          {duplicates.size > 0 && (
            <span className={styles.duplicates}>
              {hiddenCount > 0
                ? t('results.duplicatesHidden', { count: hiddenCount })
                : t('results.duplicatesShown', { count: duplicates.size })}
              <button type="button" className={styles.linkButton} onClick={() => setAllCopiesShown(hiddenCount > 0)}>
                {hiddenCount > 0 ? t('results.showDuplicates') : t('results.hideDuplicates')}
              </button>
            </span>
          )}
          <span>{t('results.source', { provider: result.providerName })}</span>
          <a href={result.sourceUrl} target="_blank" rel="noreferrer noopener">
            {result.snapshot ? t('results.openSnapshot') : t('results.openPage')}
          </a>
        </p>
        {result.snapshot && (
          <p className={styles.snapshot}>
            <IconHistory width={16} height={16} />
            <span>
              {describeSnapshot(result.snapshot)}
            </span>
            <a href={result.snapshot.originalUrl} target="_blank" rel="noreferrer noopener">
              {t('results.openCurrentPage')}
            </a>
          </p>
        )}
        {!result.isComplete && (
          <p className={styles.related} role="status">
            <Spinner size={16} />
            <span>
              {related && related.total > 0
                ? t('results.addOnsLoading', { done: related.done, total: related.total })
                : t('results.addOnsSearching')}
            </span>
            {onStopRelated && (
              <Button variant="ghost" size="sm" onClick={onStopRelated}>
                {t('results.addOnsStop')}
              </Button>
            )}
          </p>
        )}
        {result.isComplete && addOnNotice && (
          <p className={styles.notice}>
            {t('results.addOnsNotListed')}{' '}
            {addOnNotice.alternativeUrl && (
              <a href={addOnNotice.alternativeUrl} target="_blank" rel="noreferrer noopener">
                {t('results.addOnsSearchElsewhere')}
              </a>
            )}
          </p>
        )}
      </header>

      <div className={styles.sections}>
        {sections.map((section) => (
          <CategorySection
            key={section.key}
            section={section}
            areCopiesShown={shownSections.has(section.key)}
            onToggleCopies={onToggleCopies}
            labels={labels}
            fullLabels={fullLabels}
            inspections={inspections}
            duplicates={duplicates}
            selected={selected}
            downloading={singleDownload.pending}
            onToggle={onToggle}
            onSetSelected={setSelected}
            onPreview={onPreview}
            onDownload={onDownload}
          />
        ))}
      </div>

      <ExportBar assets={selectedAssets} total={assets.length} title={result.title} sourceUrl={result.sourceUrl} />

      <ImagePreviewDialog
        assets={assets}
        index={previewIndex === -1 ? null : previewIndex}
        labels={fullLabels}
        inspections={inspections}
        describeDuplicate={describeDuplicate}
        isSelected={(asset) => selected.has(asset.id)}
        isDownloading={(asset) => singleDownload.pending.has(asset.id)}
        copiedId={copiedId}
        onIndexChange={onPreviewIndexChange}
        onToggle={onToggle}
        onDownload={onDownload}
        onCopyLink={copy}
      />
    </div>
  );
}
