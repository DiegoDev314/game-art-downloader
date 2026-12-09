import {useCallback, useEffect, useId, useMemo, useRef, useState} from 'react';
import {useServices} from '../../app/useServices.ts';
import type {ExtractionResult, LanguageSearchRequest, OlderArtDateRange, PageSnapshot, RelatedProgress} from '../../core/domain/ExtractionResult.ts';
import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {DuplicateInfo} from '../../core/services/ImageAnalysisService.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {classNames} from '../../shared/ui/classNames.ts';
import {IconHistory} from '../../shared/ui/icons.tsx';
import {Spinner} from '../../shared/ui/Spinner.tsx';
import {StableLabel} from '../../shared/ui/StableLabel.tsx';
import {ExportBar} from '../export/ExportBar.tsx';
import {useNotifications} from '../notifications/useNotifications.ts';
import {usePreferences} from '../preferences/preferencesContext.ts';
import {buildShareUrl} from '../search/shareLink.ts';
import {
	initialLanguagesState,
	initialOlderArtState,
	type LanguagesState,
	type OlderArtState,
	olderArtStores,
	storesToSearchAutomatically,
	storesWithoutOlderArt,
} from '../search/searchReducer.ts';
import {useAssetLabels} from './assetLabels.ts';
import {CategorySection} from './CategorySection.tsx';
import {useDuplicateTexts} from './duplicateTexts.ts';
import {createImageGrouper} from './grouping.ts';
import {ImagePreviewDialog} from './ImagePreviewDialog.tsx';
import {hasStoresToSearch, missingImageTypes} from './imageTypes.ts';
import {LanguageSearchPanel} from './LanguageSearchPanel.tsx';
import {pageStoreOf, withoutHiddenStores} from './localeLabels.ts';
import {OlderArtPanel} from './OlderArtPanel.tsx';
import {relationOf as findRelation} from './relations.ts';
import {ResultsToolbar} from './ResultsToolbar.tsx';
import styles from './ResultsView.module.css';
import {INDEX_MIN_SECTIONS, SectionIndex} from './SectionIndex.tsx';
import {buildSections, type GallerySection, sectionDomId, sectionKeyOf} from './sections.ts';
import {useSelection} from './selection.ts';
import {useCopyLink} from './useCopyLink.ts';
import {useImageAnalysis} from './useImageAnalysis.ts';
import {useSingleDownload} from './useSingleDownload.ts';
import {useMediaQuery} from '../../shared/ui/useMediaQuery.ts';
import {withViewTransition} from '../../shared/ui/viewTransition.ts';

const NO_DUPLICATES: ReadonlyMap<string, DuplicateInfo> = new Map();
const NO_OVERRIDES: ReadonlyMap<string, boolean> = new Map();
/** Screens wide enough to dock the index beside the gallery (same value as the CSS). */
const WIDE_SCREEN_QUERY = '(min-width: 64rem)';

/** Props of {@link ResultsView}. */
export interface ResultsViewProps {
	readonly result: ExtractionResult;
	/** Progress of the search for add-ons while `result` is still partial. */
	readonly related?: RelatedProgress | null;
	/** Stops the search for add-ons, keeping the images already found. */
	readonly onStopRelated?: () => void;
	/** State of the search in the stores of other languages. */
	readonly languages?: LanguagesState;
	/** Searches the art in the stores of other languages that the user picked. */
	readonly onSearchLanguages?: (request: LanguageSearchRequest) => void;
	/** Ends the search in other languages early, keeping what it found. */
	readonly onStopLanguages?: () => void;
	/** Shows or hides the images of stores already searched, without reading them again. */
	readonly onSetLanguagesVisible?: (locales: readonly string[], visible: boolean) => void;
	/** State of the search for older art. */
	readonly older?: OlderArtState;
	/**
	 * Searches older versions of the art, in the store of the page and in the given other stores:
	 * every month, or every day of a range.
	 */
	readonly onSearchOlderArt?: (locales: readonly string[], range?: OlderArtDateRange) => void;
	/** Ends the search for older art early, keeping what it found. */
	readonly onStopOlderArt?: () => void;
}

/**
 * Everything shown after a successful search: the game heading, the toolbar, one section per
 * category of the game and one per add-on (DLC), an index when there are many sections, the
 * preview dialog and the export bar. It owns the selection and the view state of the result;
 * the defaults of that state come from the user preferences.
 *
 * Copies of the same picture are hidden once the background analysis has found them. Each section can show its own copies again; the heading can show or hide
 * all of them at once. Copies start excluded from the ZIP.
 */
