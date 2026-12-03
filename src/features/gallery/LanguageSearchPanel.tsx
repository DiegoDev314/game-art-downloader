import {type SubmitEvent, useId, useMemo, useState} from 'react';
import type {LanguageSearch, LanguageSearchRequest, RelatedProgress} from '../../core/domain/ExtractionResult.ts';
import {describeError} from '../../i18n/describeError.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {classNames} from '../../shared/ui/classNames.ts';
import {Collapsible} from '../../shared/ui/Collapsible.tsx';
import {IconCheck, IconChevronDown, IconGlobe, IconLink} from '../../shared/ui/icons.tsx';
import {SelectAllCheckbox} from '../../shared/ui/SelectAllCheckbox.tsx';
import {Spinner} from '../../shared/ui/Spinner.tsx';
import {usePreferences} from '../preferences/preferencesContext.ts';
import type {LanguagesState} from '../search/searchReducer.ts';
import styles from './LanguageSearchPanel.module.css';
import {groupStoresByRegion, localeBadgeText, useLocaleNames} from './localeLabels.ts';

/** Role of a store in the list: the store of the page, a store already searched, or one to search. */
type StoreKind = 'page' | 'searched' | 'available';

/** Props of {@link LanguageSearchPanel}. */
export interface LanguageSearchPanelProps {
	/** Stores that can be searched for the game of the result. */
	readonly search: Pick<LanguageSearch, 'locales' | 'pageLocale'>;
	readonly state: LanguagesState;
	/** Progress of the running search, if any. */
	readonly progress: RelatedProgress | null;
	/** `false` while the result itself is still loading. */
	readonly canSearch: boolean;
	/** Name of the site whose stores are searched, e.g. "PlayStation Store". */
	readonly siteName: string;
	readonly onSearch: (request: LanguageSearchRequest) => void;
	/** Ends the running search early, keeping what it found. */
	readonly onStop: () => void;
	/** Shows or hides the images of stores already searched, without reading them again. */
	readonly onSetVisible: (locales: readonly string[], visible: boolean) => void;
	/** Id of the panel, so that other parts of the page can bring it into view. */
	readonly id?: string;
	/** `true` when the list of stores is unfolded. */
	readonly isOpen: boolean;
	readonly onOpenChange: (isOpen: boolean) => void;
}

/**
 * Lets the user search the art of the game in the stores of other regions (opt-in).
 *
 * The same game often has other art in other stores: a translated logo, a localised cover.
 * Every store means more requests to the site, which can block an address that sends too
 * many, so nothing is searched until the user picks the stores. The stores are grouped by
 * region. A new link starts with no store checked: the stores of the last game are not checked
 * again.
 *
 * Each checkbox means "show the art of this store":
 * - the store of the page has a link icon: its art is the result itself, and it can be unchecked
 *   to hide that art (for example to keep only the art of other stores) and checked again;
 * - a store already searched keeps its check mark (✓) and can be unchecked to hide its art, and
 *   checked again to show it, without reading the store again;
 * - any other store is checked to search it with the next search.
 */
