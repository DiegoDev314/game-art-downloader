import type {LanguageSearch} from '../../core/domain/ExtractionResult.ts';
import type {ImageAsset, ImageCategory, ImageVariant} from '../../core/domain/ImageAsset.ts';

/** A kind of game art: a category and, for some, a variant. */
export interface ImageType {
	readonly category: ImageCategory;
	readonly variant?: ImageVariant;
}

/**
 * Kinds of art that most game pages publish. When one is missing, another regional Store often
 * has it (see the notice of `ResultsView`). Rarer kinds (4:3 cover, edition cover, old PS4
 * background) are left out, so the notice does not show for every game.
 */
export const EXPECTED_IMAGE_TYPES: readonly ImageType[] = [
	{category: 'cover', variant: 'square'},
	{category: 'cover', variant: 'portrait'},
	{category: 'cover', variant: 'wide'},
	{category: 'screenshot'},
	{category: 'logo'},
	{category: 'artwork', variant: 'backgroundLayer'},
	{category: 'artwork', variant: 'character'},
];

/**
 * The expected kinds of game art that a result does not have. Only the art of the game counts:
 * an add-on with a logo does not give the game one.
 * @param assets - Images of the result (the ones shown, after the hidden stores are left out).
 * @param expected - Kinds that the stores of the site usually publish (`LanguageSearch.expectedImageTypes`).
 * @returns The missing kinds, in the order of `expected`.
 */
export function missingImageTypes(
	assets: readonly Pick<ImageAsset, 'category' | 'variant' | 'addOn'>[],
	expected: readonly ImageType[] = EXPECTED_IMAGE_TYPES,
): ImageType[] {
	const game = assets.filter(({addOn}) => !addOn);
	return expected.filter(
		(type) => !game.some(({category, variant}) => category === type.category && (type.variant === undefined || variant === type.variant)),
	);
}

/**
 * Whether a store of the search in other regions has not been read yet. The store of the page
 * counts as read.
 * @param search - Stores of the search, if the result has one.
 * @param searched - Stores already searched.
 */
export function hasStoresToSearch(search: Pick<LanguageSearch, 'locales' | 'pageLocale'> | undefined, searched: readonly string[]): boolean {
	return Boolean(search?.locales.some((locale) => locale !== search.pageLocale && !searched.includes(locale)));
}
