import {AppError} from '../domain/AppError.ts';
import type {
	ExtractionResult,
	LanguageSearchOutcome,
	LanguageSearchRequest,
	OlderArtDateRange,
	OlderArtOutcome,
	ProviderResult,
	RelatedProgress,
} from '../domain/ExtractionResult.ts';
import {type DiscoveredImage, sortImagesByGroup} from '../domain/ImageAsset.ts';
import type {FileNamingStrategy} from '../ports/FileNamingStrategy.ts';
import type {HttpClient, HttpProbe, HttpRequestOptions} from '../ports/HttpClient.ts';
import {parseArchivedUrl, snapshotDate} from '../utils/archive.ts';
import {parseUserUrl} from '../utils/url.ts';
import {ArchivedHttpClient} from './ArchivedHttpClient.ts';
import {StoreArchivesOlderArtSearch, type StorePageTarget} from './StoreArchivesOlderArtSearch.ts';
import type {ProviderRegistry} from './ProviderRegistry.ts';

/** Collaborators of {@link ImageExtractionService}. */
export interface ImageExtractionDependencies {
	readonly registry: ProviderRegistry;
	readonly http: HttpClient;
	readonly naming: FileNamingStrategy;
}

/** Receives the progress of an extraction. */
export interface ExtractionListener {
	/** Partial result while related images are still being found: the images of the game itself. */
	readonly onPartialResult?: (result: ExtractionResult) => void;
	/** Progress of the search for related images (pages read so far). */
	readonly onRelatedProgress?: (progress: RelatedProgress) => void;
}

/** Options of {@link ImageExtractionService.searchOtherLanguages}. */
export interface LanguageSearchOptions {
	/** Cancels the search when aborted: nothing is added to the result. */
	readonly signal?: AbortSignal;
	/** Ends the search early when aborted: the images found until then are added. */
	readonly stopSignal?: AbortSignal;
	/** Progress of the search (stage `languages`). */
	readonly onRelatedProgress?: (progress: RelatedProgress) => void;
	/**
	 * Receives the result with the images found so far, while a long search runs (older art).
	 * The final result holds them too.
	 */
	readonly onPartialResult?: (result: ExtractionResult) => void;
}

/** Options of {@link ImageExtractionService.searchOlderArt}. */
export interface OlderArtSearchOptions extends LanguageSearchOptions {
	/** Days whose archived pages are all read, for a search that offers it (`OlderArtSearch.byDate`). */
	readonly range?: OlderArtDateRange;
}

/** Outcome of {@link ImageExtractionService.searchOtherLanguages}. */
export interface LanguageSearchResult {
	/** The result with the images found in the other stores. */
	readonly result: ExtractionResult;
	/** `true` when the site refused the requests and the search stopped early. */
	readonly blocked: boolean;
	/** `true` when some sources could not be read: a new search reads only those. */
	readonly incomplete?: boolean;
}

/** Outcome of {@link ImageExtractionService.searchOlderArt}. */
export interface OlderArtSearchResult extends LanguageSearchResult {
	/** For a search by store: the stores of other languages whose older art is read in full. */
	readonly completeLocales?: readonly string[];
}

/**
 * Use case: "find every image of the game shown at this URL", and, when the user asks for it,
 * "find its art in the stores of other languages too".
 *
 * It validates the URL (a Wayback Machine snapshot of a supported page is read as that page,
 * at the time of the capture), delegates the extraction to the matching provider and normalises
 * the result (no duplicates, category order and stable file names), so every provider
 * behaves the same from the UI's point of view.
 */
export class ImageExtractionService {
	readonly #registry: ProviderRegistry;
	readonly #http: HttpClient;
	readonly #naming: FileNamingStrategy;

	constructor({registry, http, naming}: ImageExtractionDependencies) {
		this.#registry = registry;
		this.#http = http;
		this.#naming = naming;
	}