export function ResultsView({
	result,
	related = null,
	onStopRelated,
	languages = initialLanguagesState,
	onSearchLanguages,
	onStopLanguages,
	onSetLanguagesVisible,
	older = initialOlderArtState,
	onSearchOlderArt,
	onStopOlderArt,
}: ResultsViewProps) {
	const {t, intl} = useTranslation();
	const {analysis: analysisService, clipboard} = useServices();
	const {notify} = useNotifications();
	const {preferences, updatePreferences} = usePreferences();
	const isWideScreen = useMediaQuery(WIDE_SCREEN_QUERY);
	const [isIndexOpenHere, setIsIndexOpenHere] = useState(false);
	// The images of the stores the user hid are left out before the analysis: a hidden image must
	// not hide its copies from other stores.
	const hiddenStores = useMemo(() => new Set(languages.hidden), [languages.hidden]);
	const pageLocale = result.languageSearch?.pageLocale ?? null;
	// The images of the page belong to the store of the link, which the user can hide too.
	const visibleAssets = useMemo(() => withoutHiddenStores(result.assets, hiddenStores, pageLocale), [hiddenStores, result.assets, pageLocale]);
	// With the images of other stores, the images of the page itself show the store of the link.
	const pageStore = useMemo(() => pageStoreOf(visibleAssets, pageLocale), [visibleAssets, pageLocale]);
	const analysis = useImageAnalysis(visibleAssets, pageLocale);
	const {deduplication, inspections, held} = analysis;
	const duplicates = deduplication?.duplicates ?? NO_DUPLICATES;
	// The images added after an analysis ended show once their copies are known.
	const shownAssets = useMemo(() => (held.size > 0 ? visibleAssets.filter(({id}) => !held.has(id)) : visibleAssets), [held, visibleAssets]);

	// View state: each section follows the preference unless the user changed it for this result.
	const [copiesShownByDefault, setCopiesShownByDefault] = useState(preferences.showDuplicates);
	const [copiesOverrides, setCopiesOverrides] = useState(NO_OVERRIDES);
	const [collapseOverrides, setCollapseOverrides] = useState(NO_OVERRIDES);
	const areCopiesShown = useCallback(
		(sectionKey: string) => copiesOverrides.get(sectionKey) ?? copiesShownByDefault,
		[copiesOverrides, copiesShownByDefault],
	);
	const isCollapsed = useCallback(
		(section: Pick<GallerySection, 'key' | 'addOn'>) => collapseOverrides.get(section.key) ?? (section.addOn ? preferences.collapseAddOns : false),
		[collapseOverrides, preferences.collapseAddOns],
	);

	// Groups inside each section: the arrangement sorts by group, so the file names follow the
	// order on screen, and each section splits its images into runs of one group.
	const groupOf = useMemo(
		() => createImageGrouper(preferences.groupBy, {inspections, assets: shownAssets, pageLocale}),
		[inspections, pageLocale, preferences.groupBy, shownAssets],
	);
	const assets = useMemo(
		() =>
			deduplication
				? analysisService.arrange(shownAssets, inspections, duplicates, (asset) => areCopiesShown(sectionKeyOf(asset)), preferences.sortOrder, groupOf ?? undefined)
				: shownAssets,
		[analysisService, areCopiesShown, deduplication, duplicates, groupOf, inspections, preferences.sortOrder, shownAssets],
	);
	const {short: labels, full: fullLabels} = useAssetLabels(assets);
	const {selected, toggle, setSelected} = useSelection(result.assets, {includeAddOns: preferences.selectAddOns});
	// Copies start excluded, so showing them never adds them to the ZIP by surprise.
	useEffect(() => {
		if (duplicates.size > 0) setSelected([...duplicates.keys()], false);
	}, [duplicates, setSelected]);

	const singleDownload = useSingleDownload(result.title);
	const {copiedId, copy} = useCopyLink();
	const {describe} = useDuplicateTexts();
	const relationOf = useCallback(
		(asset: ImageAsset) =>
			findRelation(asset.id, duplicates, (info, id) => describe(info, fullLabels, inspections, id)),
		[describe, duplicates, fullLabels, inspections],
	);
	const findAsset = useCallback((id: string) => visibleAssets.find((asset) => asset.id === id), [visibleAssets]);

	// The preview follows an image, not a position: the list changes when duplicates are hidden.
	const [previewId, setPreviewId] = useState<string | null>(null);
	const previewIndex = previewId === null ? -1 : assets.findIndex(({id}) => id === previewId);
	const onPreviewIndexChange = useCallback(
		(index: number | null) => setPreviewId(index === null ? null : (assets[index]?.id ?? null)),
		[assets],
	);

	const sections = useMemo(() => buildSections(shownAssets, assets, duplicates), [assets, duplicates, shownAssets]);
	const selectedAssets = useMemo(() => assets.filter(({id}) => selected.has(id)), [assets, selected]);
	const hiddenCount = useMemo(
		() => shownAssets.filter((asset) => duplicates.has(asset.id) && !areCopiesShown(sectionKeyOf(asset))).length,
		[areCopiesShown, duplicates, shownAssets],
	);
	const groupCount = (inGroup: (asset: ImageAsset) => boolean) => {
		const members = assets.filter(inGroup);
		return {selected: members.filter(({id}) => selected.has(id)).length, total: members.length};
	};
	const addOnSections = sections.filter(({addOn}) => addOn);

	// Shift + click: the images between the last one toggled and this one take its new state.
	const lastToggled = useRef<string | null>(null);
	const onToggle = useCallback(
		(asset: ImageAsset, extendRange: boolean) => {
			const anchor = lastToggled.current;
			lastToggled.current = asset.id;
			const reachable = sections.filter((section) => !isCollapsed(section)).flatMap((section) => section.assets);
			const from = anchor === null ? -1 : reachable.findIndex(({id}) => id === anchor);
			const to = reachable.findIndex(({id}) => id === asset.id);
			if (!extendRange || from === -1 || to === -1) {
				toggle(asset.id);
				return;
			}
			const range = reachable.slice(Math.min(from, to), Math.max(from, to) + 1).map(({id}) => id);
			setSelected(range, !selected.has(asset.id));
		},
		[isCollapsed, sections, selected, setSelected, toggle],
	);
	const onPreview = useCallback((asset: ImageAsset) => setPreviewId(asset.id), []);
	const onDownload = useCallback(
		(asset: ImageAsset) => singleDownload.download(asset, fullLabels.get(asset.id) ?? asset.fileStem),
		[singleDownload, fullLabels],
	);
	const onToggleCopies = useCallback(
		(sectionKey: string) =>
			withViewTransition(() => setCopiesOverrides((current) => new Map(current).set(sectionKey, !areCopiesShown(sectionKey)))),
		[areCopiesShown],
	);
	const setAllCopiesShown = (shown: boolean) =>
		withViewTransition(() => {
			setCopiesShownByDefault(shown);
			setCopiesOverrides(NO_OVERRIDES);
		});
	const onToggleCollapsed = useCallback(
		(sectionKey: string) => {
			const section = sections.find(({key}) => key === sectionKey);
			if (section) setCollapseOverrides((current) => new Map(current).set(sectionKey, !isCollapsed(section)));
		},
		[isCollapsed, sections],
	);
	const collapseAddOns = (collapsed: boolean) =>
		setCollapseOverrides((current) => {
			const next = new Map(current);
			for (const {key} of addOnSections) next.set(key, collapsed);
			return next;
		});
	const jumpTo = (sectionKey: string) => {
		// Over the page, the index would hide the section: it gives way.
		if (!isWideScreen) setIsIndexOpenHere(false);
		setCollapseOverrides((current) => new Map(current).set(sectionKey, false));
		// Wait for the section to unfold before scrolling, so the position is right.
		requestAnimationFrame(() => document.getElementById(sectionDomId(sectionKey))?.scrollIntoView({
			behavior: 'smooth',
			block: 'start'
		}));
	};
	const share = () => {
		clipboard
			.writeText(buildShareUrl(result.sourceUrl))
			.then(() => notify({tone: 'success', message: {id: 'notify.linkShared'}}))
			.catch(() => notify({tone: 'error', message: {id: 'notify.copyFailed'}}));
	};

	/**
	 * A full date (8 figures or more) names a capture; a year or a month only asks the archive for
	 * the closest capture, so the text says so and shows no more precision than the user gave.
	 */
	const describeSnapshot = ({timestamp, capturedAt}: PageSnapshot) => {
		if (!capturedAt) return t('results.snapshotNear', {date: timestamp});
		const date = new Date(capturedAt);
		if (timestamp.length >= 8) return t('results.snapshot', {
			date: intl.formatDate(date, {
				dateStyle: 'long',
				timeZone: 'UTC'
			})
		});
		const options: Intl.DateTimeFormatOptions = timestamp.length >= 6 ? {
			year: 'numeric',
			month: 'long',
			timeZone: 'UTC'
		} : {year: 'numeric', timeZone: 'UTC'};
		return t('results.snapshotNear', {date: intl.formatDate(date, options)});
	};

	const addOnNotice = result.notices.find(({code}) => code === 'addOnsNotListed');

	// Kinds of game art that this page lacks: other regional stores often have them. Once every
	// store was searched, there is nowhere else to look, so the notice goes away.
	const expectedTypes = result.languageSearch?.expectedImageTypes;
	const missingTypes = useMemo(() => missingImageTypes(visibleAssets, expectedTypes), [visibleAssets, expectedTypes]);
	const hasUnsearchedStores = hasStoresToSearch(result.languageSearch, languages.searched);
	const showMissingTypes = Boolean(result.languageSearch && onSearchLanguages) && result.isComplete && !languages.running && !older.isRunning
		&& hasUnsearchedStores && missingTypes.length > 0;
	// Older art is searched in every store shown: the store of the link and the stores of other
	// languages searched and not hidden. A store shown after a search of older art gets its older
	// art too, without asking again (once: a store that the archive did not finish waits for the user).
	const isOlderArtByStore = Boolean(result.olderArtSearch?.perStore);
	const olderStores = useMemo(() => (isOlderArtByStore ? olderArtStores(languages, pageLocale) : []), [isOlderArtByStore, languages, pageLocale]);
	const automaticOlderStores = useMemo(() => storesToSearchAutomatically(olderStores, older), [older, olderStores]);
	useEffect(() => {
		if (automaticOlderStores.length > 0 && result.isComplete && !languages.running) onSearchOlderArt?.(automaticOlderStores);
	}, [automaticOlderStores, languages.running, onSearchOlderArt, result.isComplete]);
	const languagePanelId = useId();
	const [isLanguagePanelOpen, setIsLanguagePanelOpen] = useState(false);
	const openLanguagePanel = () => {
		setIsLanguagePanelOpen(true);
		requestAnimationFrame(() => document.getElementById(languagePanelId)?.scrollIntoView({behavior: 'smooth', block: 'start'}));
	};
	const showIndex = sections.length >= INDEX_MIN_SECTIONS;
	// Wide screens dock the index beside the gallery and remember whether it is open; narrow ones
	// show it over the page, so it starts folded and its state is not a preference.
	const isIndexOpen = isWideScreen ? preferences.showIndex : isIndexOpenHere;
	const isIndexDocked = showIndex && isIndexOpen && isWideScreen;
	const toggleIndex = () => (isWideScreen ? updatePreferences({showIndex: !preferences.showIndex}) : setIsIndexOpenHere((open) => !open));

	return (
		<div className={styles.results}>
			<header className={styles.header}>
				<h2 className={styles.title}>{result.title ?? t('results.untitled')}</h2>
				<p className={styles.meta}>
					<span>{t('results.count', {count: assets.length})}</span>
					{analysis.isRunning && (
						<span role="status">{t('results.analyzing', {
							done: analysis.inspectedCount,
							total: visibleAssets.length
						})}</span>
					)}
					{duplicates.size > 0 && (
						<span className={styles.duplicates}>
              <StableLabel
				  text={hiddenCount > 0 ? t('results.duplicatesHidden', {count: hiddenCount}) : t('results.duplicatesShown', {count: duplicates.size})}
				  variants={[t('results.duplicatesHidden', {count: duplicates.size}), t('results.duplicatesShown', {count: duplicates.size})]}
			  />
              <button type="button" className={styles.linkButton} onClick={() => setAllCopiesShown(hiddenCount > 0)}>
                <StableLabel
					text={hiddenCount > 0 ? t('results.showDuplicates') : t('results.hideDuplicates')}
					variants={[t('results.showDuplicates'), t('results.hideDuplicates')]}
				/>
              </button>
            </span>
					)}
					<span>{t('results.source', {provider: result.providerName})}</span>
					<a href={result.sourceUrl} target="_blank" rel="noreferrer noopener">
						{result.snapshot ? t('results.openSnapshot') : t('results.openPage')}
					</a>
				</p>
				{result.snapshot && (
					<p className={styles.snapshot}>
						<IconHistory width={16} height={16}/>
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
						<Spinner size={16}/>
						<span>
              {related && related.total > 0
				  ? t('results.addOnsLoading', {done: related.done, total: related.total})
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
				{result.notices.some(({code}) => code === 'storeBlocked') && (
					<p className={classNames(styles.notice, styles.warning)}>{t('results.storeBlocked')}</p>
				)}
				{showMissingTypes && (
					<div className={classNames(styles.notice, styles.missing)}>
						<p>
							{t('results.missingTypes', {
								types: intl.formatList(
									missingTypes.map(({category, variant}) => (variant ? t(`variant.${variant}`) : t(`category.${category}`))),
									{type: 'conjunction'},
								),
							})}
						</p>
						{!isLanguagePanelOpen && (
							<Button size="sm" onClick={openLanguagePanel}>
								{t('results.missingTypesSearch')}
							</Button>
						)}
					</div>
				)}
				{result.languageSearch && onSearchLanguages && (
					<LanguageSearchPanel
						id={languagePanelId}
						isOpen={isLanguagePanelOpen}
						onOpenChange={setIsLanguagePanelOpen}
						search={result.languageSearch}
						state={languages}
						progress={languages.running ? related : null}
						canSearch={result.isComplete && !older.isRunning}
						siteName={result.providerName}
						onSearch={onSearchLanguages}
						onStop={onStopLanguages ?? (() => undefined)}
						onSetVisible={(locales, visible) => withViewTransition(() => onSetLanguagesVisible?.(locales, visible))}
					/>
				)}
				{result.olderArtSearch && onSearchOlderArt && (
					<OlderArtPanel
						state={older}
						progress={older.isRunning ? related : null}
						canSearch={result.isComplete && !languages.running}
						stores={isOlderArtByStore ? [...(pageLocale ? [pageLocale] : []), ...olderStores] : null}
						pendingStores={isOlderArtByStore ? storesWithoutOlderArt(olderStores, older).length : 0}
						onSearch={() => onSearchOlderArt(olderStores)}
						{...(result.olderArtSearch.byDate ? {onSearchRange: (range: OlderArtDateRange) => onSearchOlderArt(olderStores, range)} : {})}
						onStop={onStopOlderArt ?? (() => undefined)}
					/>
				)}
			</header>

			<ResultsToolbar
				sortOrder={preferences.sortOrder}
				onSortOrderChange={(sortOrder) => withViewTransition(() => updatePreferences({sortOrder}))}
				groupBy={preferences.groupBy}
				onGroupByChange={(groupBy) => withViewTransition(() => updatePreferences({groupBy}))}
				game={groupCount((asset) => !asset.addOn)}
				addOns={addOnSections.length > 0 ? groupCount((asset) => Boolean(asset.addOn)) : null}
				onSelectGroup={(group, value) => setSelected(assets.filter((asset) => Boolean(asset.addOn) === (group === 'addOns')).map(({id}) => id), value)}
				areAddOnsCollapsed={addOnSections.length > 0 ? addOnSections.every((section) => isCollapsed(section)) : null}
				onCollapseAddOns={collapseAddOns}
				onShare={share}
			/>

			<div className={isIndexDocked ? styles.bodyWithIndex : styles.body}>
				{showIndex && (
					<div className={isIndexDocked ? styles.indexColumn : undefined}>
						<SectionIndex
							sections={sections}
							selected={selected}
							isOpen={isIndexOpen}
							placement={isWideScreen ? 'docked' : 'floating'}
							onToggleOpen={toggleIndex}
							onJump={jumpTo}
						/>
					</div>
				)}
				<div className={styles.sections}>
					{sections.map((section) => (
						<CategorySection
							key={section.key}
							section={section}
							isCollapsed={isCollapsed(section)}
							onToggleCollapsed={onToggleCollapsed}
							areCopiesShown={areCopiesShown(section.key)}
							onToggleCopies={onToggleCopies}
							labels={labels}
							inspections={inspections}
							duplicates={duplicates}
							relationOf={relationOf}
							selected={selected}
							downloading={singleDownload.pending}
							onToggle={onToggle}
							onSetSelected={setSelected}
							onPreview={onPreview}
							onDownload={onDownload}
							pageStore={pageStore}
							groupOf={groupOf}
						/>
					))}
				</div>
			</div>

			<ExportBar assets={selectedAssets} total={assets.length} title={result.title} sourceUrl={result.sourceUrl}/>

			<ImagePreviewDialog
				assets={assets}
				index={previewIndex === -1 ? null : previewIndex}
				labels={fullLabels}
				inspections={inspections}
				relationOf={relationOf}
				findAsset={findAsset}
				isSelected={(asset) => selected.has(asset.id)}
				isDownloading={(asset) => singleDownload.pending.has(asset.id)}
				copiedId={copiedId}
				onIndexChange={onPreviewIndexChange}
				onToggle={(asset) => toggle(asset.id)}
				onDownload={onDownload}
				onCopyLink={copy}
			/>
		</div>
	);
}
