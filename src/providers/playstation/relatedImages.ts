import type {ProviderNotice, ProviderResult} from '../../core/domain/ExtractionResult.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {extractScriptElements, isJsonDataScript, parseJsonScripts} from '../shared/html.ts';
import type {RelatedImages} from '../shared/HtmlPageProvider.ts';
import {collectAddOnImages} from './addOnImages.ts';
import {RegionalLanguageSearch} from './regionalImages.ts';
import {findConceptId} from './storeAddOns.ts';
import {playStationLocaleOf} from './storeLocales.ts';

/** Options of {@link collectRelatedImages}. */
export interface RelatedImagesOptions {
	/** Notice to show when the page does not list add-ons, if any. */
	readonly unlistedAddOnsNotice?: (base: ProviderResult) => ProviderNotice;
}

/**
 * Images related to a PlayStation game page, found on other pages:
 *
 * - The add-ons (DLC) listed in the language of the page. When the Store refuses the requests,
 *   the search stops and a `storeBlocked` notice says so.
 * - When the page names its concept, a {@link RegionalLanguageSearch} that the user can run later
 *   to get the art of the game in the stores of other languages.
 * @param html - HTML of the page the user gave.
 * @param url - URL of that page.
 * @param context - HTTP client, cancellation and progress.
 * @param base - What the page itself showed.
 * @param options - Notice for pages without a list of add-ons.
 */
export async function collectRelatedImages(
	html: string,
	url: URL,
	context: ExtractionContext,
	base: ProviderResult,
	options: RelatedImagesOptions = {},
): Promise<RelatedImages> {
	const documents = parseJsonScripts(extractScriptElements(html).filter(isJsonDataScript));
	const addOns = await collectAddOnImages(documents, url, context);
	const notices: ProviderNotice[] = [];
	if (addOns.blocked) notices.push({code: 'storeBlocked'});
	else if (!addOns.isListed && options.unlistedAddOnsNotice) notices.push(options.unlistedAddOnsNotice(base));

	const conceptId = findConceptId(documents, url);
	const pageLocale = playStationLocaleOf(url);

	const languageSearch = conceptId
		? new RegionalLanguageSearch({conceptId, pageLocale, knownAddOns: addOns.addOns})
		: undefined;
	return {images: addOns.images, notices, ...(languageSearch ? {languageSearch} : {})};
}

