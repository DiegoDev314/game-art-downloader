import {isAbortError} from '../../core/domain/AppError.ts';
import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext} from '../../core/ports/ImageProvider.ts';
import {eshopTitleImages, eshopTitleUrl, EUROPE_ESHOP_COUNTRY, parseEshopTitlePage} from './eshopTitle.ts';
import {classifyEuropeMedia, createEuropeMediaImage, type EuropeMediaFile, resolveEuropeMediaDownloads} from './europeMedia.ts';
import {type EuropeGameRecord, type EuropeSearchFilter, europeSearchUrl, parseEuropeSearch} from './europeSearch.ts';

/**
 * Art of a European product that its store pages do not show: the main art of the search API of
 * Nintendo of Europe, and the eShop art (hero banner, screenshots, add-ons), read from the web
 * eShop of Australia, which sells the same products with the same ids.
 */

/** How to find a European product. */
export interface EuropeProductLookup {
	/** Language of the search API, from `europeSearchLanguage`. */
	readonly language: string;
	/** Field that identifies the product in the search API. */
	readonly filter: EuropeSearchFilter;
	/** eShop id of the product, when the page already gives it. */
	readonly nsuid?: string;
}

/** What was found about a European product. */
export interface EuropeProductArt {
	/** Document of the search API, or `null` when it could not be read. */
	readonly record: EuropeGameRecord | null;
	/** Hero banner, screenshots and add-ons of the eShop. */
	readonly eshopImages: readonly DiscoveredImage[];
}

/**
 * Reads the search API and the web eShop. A page that cannot be read only makes the result smaller.
 * @throws When the signal of the context is aborted.
 */
export async function readEuropeProductArt(lookup: EuropeProductLookup, {http, signal}: ExtractionContext): Promise<EuropeProductArt> {
	const {country, language} = EUROPE_ESHOP_COUNTRY;
	const readEshop = async (nsuid: string) => {
		const title = await orNull(async () => parseEshopTitlePage(await http.getText(eshopTitleUrl(country, language, nsuid), {signal})), signal);
		return title ? eshopTitleImages(title, (addOnNsuid) => eshopTitleUrl(country, language, addOnNsuid)) : [];
	};
	const readRecord = () => orNull(async () => parseEuropeSearch(await http.getText(europeSearchUrl(lookup.language, lookup.filter), {signal})), signal);

	// The two reads are independent when the page gives the eShop id.
	if (lookup.nsuid) {
		const [record, eshopImages] = await Promise.all([readRecord(), readEshop(lookup.nsuid)]);
		return {record, eshopImages};
	}
	const record = await readRecord();
	return {record, eshopImages: record?.nsuid ? await readEshop(record.nsuid) : []};
}

/**
 * The images of media files of Europe that are art of the game, in the order of the files.
 * @param files - Media files, from `scanEuropeMedia`.
 * @param downloads - Download URLs found by `resolveEuropeMediaDownloads`, by original URL.
 */
export function europeMediaImages(files: readonly EuropeMediaFile[], downloads?: ReadonlyMap<string, string>): DiscoveredImage[] {
	return files.flatMap((file) => {
		const classification = classifyEuropeMedia(file.path);
		return classification ? [createEuropeMediaImage(file, classification, downloads?.get(file.originalUrl))] : [];
	});
}

/**
 * Like {@link europeMediaImages}, after checking the originals that the texts did not mention.
 * @throws When the signal is aborted.
 */
export async function resolvedEuropeMediaImages(files: readonly EuropeMediaFile[], {http, signal}: ExtractionContext): Promise<DiscoveredImage[]> {
	const art = files.filter((file) => classifyEuropeMedia(file.path) !== null);
	return europeMediaImages(art, await resolveEuropeMediaDownloads(art, http, signal));
}

/** Runs a read; a failure gives `null`, but a cancellation is thrown. */
export async function orNull<T>(read: () => Promise<T | null>, signal?: AbortSignal): Promise<T | null> {
	try {
		return await read();
	} catch (error) {
		if (isAbortError(error) || signal?.aborted) throw error;
		return null;
	}
}
