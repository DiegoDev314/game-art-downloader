import {useId} from 'react';
import {IMAGE_SORT_ORDERS, type ImageSortOrder} from '../../core/services/ImageAnalysisService.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {Fraction} from '../../shared/ui/Fraction.tsx';
import {IconShare} from '../../shared/ui/icons.tsx';
import {Select} from '../../shared/ui/Select.tsx';
import {SelectAllCheckbox} from '../../shared/ui/SelectAllCheckbox.tsx';
import {StableLabel} from '../../shared/ui/StableLabel.tsx';
import {IMAGE_GROUPINGS, type ImageGrouping} from './grouping.ts';
import styles from './ResultsToolbar.module.css';

/** How many images of a group are selected. */
export interface GroupCount {
	readonly selected: number;
	readonly total: number;
}

/** Props of {@link ResultsToolbar}. */
export interface ResultsToolbarProps {
	readonly sortOrder: ImageSortOrder;
	readonly onSortOrderChange: (order: ImageSortOrder) => void;
	/** Groups of the images inside each section. */
	readonly groupBy: ImageGrouping;
	readonly onGroupByChange: (grouping: ImageGrouping) => void;
	/** Images of the game itself. */
	readonly game: GroupCount;
	/** Images of the add-ons; `null` when the game has none. */
	readonly addOns: GroupCount | null;
	/** Selects or deselects a whole group. */
	readonly onSelectGroup: (group: 'game' | 'addOns', selected: boolean) => void;
	/** Whether every add-on section is folded; `null` when there are no add-on sections. */
	readonly areAddOnsCollapsed: boolean | null;
	readonly onCollapseAddOns: (collapsed: boolean) => void;
	readonly onShare: () => void;
}

/**
 * Controls of a result: the order and the groups of the images, one checkbox for the game and one
 * for its add-ons (checked, unchecked or mixed), folding of the add-ons and sharing the result.
 */
export function ResultsToolbar({
								   sortOrder,
								   onSortOrderChange,
								   groupBy,
								   onGroupByChange,
								   game,
								   addOns,
								   onSelectGroup,
								   areAddOnsCollapsed,
								   onCollapseAddOns,
								   onShare,
							   }: ResultsToolbarProps) {
	const {t} = useTranslation();
	const sortId = useId();
	const groupId = useId();

	return (
		<div className={styles.toolbar}>
			<div className={styles.group}>
				<GroupCheckbox
					label={t('toolbar.game')}
					selectLabel={t('section.selectAllOf', {name: t('toolbar.game')})}
					count={game}
					onChange={(selected) => onSelectGroup('game', selected)}
				/>
				{addOns && (
					<GroupCheckbox
						label={t('toolbar.addOns')}
						selectLabel={t('section.selectAllOf', {name: t('toolbar.addOns')})}
						count={addOns}
						onChange={(selected) => onSelectGroup('addOns', selected)}
					/>
				)}
				{areAddOnsCollapsed !== null && (
					<Button variant="ghost" size="sm" onClick={() => onCollapseAddOns(!areAddOnsCollapsed)}>
						<StableLabel
							text={areAddOnsCollapsed ? t('toolbar.expandAddOns') : t('toolbar.collapseAddOns')}
							variants={[t('toolbar.expandAddOns'), t('toolbar.collapseAddOns')]}
						/>
					</Button>
				)}
			</div>
			<div className={styles.group}>
				<label htmlFor={sortId} className={styles.sortLabel}>
					{t('toolbar.sortBy')}
				</label>
				<Select
					id={sortId}
					value={sortOrder}
					onChange={(event) => {
						const order = IMAGE_SORT_ORDERS.find((candidate) => candidate === event.target.value);
						if (order) onSortOrderChange(order);
					}}
				>
					{IMAGE_SORT_ORDERS.map((order) => (
						<option key={order} value={order}>
							{t(`sort.${order}`)}
						</option>
					))}
				</Select>
				<label htmlFor={groupId} className={styles.sortLabel}>
					{t('toolbar.groupBy')}
				</label>
				<Select
					id={groupId}
					value={groupBy}
					onChange={(event) => {
						const grouping = IMAGE_GROUPINGS.find((candidate) => candidate === event.target.value);
						if (grouping) onGroupByChange(grouping);
					}}
				>
					{IMAGE_GROUPINGS.map((grouping) => (
						<option key={grouping} value={grouping}>
							{t(`grouping.${grouping}`)}
						</option>
					))}
				</Select>
				<Button variant="secondary" size="sm" icon={<IconShare width={16} height={16}/>} onClick={onShare}>
					{t('toolbar.share')}
				</Button>
			</div>
		</div>
	);
}

/**
 * Checkbox for a group of images, drawn like the check of each image: checked when all are
 * selected, empty when none is and with a dash when only some are.
 */
function GroupCheckbox({
						   label,
						   selectLabel,
						   count,
						   onChange,
					   }: {
	readonly label: string;
	readonly selectLabel: string;
	readonly count: GroupCount;
	readonly onChange: (selected: boolean) => void;
}) {
	const {t} = useTranslation();
	return (
		<SelectAllCheckbox selected={count.selected} total={count.total} label={selectLabel} onChange={onChange}>
			<span>{label}</span>
			<Fraction className={styles.count}
			          text={t('section.selectedFraction', {selected: count.selected, total: count.total})}
			          total={count.total}/>
		</SelectAllCheckbox>
	);
}
