import {useCallback} from 'react';
import type {ArtVersion} from '../../core/domain/ImageAsset.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';

/** Texts that describe the version of an image (see `ArtVersion`). */
export interface VersionTexts {
	/** Short text of the badge, e.g. "Seasonal" or "Jan 2021". */
	readonly badge: (version: ArtVersion) => string;
	/** Full sentence, for tooltips and screen readers. */
	readonly description: (version: ArtVersion) => string;
}

/** Translated texts of image versions. */
export function useVersionTexts(): VersionTexts {
	const {t, intl} = useTranslation();
	const dateOf = useCallback(
		(version: ArtVersion, options: Intl.DateTimeFormatOptions) =>
			version.date ? intl.formatDate(new Date(version.date), {...options, timeZone: 'UTC'}) : null,
		[intl],
	);
	const badge = useCallback(
		(version: ArtVersion) => {
			if (version.kind === 'archived') return dateOf(version, {year: 'numeric', month: 'short'}) ?? t('version.archived');
			return t(`version.${version.kind}`);
		},
		[dateOf, t],
	);
	const description = useCallback(
		(version: ArtVersion) => {
			if (version.kind === 'archived') {
				const date = dateOf(version, {dateStyle: 'long'});
				return date ? t('version.archived.description', {date}) : t('version.archived');
			}
			return t(`version.${version.kind}.description`);
		},
		[dateOf, t],
	);
	return {badge, description};
}
