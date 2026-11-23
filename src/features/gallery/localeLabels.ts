import {useCallback, useMemo} from 'react';
import {useTranslation} from '../../i18n/useTranslation.ts';

/**
 * Code of a store locale for a badge, in capitals (`ja-jp` → `JA-JP`). The script stays, because
 * Hong Kong has a store in traditional and one in simplified Chinese (`zh-hant-hk` →
 * `ZH-HANT-HK`, `zh-hans-hk` → `ZH-HANS-HK`).
 * @param locale - Store locale.
 */
export function localeBadgeText(locale: string): string {
	return locale.toUpperCase();
}

/**
 * Text of the language badge of an image: the first locale and, when there are more, how many.
 * @param locales - Store locales where the image was found.
 * @returns For example `JA-JP` or `ZH-HANT-HK +1`.
 */
export function localesBadgeText(locales: readonly string[]): string {
	const [first, ...rest] = locales;
	if (!first) return '';
	return rest.length > 0 ? `${localeBadgeText(first)} +${rest.length}` : localeBadgeText(first);
}

/** Names of store locales in the interface language, e.g. "japonés (Japón)". */
export function useLocaleNames(): (locales: readonly string[]) => string {
	const {intl} = useTranslation();
	const names = useMemo(() => {
		try {
			return new Intl.DisplayNames([intl.locale], {type: 'language'});
		} catch {
			return null;
		}
	}, [intl.locale]);
	return useCallback(
		(locales: readonly string[]) =>
			intl.formatList(
				locales.map((locale) => {
					const parts = locale.split('-');
					// `zh-hant-hk` → `zh-Hant-HK`, the BCP 47 form that DisplayNames understands.
					const tag = parts.map((part, index) => (index === 0 ? part : part.length === 4 ? part[0].toUpperCase() + part.slice(1) : part.toUpperCase())).join('-');
					try {
						return names?.of(tag) ?? localeBadgeText(locale);
					} catch {
						return localeBadgeText(locale);
					}
				}),
				{type: 'conjunction'},
			),
		[intl, names],
	);
}

/** Regions used to group the stores, in display order. */
export const STORE_REGIONS = ['americas', 'europe', 'middleEast', 'asiaPacific', 'other'] as const;

/** One of {@link STORE_REGIONS}. */
export type StoreRegion = (typeof STORE_REGIONS)[number];

const COUNTRY_REGIONS: Readonly<Record<string, StoreRegion>> = {
	us: 'americas', ca: 'americas', mx: 'americas', br: 'americas', ar: 'americas', cl: 'americas', co: 'americas', pe: 'americas',
	gb: 'europe', ie: 'europe', es: 'europe', pt: 'europe', fr: 'europe', be: 'europe', de: 'europe', at: 'europe', ch: 'europe',
	it: 'europe', nl: 'europe', pl: 'europe', cz: 'europe', ru: 'europe', ua: 'europe', tr: 'europe', se: 'europe', no: 'europe',
	dk: 'europe', fi: 'europe', gr: 'europe', hu: 'europe', ro: 'europe',
	ae: 'middleEast', sa: 'middleEast', il: 'middleEast', qa: 'middleEast', kw: 'middleEast',
	jp: 'asiaPacific', kr: 'asiaPacific', hk: 'asiaPacific', tw: 'asiaPacific', cn: 'asiaPacific', sg: 'asiaPacific',
	th: 'asiaPacific', my: 'asiaPacific', id: 'asiaPacific', ph: 'asiaPacific', vn: 'asiaPacific', in: 'asiaPacific',
	au: 'asiaPacific', nz: 'asiaPacific',
};

/**
 * Region of a store, from the country at the end of its locale (`ja-jp` → `asiaPacific`).
 * @param locale - Store locale.
 */
export function storeRegionOf(locale: string): StoreRegion {
	return COUNTRY_REGIONS[locale.split('-').at(-1) ?? ''] ?? 'other';
}

/**
 * Groups stores by region, in the order of {@link STORE_REGIONS}; empty regions are left out.
 * The stores of a region keep their order.
 * @param locales - Store locales.
 */
export function groupStoresByRegion(locales: readonly string[]): {readonly region: StoreRegion; readonly locales: readonly string[]}[] {
	return STORE_REGIONS.map((region) => ({region, locales: locales.filter((locale) => storeRegionOf(locale) === region)})).filter(
		({locales: members}) => members.length > 0,
	);
}

/**
 * Images to show when the user hid some stores: an image is hidden only when every store where it
 * was found is hidden. The images of the page itself (without stores) are always shown.
 * @param assets - Images of the result.
 * @param hidden - Stores whose images the user hid.
 * @returns The same array when nothing is hidden, so the images are not analysed again.
 */
export function withoutHiddenStores<T extends {readonly locales?: readonly string[]}>(assets: readonly T[], hidden: ReadonlySet<string>): readonly T[] {
	if (hidden.size === 0) return assets;
	return assets.filter(({locales}) => !locales || locales.length === 0 || locales.some((locale) => !hidden.has(locale)));
}
