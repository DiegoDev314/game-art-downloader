import {type ReactNode, useId} from 'react';
import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {ImageInspection} from '../../core/domain/ImageInspection.ts';
import type {DuplicateInfo} from '../../core/services/ImageAnalysisService.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {Collapsible} from '../../shared/ui/Collapsible.tsx';
import {Fraction} from '../../shared/ui/Fraction.tsx';
import {classNames} from '../../shared/ui/classNames.ts';
import {IconChevronDown, IconOpen} from '../../shared/ui/icons.tsx';
import {SelectAllCheckbox} from '../../shared/ui/SelectAllCheckbox.tsx';
import styles from './CategorySection.module.css';
import {DuplicateIcon} from './DuplicateIcon.tsx';
import {useDuplicateTexts} from './duplicateTexts.ts';
import {type ImageGroup, splitIntoGroups} from './grouping.ts';
import {useGroupLabel} from './groupLabels.ts';
import {ImageTile} from './ImageTile.tsx';
import type {ImageRelation} from './relations.ts';
import {type GallerySection, sectionDomId} from './sections.ts';
import type {Selection} from './selection.ts';

/** Props of {@link CategorySection}. */
export interface CategorySectionProps {
	/** A category of the game or an add-on, with its visible images and its copies. */
	readonly section: GallerySection;
	/** Whether the images of the section are hidden behind its heading. */
	readonly isCollapsed: boolean;
	/** Folds or unfolds the section. */
	readonly onToggleCollapsed: (sectionKey: string) => void;
	/** Whether the copies of the section are currently visible. */
	readonly areCopiesShown: boolean;
	/** Shows or hides the copies of the section. */
	readonly onToggleCopies: (sectionKey: string) => void;
	/** Short labels of the visible images, shown under each tile. */
	readonly labels: ReadonlyMap<string, string>;
	/** Inspections received so far, keyed by asset id. */
	readonly inspections: ReadonlyMap<string, ImageInspection>;
	/** Every copy of the result, keyed by its id. */
	readonly duplicates: ReadonlyMap<string, DuplicateInfo>;
	/** Relation of an image (copy or doubtful case), if any. */
	readonly relationOf: (asset: ImageAsset) => ImageRelation | undefined;
	readonly selected: Selection;
	readonly downloading: ReadonlySet<string>;
	readonly onToggle: (asset: ImageAsset, extendRange: boolean) => void;
	readonly onSetSelected: (ids: readonly string[], selected: boolean) => void;
	readonly onPreview: (asset: ImageAsset) => void;
	readonly onDownload: (asset: ImageAsset) => void;
	/** Store of the link, shown on the images of the page itself (see `pageStoreOf`). */
	readonly pageStore?: string | null;
	/** Group of each image, when the images are grouped (see `createImageGrouper`). */
	readonly groupOf?: ((asset: ImageAsset) => ImageGroup) | null;
}

/**
 * A group of images (a category of the game, or one add-on) that can be folded, with a
 * checkbox that selects the whole group (drawn like the check of each image, with a dash when
 * only some images are selected) and, when the group has copies of other images, a
 * toggle that shows or hides them. The icon of that toggle tells why they are copies, and its
 * label gives the details.
 */
