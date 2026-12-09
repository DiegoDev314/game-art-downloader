import type {LanguageSearchContext, OlderArtOutcome, OlderArtRequest, OlderArtSearch, RelatedProgress} from '../domain/ExtractionResult.ts';
import type {DiscoveredImage} from '../domain/ImageAsset.ts';
import {type ArchivedPagesTarget, ArchivedPagesOlderArtSearch} from './ArchivedPagesOlderArtSearch.ts';
import type {ArchiveRetryOptions} from './archiveRequests.ts';

/** The page of the game in a store, and the provider that reads it (see {@link ArchivedPagesTarget}). */
export type StorePageTarget = Omit<ArchivedPagesTarget, 'knownIds' | 'locale'>;

/** What {@link StoreArchivesOlderArtSearch} needs. */
export interface StoreArchivesOptions {
	/** The page that the user gave. */
	readonly page: StorePageTarget;
	/** Ids of the images of the first result. */
	readonly knownIds: Iterable<string>;
	/**
	 * The page of the game in the store of another language, or `null` when it is not known (the
	 * store was not searched yet, or no provider reads its page).
	 */
	readonly storePage: (locale: string) => StorePageTarget | null;
	/** Patience with the archive, for the tests. */
	readonly retry?: ArchiveRetryOptions;
}

/** Key of the store of the page among the searches by store. */
const PAGE_STORE = '';

/**
 * Search of older art in the archived copies of the page of the game in every store that the
 * user shows: the store of the link and the stores of other languages that were searched. Each
 * store publishes art of its own (a translated logo, a localised cover), and so did its older
 * pages.
 *
 * Each store has its own {@link ArchivedPagesOlderArtSearch}, kept between searches: a store whose
 * archive did not answer in full is read again later, only for what is missing, and a store that
 * the user adds later is read by the next search. A search of a range of days reads that range in
 * every store, and leaves the monthly search of each store as it was. The stores are read one
 * after the other, the store of the link first, because the archive limits its clients (and
 * every request to it already waits for its turn). The older images of another store carry its
 * locale.
 */
export class StoreArchivesOlderArtSearch implements OlderArtSearch {
	readonly perStore = true;
	readonly byDate = true;
	readonly #options: StoreArchivesOptions;
	/** Searches by store; the store of the page has the key {@link PAGE_STORE}. */
	readonly #searches = new Map<string, ArchivedPagesOlderArtSearch>();
	/** Stores of other languages read in full. */
	readonly #complete = new Set<string>();

	constructor(options: StoreArchivesOptions) {
		this.#options = options;
	}

	async search(context: LanguageSearchContext, request?: OlderArtRequest): Promise<OlderArtOutcome> {
		const {signal, stopSignal, onProgress} = context;
		const stores = [PAGE_STORE, ...new Set(request?.locales ?? [])].flatMap((locale) => {
			const search = this.#searchOf(locale);
			return search ? [{locale, search}] : [];
		});
		const images: DiscoveredImage[] = [];
		const knownIds = [...(request?.knownIds ?? [])];
		const range = request?.range;
		let incomplete = false;
		let blocked = false;
		// Steps of the stores already read; a store not read yet counts as one step (its list of captures).
		let doneBefore = 0;

		for (const [index, {locale, search}] of stores.entries()) {
			signal?.throwIfAborted();
			if (stopSignal?.aborted) break;
			const remaining = stores.length - index - 1;
			let last: RelatedProgress = {stage: 'olderArt', done: 0, total: 1};
			const outcome = await search.search(
				{
					...context,
					onProgress: (progress) => {
						last = progress;
						onProgress?.({...progress, done: doneBefore + progress.done, total: doneBefore + progress.total + remaining});
					},
				},
				{locales: [], knownIds: [...knownIds, ...images.map(({id}) => id)], ...(range ? {range} : {})},
			);
			doneBefore += last.total;
			images.push(...outcome.images);
			incomplete ||= Boolean(outcome.incomplete);
			// A store left by a stop is not read in full, although none of its sources failed; a range
			// of days is not all of its older art.
			if (locale !== PAGE_STORE && !range && !outcome.incomplete && !outcome.blocked && !stopSignal?.aborted) this.#complete.add(locale);
			if (outcome.blocked) {
				blocked = true;
				break;
			}
		}
		signal?.throwIfAborted();
		return {images, blocked, incomplete, completeLocales: [...this.#complete]};
	}

	/** The search of a store, made the first time; `null` when the page of the store is not known. */
	#searchOf(locale: string): ArchivedPagesOlderArtSearch | null {
		const existing = this.#searches.get(locale);
		if (existing) return existing;
		const target = locale === PAGE_STORE ? this.#options.page : this.#options.storePage(locale);
		if (!target) return null;
		const search = new ArchivedPagesOlderArtSearch(
			{...target, knownIds: this.#options.knownIds, ...(locale === PAGE_STORE ? {} : {locale})},
			this.#options.retry,
		);
		this.#searches.set(locale, search);
		return search;
	}
}
