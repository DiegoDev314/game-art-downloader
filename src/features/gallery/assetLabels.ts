import {useMemo} from 'react';
import {type ImageAsset, imageGroupOf} from '../../core/domain/ImageAsset.ts';
import {useTranslation} from '../../i18n/useTranslation.ts';
import {localesBadgeText} from './localeLabels.ts';
import {useVersionTexts} from './versionLabels.ts';

/**
 * Builds a readable, unique-enough label for every asset, e.g. "Screenshot 3" or "Portrait cover".
 * Numbers are only added when several assets of the same group share the same name; the game
 * and each add-on are separate groups, so their numbers start again at 1.
 * @param assets - Assets in display order.
 * @param nameOf - Base name of an asset (its variant or its kind).
 * @param numbered - Combines a base name and a 1-based index.
 * @returns Labels keyed by asset id.
 */
export function buildAssetLabels(
	assets: readonly ImageAsset[],
	nameOf: (asset: ImageAsset) => string,
	numbered: (name: string, index: number) => string,
): Map<string, string> {
	const keys = assets.map((asset) => `${imageGroupOf(asset)}|${nameOf(asset)}`);
	const totals = new Map<string, number>();
	for (const key of keys) totals.set(key, (totals.get(key) ?? 0) + 1);

	const seen = new Map<string, number>();
	const labels = new Map<string, string>();
	assets.forEach((asset, position) => {
		const key = keys[position];
		const name = nameOf(asset);
		const index = (seen.get(key) ?? 0) + 1;
		seen.set(key, index);
		labels.set(asset.id, (totals.get(key) ?? 0) > 1 ? numbered(name, index) : name);
	});
	return labels;
}

/** Labels of the assets, keyed by asset id. */
export interface AssetLabels {
	/** Short labels, for places where the add-on is already clear (its own gallery section). */
	readonly short: ReadonlyMap<string, string>;
	/** Labels that also name the add-on, e.g. "Episode Aigis · Square cover", for everywhere else. */
	readonly full: ReadonlyMap<string, string>;
}

/** Translated labels of the given assets. */
export function useAssetLabels(assets: readonly ImageAsset[]): AssetLabels {
	const {t} = useTranslation();
	const {badge} = useVersionTexts();
	return useMemo(() => {
		const short = buildAssetLabels(
			assets,
			(asset) => (asset.variant ? t(`variant.${asset.variant}`) : t(`kind.${asset.category}`)),
			(name, index) => t('image.numbered', {name, index}),
		);
		const full = new Map(
			assets.map((asset) => {
				const own = short.get(asset.id) ?? asset.fileStem;
				// Art of another language names it, e.g. "Square cover 2 · JA-JP".
				const localised = asset.locales?.length ? t('image.addOnLabel', {addOn: own, name: localesBadgeText(asset.locales)}) : own;
				// Older or seasonal art says so, e.g. "Widescreen cover 2 · Seasonal".
				const label = asset.version ? t('image.addOnLabel', {addOn: localised, name: badge(asset.version)}) : localised;
				return [asset.id, asset.addOn ? t('image.addOnLabel', {addOn: asset.addOn.name, name: label}) : label];
			}),
		);
		return {short, full};
	}, [assets, badge, t]);
}