export function CategorySection({
									section,
									isCollapsed,
									onToggleCollapsed,
									areCopiesShown,
									onToggleCopies,
									labels,
									inspections,
									duplicates,
									relationOf,
									selected,
									downloading,
									onToggle,
									onSetSelected,
									onPreview,
									onDownload,
									pageStore = null,
									groupOf = null,
								}: CategorySectionProps) {
	const {t, intl} = useTranslation();
	const {summarize} = useDuplicateTexts();
	const groupLabel = useGroupLabel();
	const headingId = useId();
	const contentId = useId();
	const {assets, copies, addOn} = section;
	const ids = assets.map(({id}) => id);
	const selectedCount = ids.filter((id) => selected.has(id)).length;
	const copyInfos = copies.flatMap(({id}) => duplicates.get(id) ?? []);
	const copiesLabel =
		copyInfos.length > 0 ? t(areCopiesShown ? 'section.duplicates.hide' : 'section.duplicates.show', {reasons: summarize(copyInfos)}) : '';
	const title = addOn ? addOn.name : t(`category.${section.category ?? 'other'}`);
	const groups = groupOf ? splitIntoGroups(assets, groupOf) : null;
	const grid = (members: readonly ImageAsset[]) => (
		<ul className={styles.grid}>
			{members.map((asset) => (
				<ImageTile
					key={asset.id}
					asset={asset}
					label={labels.get(asset.id) ?? asset.fileStem}
					dimensions={inspections.get(asset.id)?.dimensions}
					relation={relationOf(asset)}
					isSelected={selected.has(asset.id)}
					isDownloading={downloading.has(asset.id)}
					onToggle={onToggle}
					onPreview={onPreview}
					onDownload={onDownload}
					pageStore={pageStore}
				/>
			))}
		</ul>
	);

	return (
		<section id={sectionDomId(section.key)} className={styles.section} aria-labelledby={headingId}>
			<div className={styles.header}>
				<h3 id={headingId} className={styles.heading}>
					<button
						type="button"
						className={styles.foldButton}
						aria-expanded={!isCollapsed}
						aria-controls={contentId}
						onClick={() => onToggleCollapsed(section.key)}
					>
						<IconChevronDown className={classNames(styles.chevron, isCollapsed && styles.chevronCollapsed)}
						                 width={18} height={18}/>
						<span className={addOn ? styles.addOnName : undefined}>{title}</span>
					</button>
					{addOn && <span className={styles.addOnTag}>{addOn.kind ?? t('section.addOn')}</span>}
					<Fraction
						className={styles.count}
						text={t('section.selectedFraction', {selected: selectedCount, total: ids.length})}
						total={ids.length}
						title={t('section.selectedCount', {selected: selectedCount, total: ids.length})}
					/>
				</h3>
				<div className={styles.headerActions}>
					{addOn?.pageUrl && (
						<a
							className={styles.pageLink}
							href={addOn.pageUrl}
							target="_blank"
							rel="noreferrer noopener"
							aria-label={t('section.addOnPage', {name: addOn.name})}
							title={t('section.addOnPage', {name: addOn.name})}
						>
							<IconOpen width={18} height={18}/>
						</a>
					)}
					{copyInfos.length > 0 && (
						<Button
							variant="ghost"
							size="sm"
							className={styles.copiesToggle}
							icon={<DuplicateIcon reasons={copyInfos.map(({reason}) => reason)} width={18} height={18}/>}
							aria-pressed={areCopiesShown}
							aria-label={copiesLabel}
							title={copiesLabel}
							onClick={() => onToggleCopies(section.key)}
						>
							{intl.formatNumber(copyInfos.length)}
						</Button>
					)}
					{ids.length > 0 && (
						<SelectAllCheckbox
							selected={selectedCount}
							total={ids.length}
							label={t('section.selectAllOf', {name: title})}
							onChange={(selectAll) => onSetSelected(ids, selectAll)}
						/>
					)}
				</div>
			</div>
			<Collapsible id={contentId} isOpen={!isCollapsed}>
				{assets.length === 0 ? (
					<p className={styles.empty}>{t('section.duplicates.onlyHidden')}</p>
				) : groups ? (
					<div className={styles.groups}>
						{groups.map((group) => (
							<ImageGroupBlock key={group.key} label={groupLabel(group.label)} assets={group.assets} selected={selected}
							                 onSetSelected={onSetSelected}>
								{grid(group.assets)}
							</ImageGroupBlock>
						))}
					</div>
				) : (
					grid(assets)
				)}
			</Collapsible>
		</section>
	);
}

/**
 * One group of the images of a section (same size, shape, date or store), under a small heading
 * with its count and a checkbox that selects the whole group.
 */
function ImageGroupBlock({
	label,
	assets,
	selected,
	onSetSelected,
	children,
}: {
	readonly label: string;
	readonly assets: readonly ImageAsset[];
	readonly selected: Selection;
	readonly onSetSelected: (ids: readonly string[], selected: boolean) => void;
	readonly children: ReactNode;
}) {
	const {t} = useTranslation();
	const headingId = useId();
	const ids = assets.map(({id}) => id);
	const selectedCount = ids.filter((id) => selected.has(id)).length;

	return (
		<div className={styles.group} role="group" aria-labelledby={headingId}>
			<div className={styles.groupHeader}>
				<h4 id={headingId} className={styles.groupHeading}>
					<span>{label}</span>
					<Fraction
						className={styles.count}
						text={t('section.selectedFraction', {selected: selectedCount, total: ids.length})}
						total={ids.length}
						title={t('section.selectedCount', {selected: selectedCount, total: ids.length})}
					/>
				</h4>
				<SelectAllCheckbox
					selected={selectedCount}
					total={ids.length}
					label={t('section.selectAllOf', {name: label})}
					onChange={(selectAll) => onSetSelected(ids, selectAll)}
				/>
			</div>
			{children}
		</div>
	);
}
