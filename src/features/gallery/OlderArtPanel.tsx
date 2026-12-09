import {type FormEvent, useId, useState} from 'react';
import type {OlderArtDateRange, RelatedProgress} from '../../core/domain/ExtractionResult.ts';
import {describeError} from '../../i18n/describeError.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {classNames} from '../../shared/ui/classNames.ts';
import {Collapsible} from '../../shared/ui/Collapsible.tsx';
import {IconChevronDown, IconHistory} from '../../shared/ui/icons.tsx';
import {Spinner} from '../../shared/ui/Spinner.tsx';
import type {OlderArtState} from '../search/searchReducer.ts';
import {localeBadgeText} from './localeLabels.ts';
// Same look as the panel of other regions, right above it.
import styles from './LanguageSearchPanel.module.css';
import rangeStyles from './OlderArtPanel.module.css';

/** Props of {@link OlderArtPanel}. */
export interface OlderArtPanelProps {
	readonly state: OlderArtState;
	/** Progress of the running search, if any. */
	readonly progress: RelatedProgress | null;
	/** `false` while the result is still loading or another search runs. */
	readonly canSearch: boolean;
	/**
	 * For a search by store: the stores whose older art is searched (the store of the link and the
	 * other stores shown). `null` when one search covers every language.
	 */
	readonly stores: readonly string[] | null;
	/** Stores shown whose older art is not read in full yet (see `storesWithoutOlderArt`). */
	readonly pendingStores: number;
	readonly onSearch: () => void;
	/**
	 * Reads every day of a range instead of one page per month. Absent when the search finds every
	 * version at once (Steam).
	 */
	readonly onSearchRange?: (range: OlderArtDateRange) => void;
	/** Ends the running search early, keeping what it found. */
	readonly onStop: () => void;
	/** Today, for the tests; the range ends today by default. */
	readonly today?: Date;
}

/** Days that the range covers when the user opens it: the last months, where art was replaced last. */
const DEFAULT_RANGE_MONTHS = 3;
/** The Wayback Machine has nothing older. */
const FIRST_ARCHIVE_DAY = '1996-01-01';

/** Two digits of a date. */
function pad(value: number): string {
	return String(value).padStart(2, '0');
}

