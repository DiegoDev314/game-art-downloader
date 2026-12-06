import {useCallback} from 'react';
import {useTranslation} from '../../i18n/useTranslation.ts';
import type {ImageGroupLabel} from './grouping.ts';
import {localeBadgeText, useLocaleNames} from './localeLabels.ts';

/** Translated heading of a group of images (see `ImageGroupLabel`). */
export function useGroupLabel(): (label: ImageGroupLabel) => string {
	const {t, intl} = useTranslation();
	const localeNames = useLocaleNames();
	return useCallback(
		(label: ImageGroupLabel) => {
			switch (label.kind) {
				case 'resolution':
					return label.dimensions
						? t('image.resolution', {width: String(label.dimensions.width), height: String(label.dimensions.height)})
						: t('group.unknownSize');
				case 'aspectRatio':
					return label.ratio ?? t('group.unknownSize');
				case 'date':
					if (typeof label.period === 'number') return intl.formatNumber(label.period, {useGrouping: false});
					return t(`group.${label.period}`);
				case 'language':
					return label.locale ? `${localeNames([label.locale])} · ${localeBadgeText(label.locale)}` : t('languages.pageStore');
			}
		},
		[intl, localeNames, t],
	);
}
