import {useId} from 'react';
import type {RelatedProgress} from '../../core/domain/ExtractionResult.ts';
import {describeError} from '../../i18n/describeError.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {classNames} from '../../shared/ui/classNames.ts';
import {IconHistory} from '../../shared/ui/icons.tsx';
import {Spinner} from '../../shared/ui/Spinner.tsx';
import type {OlderArtState} from '../search/searchReducer.ts';
// Same look as the panel of other regions, right above it.
import styles from './LanguageSearchPanel.module.css';

/** Props of {@link OlderArtPanel}. */
export interface OlderArtPanelProps {
	readonly state: OlderArtState;
	/** Progress of the running search, if any. */
	readonly progress: RelatedProgress | null;
	/** `false` while the result is still loading or another search runs. */
	readonly canSearch: boolean;
	readonly onSearch: () => void;
	/** Ends the running search early, keeping what it found. */
	readonly onStop: () => void;
}

/**
 * Lets the user search older versions of the art (opt-in): seasonal art of past events and
 * files that the store has replaced since, as the Internet Archive kept them. Nothing is
 * requested until the user asks, because the archive is slow and limits its clients. The
 * images found are labelled with their version in the gallery.
 */
export function OlderArtPanel({state, progress, canSearch, onSearch, onStop}: OlderArtPanelProps) {
	const {t, translate} = useTranslation();
	const panelId = useId();
	const showStatus = state.isRunning || state.blocked || state.error || state.added !== null;

	return (
		<section className={styles.panel} aria-labelledby={`${panelId}-title`}>
			<div className={styles.summary}>
				<IconHistory className={styles.globe} width={18} height={18}/>
				<div className={styles.summaryText}>
					<h3 id={`${panelId}-title`} className={styles.title}>{t('older.title')}</h3>
					<p className={styles.lead}>{t('older.lead')}</p>
				</div>
				{!state.searched && !state.isRunning && (
					<Button size="sm" variant="secondary" disabled={!canSearch} onClick={onSearch}>
						{t('older.search')}
					</Button>
				)}
			</div>

			{showStatus && (
				<p className={classNames(styles.status, state.blocked && styles.warning, state.error && styles.error)} role="status">
					{state.isRunning && <Spinner size={16}/>}
					<span>
						{state.isRunning && t('older.loading', {done: progress?.done ?? 0, total: progress?.total ?? 0})}
						{!state.isRunning && state.blocked && t('older.blocked')}
						{!state.isRunning && state.error && t('older.failed', {reason: translate(describeError(state.error))})}
						{!state.isRunning && !state.blocked && !state.error && state.added !== null && t('older.found', {count: state.added})}
					</span>
					{state.isRunning && (
						<Button variant="ghost" size="sm" onClick={onStop}>
							{t('older.stop')}
						</Button>
					)}
				</p>
			)}
		</section>
	);
}