/** A local day as `YYYY-MM-DD`, the value of a date input. */
function dayOf(date: Date): string {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The default range: the last months up to today. */
function defaultRange(today: Date): OlderArtDateRange {
	const from = new Date(today);
	from.setMonth(from.getMonth() - DEFAULT_RANGE_MONTHS);
	return {from: dayOf(from), to: dayOf(today)};
}

/**
 * Lets the user search older versions of the art (opt-in): seasonal art of past events and
 * files that the store has replaced since, as the Internet Archive kept them. Nothing is
 * requested until the user asks, because the archive is slow and limits its clients. The
 * images appear in the gallery as they are found, labelled with their version. When the archive
 * does not answer for part of the art, the panel says so and offers to search what is missing.
 *
 * Where the search reads archived pages (one per month, the most recent first), the user can also
 * read every day of a range: art that lasted less than a month between two of those pages.
 */
export function OlderArtPanel({state, progress, canSearch, stores, pendingStores, onSearch, onSearchRange, onStop, today: givenToday}: OlderArtPanelProps) {
	const {t, translate, intl} = useTranslation();
	const panelId = useId();
	// The day the panel was shown: the range cannot end later.
	const [today] = useState(() => givenToday ?? new Date());
	const [isRangeOpen, setRangeOpen] = useState(false);
	const [range, setRange] = useState(() => defaultRange(today));
	// Offered until every store shown was read in full: a store shown later is searched next.
	const canStart = !state.isRunning && (!state.searched || pendingStores > 0);
	const storeCount = stores?.length ?? 0;
	const searchLabel =
		!state.fullSearchStarted
			? storeCount > 1 ? t('older.searchStores', {count: storeCount}) : t('older.search')
			: !state.searched ? t('older.resume') : t('older.searchNewStores', {count: pendingStores});
	const showStatus = state.isRunning || state.blocked || state.error || state.added !== null;
	const warning = state.blocked || state.incomplete;
	const retryIn = state.isRunning ? progress?.retryInSeconds : undefined;
	const maxDay = dayOf(today);
	const isRangeValid = range.from !== '' && range.to !== '' && range.from <= range.to && range.to <= maxDay;
	const formatDay = (day: string) => intl.formatDate(new Date(`${day}T00:00:00Z`), {dateStyle: 'medium', timeZone: 'UTC'});

	const submitRange = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (isRangeValid && canSearch && !state.isRunning) onSearchRange?.(range);
	};

	return (
		<section className={styles.panel} aria-labelledby={`${panelId}-title`}>
			<div className={styles.summary}>
				<IconHistory className={styles.globe} width={18} height={18}/>
				<div className={styles.summaryText}>
					<h3 id={`${panelId}-title`} className={styles.title}>{t('older.title')}</h3>
					<p className={styles.lead}>{t('older.lead')}</p>
					{storeCount > 1 && stores && (
						<p className={styles.lead}>{t('older.stores', {stores: intl.formatList(stores.map(localeBadgeText), {type: 'conjunction'})})}</p>
					)}
				</div>
				<div className={rangeStyles.actions}>
					{onSearchRange && (
						<Button
							size="sm"
							variant="ghost"
							aria-expanded={isRangeOpen}
							aria-controls={`${panelId}-range`}
							onClick={() => setRangeOpen(!isRangeOpen)}
							icon={<IconChevronDown className={classNames(styles.chevron, isRangeOpen && styles.chevronOpen)} width={16} height={16}/>}
						>
							{t('older.range.open')}
						</Button>
					)}
					{canStart && (
						<Button size="sm" variant="secondary" disabled={!canSearch} onClick={onSearch}>
							{searchLabel}
						</Button>
					)}
				</div>
			</div>

			{showStatus && (
				<p className={classNames(styles.status, !state.isRunning && warning && styles.warning, state.error && styles.error)} role="status">
					{state.isRunning && <Spinner size={16}/>}
					<span>
						{state.range && `${t('older.range.read', {from: formatDay(state.range.from), to: formatDay(state.range.to)})} `}
						{state.isRunning && retryIn === undefined && t('older.loading', {done: progress?.done ?? 0, total: progress?.total ?? 0})}
						{state.isRunning && retryIn !== undefined && t('older.retrying', {seconds: retryIn, done: progress?.done ?? 0, total: progress?.total ?? 0})}
						{!state.isRunning && state.blocked && t('older.blocked')}
						{!state.isRunning && state.error && t('older.failed', {reason: translate(describeError(state.error))})}
						{!state.isRunning && !state.blocked && !state.error && state.incomplete
							&& t(state.range ? 'older.range.incomplete' : 'older.incomplete', {count: state.added ?? 0})}
						{!state.isRunning && !state.blocked && !state.error && !state.incomplete && state.added !== null && t('older.found', {count: state.added})}
					</span>
					{state.isRunning && (
						<Button variant="ghost" size="sm" onClick={onStop}>
							{t('older.stop')}
						</Button>
					)}
				</p>
			)}

			{onSearchRange && (
				<Collapsible id={`${panelId}-range`} isOpen={isRangeOpen}>
					<form className={rangeStyles.range} onSubmit={submitRange}>
						<p className={styles.hint}>{t('older.range.hint')}</p>
						<div className={rangeStyles.fields}>
							<label className={rangeStyles.field}>
								<span>{t('older.range.from')}</span>
								<input
									className={rangeStyles.date}
									type="date"
									required
									min={FIRST_ARCHIVE_DAY}
									max={range.to || maxDay}
									value={range.from}
									onChange={(event) => setRange({...range, from: event.target.value})}
								/>
							</label>
							<label className={rangeStyles.field}>
								<span>{t('older.range.to')}</span>
								<input
									className={rangeStyles.date}
									type="date"
									required
									min={range.from || FIRST_ARCHIVE_DAY}
									max={maxDay}
									value={range.to}
									onChange={(event) => setRange({...range, to: event.target.value})}
								/>
							</label>
							<Button type="submit" size="sm" variant="secondary" disabled={!canSearch || state.isRunning || !isRangeValid}>
								{t('older.range.search')}
							</Button>
						</div>
					</form>
				</Collapsible>
			)}
		</section>
	);
}