	/**
	 * @param input - URL typed or pasted by the user.
	 * @param signal - Cancels the extraction when aborted.
	 * @param listener - Receives the partial result (the images of the game itself) and the
	 *   progress of the search for related images, so the interface can show them at once.
	 * @throws {AppError} With a code describing what went wrong.
	 */
	async extract(input: string, signal?: AbortSignal, listener: ExtractionListener = {}): Promise<ExtractionResult> {
		const inputUrl = parseUserUrl(input);
		// A Wayback Machine snapshot is read like the page it archives, from that point in time.
		const archived = parseArchivedUrl(inputUrl);
		const url = archived?.originalUrl ?? inputUrl;
		// The first page that the provider reads is the page of the game: its archived copies hold its older art.
		const http = new FirstPageRecorder(archived ? new ArchivedHttpClient(this.#http, archived.timestamp) : this.#http);
		const resolution = this.#registry.resolve(url);
		if (resolution.kind !== 'supported') {
			throw new AppError(resolution.kind, `No provider can read ${url.href}`, {host: url.hostname});
		}
		const snapshot = archived && {
			timestamp: archived.timestamp,
			capturedAt: snapshotDate(archived.timestamp),
			originalUrl: url.href
		};

		const {provider} = resolution;
		const normalise = (result: ProviderResult, isComplete: boolean): ExtractionResult => ({
			providerId: provider.id,
			providerName: provider.displayName,
			sourceUrl: inputUrl.href,
			title: result.title?.trim() || null,
			...(snapshot ? {snapshot} : {}),
			// Other languages are searched on the live stores only: the archive rarely has those pages.
			...(result.languageSearch && !snapshot ? {languageSearch: result.languageSearch} : {}),
			...(result.olderArtSearch && !snapshot ? {olderArtSearch: result.olderArtSearch} : {}),
			assets: this.#naming.assignStems(sortImagesByGroup(uniqueById(result.images))),
			notices: result.notices ?? [],
			isComplete,
		});

		let result: ProviderResult;
		try {
			result = await provider.extract(url, {
				...(archived ? {isArchive: true} : {}),
				http,
				signal,
				onPartialResult: (partial) => {
					if (partial.images.length > 0 && !signal?.aborted) listener.onPartialResult?.(normalise(partial, false));
				},
				onRelatedProgress: (progress) => {
					if (!signal?.aborted) listener.onRelatedProgress?.(progress);
				},
			});
		} catch (error) {
			throw AppError.from(error);
		}

		const extraction = normalise(result, true);
		if (extraction.assets.length === 0) {
			throw new AppError('noImages', `No images found at ${url.href}`, {host: url.hostname});
		}
		// Without a search of its own, the older art of a game is in the archived copies of its page,
		// and of its page in the other stores that the user searches.
		if (extraction.olderArtSearch || snapshot || http.firstPage === null) return extraction;
		const {languageSearch} = extraction;
		const olderArtSearch = new StoreArchivesOlderArtSearch({
			page: {extractor: provider, url, pageUrl: http.firstPage},
			knownIds: extraction.assets.map(({id}) => id),
			storePage: (locale) => this.#storePageTarget(languageSearch?.storePage?.(locale) ?? null),
		});
		return {...extraction, olderArtSearch};
	}

	/** The page of a store as the provider that reads it sees it, or `null` when none reads it. */
	#storePageTarget(address: string | null): StorePageTarget | null {
		if (!address) return null;
		let url: URL;
		try {
			url = new URL(address);
		} catch {
			return null;
		}
		const resolution = this.#registry.resolve(url);
		if (resolution.kind !== 'supported') return null;
		const pageUrl = new URL(url);
		pageUrl.hash = '';
		return {extractor: resolution.provider, url, pageUrl: pageUrl.href};
	}

	/**
	 * Searches the art of an extracted game in the stores of other languages that the user
	 * picked, and adds it to the result. The new images carry the locales where they were found;
	 * images already in the result are not repeated, and the file names of the images already
	 * in the result do not change.
	 * @param result - A result whose `languageSearch` is set.
	 * @param request - Stores to read and whether to include the add-ons.
	 * @param options - Cancellation, early stop and progress.
	 * @returns The result with the new images, and whether the site stopped the search.
	 * @throws {AppError} `unsupportedPage` when the result cannot be searched in other languages,
	 *   or `aborted` when the signal is aborted.
	 */
	async searchOtherLanguages(
		result: ExtractionResult,
		request: LanguageSearchRequest,
		{signal, stopSignal, onRelatedProgress}: LanguageSearchOptions = {},
	): Promise<LanguageSearchResult> {
		const {languageSearch} = result;
		if (!languageSearch) throw new AppError('unsupportedPage', `No search in other languages for ${result.sourceUrl}`);
		let outcome: LanguageSearchOutcome;
		try {
			outcome = await languageSearch.search(request, {
				http: this.#http,
				signal,
				stopSignal,
				onProgress: (progress) => {
					if (!signal?.aborted) onRelatedProgress?.(progress);
				},
			});
			signal?.throwIfAborted();
		} catch (error) {
			throw AppError.from(error);
		}
		return {result: this.#withImages(result, outcome.images), blocked: outcome.blocked};
	}

	/**
	 * Searches older versions of the art of an extracted game (seasonal art of past events,
	 * earlier versions kept by the Internet Archive…) and adds them to the result. The new images
	 * carry their `version`; images already in the result are not repeated, and the file names of
	 * the images already in the result do not change.
	 * @param result - A result whose `olderArtSearch` is set.
	 * @param locales - Stores of other languages whose older art is searched too, besides the store
	 *   of the page (for a search by store, see `OlderArtSearch.perStore`).
	 * @param options - Cancellation, early stop, progress and the range of days to read.
	 * @returns The result with the new images, whether a source stopped the search, and the stores
	 *   whose older art is read in full.
	 * @throws {AppError} `unsupportedPage` when the result has no older art to search, or
	 *   `aborted` when the signal is aborted.
	 */
	async searchOlderArt(
		result: ExtractionResult,
		locales: readonly string[],
		{signal, stopSignal, onRelatedProgress, onPartialResult, range}: OlderArtSearchOptions = {},
	): Promise<OlderArtSearchResult> {
		const {olderArtSearch} = result;
		// Images found so far, shown while the search goes on.
		let partial = result;
		if (!olderArtSearch) throw new AppError('unsupportedPage', `No search of older art for ${result.sourceUrl}`);
		// The store of the page is always read: it is not one of the other stores.
		const pageLocale = result.languageSearch?.pageLocale ?? null;
		const request = {
			locales: locales.filter((locale) => locale !== pageLocale),
			knownIds: result.assets.map(({id}) => id),
			...(range && olderArtSearch.byDate ? {range} : {}),
		};
		let outcome: OlderArtOutcome;
		try {
			outcome = await olderArtSearch.search({
				http: this.#http,
				signal,
				stopSignal,
				onProgress: (progress) => {
					if (!signal?.aborted) onRelatedProgress?.(progress);
				},
				onImages: (images) => {
					if (signal?.aborted) return;
					partial = this.#withImages(partial, images);
					onPartialResult?.(partial);
				},
			}, request);
			signal?.throwIfAborted();
		} catch (error) {
			throw AppError.from(error);
		}
		return {
			result: this.#withImages(result, outcome.images),
			blocked: outcome.blocked,
			...(outcome.incomplete ? {incomplete: true} : {}),
			...(outcome.completeLocales ? {completeLocales: outcome.completeLocales} : {}),
		};
	}

	/** The result with more images: the new ones are sorted in, and the existing names stay. */
	#withImages(result: ExtractionResult, images: readonly DiscoveredImage[]): ExtractionResult {
		const merged = sortImagesByGroup(uniqueById([...result.assets, ...images]));
		return {...result, assets: this.#naming.assignStems(merged)};
	}
}

/**
 * Removes images with a repeated id, keeping the first occurrence. When an image of another
 * language is found in several stores, its locales are joined; an image that the page itself
 * shows keeps no locales. An archived image found again with an older date takes that date.
 */
function uniqueById(images: readonly DiscoveredImage[]): DiscoveredImage[] {
	const unique = new Map<string, DiscoveredImage>();
	for (const image of images) {
		const first = unique.get(image.id);
		if (!first) unique.set(image.id, image);
		else if (first.locales && image.locales) {
			unique.set(image.id, {...first, locales: [...new Set([...first.locales, ...image.locales])]});
		} else if (isOlderArchive(image, first)) {
			unique.set(image.id, {...first, version: image.version});
		}
	}
	return [...unique.values()];
}

/** Whether both images are archived versions, the first one with an older date. */
function isOlderArchive(image: DiscoveredImage, than: DiscoveredImage): boolean {
	const date = image.version?.kind === 'archived' ? image.version.date : undefined;
	const thanDate = than.version?.kind === 'archived' ? than.version.date : undefined;
	return date !== undefined && thanDate !== undefined && date < thanDate;
}

/** {@link HttpClient} that remembers the first page read through it. */
class FirstPageRecorder implements HttpClient {
	readonly #inner: HttpClient;
	/** Address of the first page read, or `null` before any. */
	firstPage: string | null = null;

	constructor(inner: HttpClient) {
		this.#inner = inner;
	}

	getText(url: string, options?: HttpRequestOptions): Promise<string> {
		this.firstPage ??= url;
		return this.#inner.getText(url, options);
	}

	getBlob(url: string, options?: HttpRequestOptions): Promise<Blob> {
		return this.#inner.getBlob(url, options);
	}

	exists(url: string, options?: HttpRequestOptions): Promise<boolean> {
		return this.#inner.exists(url, options);
	}

	probe(url: string, options?: HttpRequestOptions): Promise<HttpProbe> {
		return this.#inner.probe(url, options);
	}
}
