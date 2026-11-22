import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { IconDownload } from '../../shared/ui/icons.tsx';
import { ProgressBar } from '../../shared/ui/ProgressBar.tsx';
import { usePreferences } from '../preferences/preferencesContext.ts';
import styles from './ExportBar.module.css';
import { useZipExport } from './useZipExport.ts';

/** Props of {@link ExportBar}. */
export interface ExportBarProps {
  /** Selected assets, in display order. */
  readonly assets: readonly ImageAsset[];
  /** Number of assets in the result. */
  readonly total: number;
  readonly title: string | null;
  readonly sourceUrl: string;
}

const BYTES_PER_MEGABYTE = 1_000_000;

/** Sticky bar with the selection summary and the main action: downloading the ZIP file. */
export function ExportBar({ assets, total, title, sourceUrl }: ExportBarProps) {
  const { t, intl } = useTranslation();
  const { state, start, cancel } = useZipExport();
  // The choice is a preference: it is remembered for the next exports.
  const { preferences, updatePreferences } = usePreferences();
  const { includeSourceList } = preferences;
  const isRunning = state.status === 'running';

  const status = (() => {
    if (state.status !== 'running') return null;
    const { progress } = state;
    const processed = progress.completed + progress.failed;
    const size = intl.formatNumber(progress.bytes / BYTES_PER_MEGABYTE, {
      style: 'unit',
      unit: 'megabyte',
      maximumFractionDigits: 1,
    });
    return progress.phase === 'packing'
      ? { text: t('export.packing'), value: undefined, max: progress.total }
      : { text: t('export.progress', { completed: processed, total: progress.total, size }), value: processed, max: progress.total };
  })();

  return (
    <div className={styles.bar} role="region" aria-label={t('export.download')}>
      <div className={styles.summary}>
        {status ? (
          <>
            <p className={styles.statusText}>{status.text}</p>
            <ProgressBar label={status.text} value={status.value} max={status.max} />
          </>
        ) : (
          <p className={styles.count} aria-live="polite">
            {t('export.summary', { selected: assets.length, total })}
          </p>
        )}
      </div>

      <label className={styles.option}>
        <input
          type="checkbox"
          checked={includeSourceList}
          disabled={isRunning}
          onChange={(event) => updatePreferences({ includeSourceList: event.target.checked })}
        />
        {t('export.includeSources')}
      </label>

      {isRunning ? (
        <Button onClick={cancel}>{t('export.cancel')}</Button>
      ) : (
        <Button
          variant="primary"
          icon={<IconDownload />}
          disabled={assets.length === 0}
          onClick={() => start(assets, { title, sourcePageUrl: sourceUrl, includeSourceList })}
        >
          {t('export.download')}
        </Button>
      )}
    </div>
  );
}