export function LanguageSearchPanel({
	search,
	state,
	progress,
	canSearch,
	siteName,
	onSearch,
	onStop,
	onSetVisible,
	id,
	isOpen,
	onOpenChange,
}: LanguageSearchPanelProps) {
	const {t, translate} = useTranslation();
	const {preferences, updatePreferences} = usePreferences();
	const localeNames = useLocaleNames();
	const panelId = useId();
	const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
	const [includeAddOns, setIncludeAddOns] = useState(preferences.languageAddOns);

	const searched = useMemo(() => new Set(state.searched), [state.searched]);
	const hidden = useMemo(() => new Set(state.hidden), [state.hidden]);
	const regions = useMemo(() => {
		const name = (locale: string) => localeNames([locale]);
		return groupStoresByRegion(search.locales).map(({region, locales}) => ({
			region,
			stores: locales.map((locale) => ({locale, name: name(locale)})).toSorted((a, b) => a.name.localeCompare(b.name)),
		}));
	}, [localeNames, search.locales]);
	const kindOf = (locale: string): StoreKind => {
		if (locale === search.pageLocale) return 'page';
		return searched.has(locale) ? 'searched' : 'available';
	};
	const isChecked = (locale: string): boolean => (kindOf(locale) === 'available' ? checked.has(locale) : !hidden.has(locale));
	const pending = search.locales.filter((locale) => kindOf(locale) === 'available' && checked.has(locale));
	const isRunning = state.running !== null;

	/** Checks or unchecks stores: the store of the page or a searched store is shown or hidden, any other is picked or not. */
	const setStoresChecked = (locales: readonly string[], value: boolean) => {
		const shown = locales.filter((locale) => kindOf(locale) !== 'available');
		if (shown.length > 0) onSetVisible(shown, value);
		setStores(locales.filter((locale) => kindOf(locale) === 'available'), value);
	};

	const setStores = (locales: readonly string[], value: boolean) =>
		setChecked((current) => {
			const next = new Set(current);
			for (const locale of locales) {
				if (value) next.add(locale);
				else next.delete(locale);
			}
			return next;
		});
	const submit = (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (pending.length === 0 || !canSearch || isRunning) return;
		updatePreferences({languageAddOns: includeAddOns});
		onSearch({locales: pending, includeAddOns});
	};

	return (
		<section id={id} className={styles.panel} aria-labelledby={`${panelId}-title`}>
			<div className={styles.summary}>
				<IconGlobe className={styles.globe} width={18} height={18}/>
				<div className={styles.summaryText}>
					<h3 id={`${panelId}-title`} className={styles.title}>{t('languages.title')}</h3>
					<p className={styles.lead}>
						{state.searched.length > 0
							? t('languages.searchedSummary', {stores: localeNames(state.searched)})
							: t('languages.lead')}
					</p>
				</div>
				<Button
					size="sm"
					variant={isOpen ? 'ghost' : 'secondary'}
					aria-expanded={isOpen}
					aria-controls={`${panelId}-form`}
					onClick={() => onOpenChange(!isOpen)}
					icon={<IconChevronDown className={classNames(styles.chevron, isOpen && styles.chevronOpen)} width={16} height={16}/>}
				>
					{isOpen ? t('languages.close') : t('languages.open')}
				</Button>
			</div>

			{(isRunning || state.blocked || state.error || state.added !== null) && (
				<p className={classNames(styles.status, state.blocked && styles.warning, state.error && styles.error)} role="status">
					{isRunning && <Spinner size={16}/>}
					<span>
						{isRunning && t('results.languagesLoading', {done: progress?.done ?? 0, total: progress?.total ?? state.running?.length ?? 0})}
						{!isRunning && state.blocked && t('languages.blocked', {site: siteName})}
						{!isRunning && state.error && t('languages.failed', {reason: translate(describeError(state.error))})}
						{!isRunning && !state.blocked && !state.error && state.added !== null && t('languages.found', {count: state.added})}
					</span>
					{isRunning && (
						<Button variant="ghost" size="sm" onClick={onStop}>
							{t('languages.stop')}
						</Button>
					)}
				</p>
			)}

			<Collapsible id={`${panelId}-form`} isOpen={isOpen}>
				<form className={styles.form} onSubmit={submit}>
					<p className={styles.hint}>{t('languages.hint')}</p>
					<div className={styles.regions}>
						{regions.map(({region, stores}) => {
							const choosable = stores.map(({locale}) => locale);
							return (
								<fieldset key={region} className={styles.region} disabled={isRunning}>
									<legend className={styles.regionLegend}>
										<SelectAllCheckbox
											selected={choosable.filter(isChecked).length}
											total={choosable.length}
											label={t('languages.selectRegion', {region: t(`languages.region.${region}`)})}
											onChange={(value) => setStoresChecked(choosable, value)}
										>
											{t(`languages.region.${region}`)}
										</SelectAllCheckbox>
									</legend>
									<ul className={styles.stores}>
										{stores.map(({locale, name}) => {
											const kind = kindOf(locale);
											const note = kind === 'page' ? t('languages.pageStore') : kind === 'searched' ? t('languages.searched') : null;
											return (
												<li key={locale}>
													<label className={classNames(styles.store, kind === 'page' && styles.pageStore)} title={note ?? undefined}>
														<input
															type="checkbox"
															checked={isChecked(locale)}
															onChange={(event) => setStoresChecked([locale], event.currentTarget.checked)}
														/>
														<span className={styles.storeName}>{name}</span>
														<span className={styles.code}>{localeBadgeText(locale)}</span>
														{note && (
															<span className={classNames(styles.done, kind === 'page' && styles.linkStore)}>
																{kind === 'page' ? <IconLink width={13} height={13} strokeWidth={2.5}/> : <IconCheck width={12} height={12} strokeWidth={3}/>}
																<span className="visually-hidden">{note}</span>
															</span>
														)}
													</label>
												</li>
											);
										})}
									</ul>
								</fieldset>
							);
						})}
					</div>
					<div className={styles.actions}>
						<label className={styles.addOns}>
							<input
								type="checkbox"
								checked={includeAddOns}
								disabled={isRunning}
								onChange={(event) => setIncludeAddOns(event.currentTarget.checked)}
							/>
							{t('languages.includeAddOns')}
						</label>
						<Button type="submit" variant="primary" size="sm" disabled={pending.length === 0 || !canSearch || isRunning}>
							{t('languages.search', {count: pending.length})}
						</Button>
					</div>
				</form>
			</Collapsible>
		</section>
	);
}
