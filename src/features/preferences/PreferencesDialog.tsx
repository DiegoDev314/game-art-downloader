import {useEffect, useId, useRef} from 'react';
import {IMAGE_SORT_ORDERS} from '../../core/services/ImageAnalysisService.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {Button} from '../../shared/ui/Button.tsx';
import {IconClose} from '../../shared/ui/icons.tsx';
import {Select} from '../../shared/ui/Select.tsx';
import {IMAGE_GROUPINGS} from '../gallery/grouping.ts';
import type {UserPreferences} from './preferences.ts';
import styles from './PreferencesDialog.module.css';
import {usePreferences} from './preferencesContext.ts';

/** Props of {@link PreferencesDialog}. */
export interface PreferencesDialogProps {
	readonly isOpen: boolean;
	readonly onClose: () => void;
}

/** Yes/no preferences, in the order they are listed. */
const SWITCHES = [
	'collapseAddOns',
	'selectAddOns',
	'showDuplicates',
	'showIndex',
	'includeSourceList',
] as const satisfies readonly (keyof UserPreferences)[];

/**
 * Preferences of the user, built on the native `<dialog>` element. Every change applies at once;
 * the same choices made elsewhere (the sort order of a result, the index…) are remembered too.
 */
export function PreferencesDialog({isOpen, onClose}: PreferencesDialogProps) {
	const {t} = useTranslation();
	const {preferences, updatePreferences, resetPreferences} = usePreferences();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	const sortId = useId();
	const groupId = useId();

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (isOpen && !dialog.open) dialog.showModal();
		if (!isOpen && dialog.open) dialog.close();
	}, [isOpen]);

	return (
		<dialog
			ref={dialogRef}
			className={styles.dialog}
			aria-labelledby={titleId}
			onClose={onClose}
			onClick={(event) => {
				if (event.target === event.currentTarget) event.currentTarget.close();
			}}
		>
			<div className={styles.layout}>
				<header className={styles.header}>
					<h2 id={titleId} className={styles.title}>
						{t('preferences.title')}
					</h2>
					<Button variant="ghost" icon={<IconClose/>} aria-label={t('preferences.close')}
					        onClick={() => dialogRef.current?.close()}/>
				</header>

				<div className={styles.body}>
					<div className={styles.field}>
						<label htmlFor={sortId} className={styles.fieldLabel}>
							{t('preferences.sortOrder')}
						</label>
						<Select
							id={sortId}
							size="md"
							value={preferences.sortOrder}
							onChange={(event) => {
								const order = IMAGE_SORT_ORDERS.find((candidate) => candidate === event.target.value);
								if (order) updatePreferences({sortOrder: order});
							}}
						>
							{IMAGE_SORT_ORDERS.map((order) => (
								<option key={order} value={order}>
									{t(`sort.${order}`)}
								</option>
							))}
						</Select>
					</div>

					<div className={styles.field}>
						<label htmlFor={groupId} className={styles.fieldLabel}>
							{t('preferences.groupBy')}
						</label>
						<Select
							id={groupId}
							size="md"
							value={preferences.groupBy}
							onChange={(event) => {
								const grouping = IMAGE_GROUPINGS.find((candidate) => candidate === event.target.value);
								if (grouping) updatePreferences({groupBy: grouping});
							}}
						>
							{IMAGE_GROUPINGS.map((grouping) => (
								<option key={grouping} value={grouping}>
									{t(`grouping.${grouping}`)}
								</option>
							))}
						</Select>
					</div>

					<fieldset className={styles.group}>
						<legend className={styles.fieldLabel}>{t('preferences.display')}</legend>
						{SWITCHES.map((key) => (
							<label key={key} className={styles.switch}>
								<input type="checkbox" checked={preferences[key]}
								       onChange={(event) => updatePreferences({[key]: event.target.checked})}/>
								<span>
                  <span className={styles.switchLabel}>{t(`preferences.${key}`)}</span>
                  <span className={styles.switchHint}>{t(`preferences.${key}.hint`)}</span>
                </span>
							</label>
						))}
					</fieldset>

					<fieldset className={styles.group}>
						<legend className={styles.fieldLabel}>{t('preferences.privacy')}</legend>
						<label className={styles.switch}>
							<input type="checkbox" checked={preferences.remember}
							       onChange={(event) => updatePreferences({remember: event.target.checked})}/>
							<span>
                <span className={styles.switchLabel}>{t('preferences.remember')}</span>
                <span className={styles.switchHint}>{t('preferences.remember.hint')}</span>
              </span>
						</label>
					</fieldset>
				</div>

				<footer className={styles.footer}>
					<Button variant="ghost" onClick={resetPreferences}>
						{t('preferences.reset')}
					</Button>
					<Button variant="primary" onClick={() => dialogRef.current?.close()}>
						{t('preferences.done')}
					</Button>
				</footer>
			</div>
		</dialog>
	);
}
