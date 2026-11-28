/**
 * Platform codes of Nintendo, as the eShop and the search API of Europe write them:
 * `HAC` is the Nintendo Switch and `BEE` the Nintendo Switch 2.
 */
export type NintendoPlatform = 'HAC' | 'BEE';

/**
 * Reads a platform from the ways the sites name it: `HAC`, `BEE`, `NINTENDO_SWITCH_2` (store of the
 * Americas) or `Nintendo Switch 2` (store of Europe).
 * @returns The platform, or `undefined` when the value names none.
 */
export function readNintendoPlatform(value: unknown): NintendoPlatform | undefined {
	if (typeof value !== 'string') return undefined;
	const normalized = value.trim().toUpperCase().replace(/[\s_-]+/g, ' ');
	if (normalized === 'BEE' || normalized === 'NINTENDO SWITCH 2') return 'BEE';
	if (normalized === 'HAC' || normalized === 'NINTENDO SWITCH') return 'HAC';
	return undefined;
}
