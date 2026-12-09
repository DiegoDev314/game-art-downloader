import type {AppError} from '../../core/domain/AppError.ts';
import type {ExtractionResult, OlderArtDateRange, RelatedProgress} from '../../core/domain/ExtractionResult.ts';

/**
 * State of the search for the art in other languages, which the user starts after the result
 * is shown, store by store.
 */
export interface LanguagesState {
	/** Stores already read, so the user does not read them again. */
	readonly searched: readonly string[];
	/** Stores being read, or `null` when no search runs. */
	readonly running: readonly string[] | null;
	/** `true` when the site refused the requests during the last search, which then stopped. */
	readonly blocked: boolean;
	/** Images that the last search added to the result, or `null` before the first search. */
	readonly added: number | null;
	/**
	 * Stores whose images the user hid. Their images stay in the result (nothing is downloaded
	 * again when they are shown); only the images found in hidden stores alone are not shown.
	 */
	readonly hidden: readonly string[];
	/** Unexpected failure of the last search, if any. */
	readonly error: AppError | null;
}

/** Language state of a new result: nothing searched yet. */
export const initialLanguagesState: LanguagesState = {searched: [], running: null, blocked: false, added: null, hidden: [], error: null};

/** State of the search for older art, which the user starts after the result is shown. */
export interface OlderArtState {
	/** `true` while the search runs. */
	readonly isRunning: boolean;
	/**
	 * `true` once a search of every month ran to its end: it is not offered again. A search of a
	 * range of days does not count.
	 */
	readonly searched: boolean;
	/** `true` once the user started a search of every month (not only of a range of days). */
	readonly fullSearchStarted: boolean;
	/** Days that the running or last search read, or `null` when it read every month. */
	readonly range: OlderArtDateRange | null;
	/** `true` when a source refused the requests during the last search, which then stopped. */
	readonly blocked: boolean;
	/** Images that the searches added to the result, or `null` before the first search ends. */
	readonly added: number | null;
	/** `true` when the last search could not read some sources: searching again reads only those. */
	readonly incomplete: boolean;
	/** Number of images of the result when the running search started. */
	readonly assetsBefore: number;
	/**
	 * For a search by store: the stores of other languages whose older art is read in full. A store
	 * shown later is not in it, and is searched next.
	 */
	readonly searchedStores: readonly string[];
	/**
	 * Stores of other languages that a search was asked to read, in full or not. A store shown
	 * after a search is searched on its own once (see `storesToSearchAutomatically`); a store that
	 * a search could not finish waits for the user.
	 */
	readonly attemptedStores: readonly string[];
	/** Unexpected failure of the last search, if any. */
	readonly error: AppError | null;
}

/** Older art state of a new result: nothing searched yet. */
export const initialOlderArtState: OlderArtState = {
	isRunning: false,
	searched: false,
	fullSearchStarted: false,
	range: null,
	blocked: false,
	added: null,
	incomplete: false,
	assetsBefore: 0,
	searchedStores: [],
	attemptedStores: [],
	error: null,
};

/**
 * State of the search (a small state machine: idle → loading → success | error).
 *
 * `success` starts with the partial result (the images of the game itself) while the related
 * images (add-ons) are still being found; `related` then tells how far that search is. The
 * state stays `success` when the final result replaces the partial one, and while the user
 * searches the art in other languages (`languages`) or older art (`older`), which add images to
 * the result. Only one of those two searches runs at a time.
 */
export type SearchState =
	| { readonly status: 'idle' }
	| { readonly status: 'loading'; readonly host: string }
	| {
	readonly status: 'success';
	readonly result: ExtractionResult;
	readonly related: RelatedProgress | null;
	readonly languages: LanguagesState;
	readonly older: OlderArtState;
}
	| { readonly status: 'error'; readonly error: AppError };

/** Events that move the search from one state to another. */
export type SearchAction =
	| { readonly type: 'started'; readonly host: string }
	| { readonly type: 'partial'; readonly result: ExtractionResult }
	| { readonly type: 'progress'; readonly progress: RelatedProgress }
	| { readonly type: 'succeeded'; readonly result: ExtractionResult }
	| { readonly type: 'failed'; readonly error: AppError }
	| { readonly type: 'cancelled' }
	| { readonly type: 'languagesStarted'; readonly locales: readonly string[] }
	| {
	readonly type: 'languagesSucceeded';
	readonly result: ExtractionResult;
	readonly locales: readonly string[];
	readonly blocked: boolean;
	/** `true` when the user stopped the search early, keeping what it found. */
	readonly stopped: boolean;
}
	| { readonly type: 'languagesFailed'; readonly error: AppError }
	| { readonly type: 'languagesVisibility'; readonly locales: readonly string[]; readonly visible: boolean }
	| {
	readonly type: 'olderStarted';
	/** Stores of other languages to read too, for a search by store. */
	readonly locales: readonly string[];
	/** Days to read, instead of every month. */
	readonly range?: OlderArtDateRange;
}
	| { readonly type: 'olderPartial'; readonly result: ExtractionResult }
	| {
	readonly type: 'olderSucceeded';
	readonly result: ExtractionResult;
	readonly blocked: boolean;
	/** `true` when some sources could not be read. */
	readonly incomplete?: boolean;
	/** `true` when the user stopped the search early, keeping what it found. */
	readonly stopped: boolean;
	/** For a search by store: the stores of other languages whose older art is read in full. */
	readonly completeLocales?: readonly string[];
}
	| { readonly type: 'olderFailed'; readonly error: AppError };

/** State before the first search. */
export const initialSearchState: SearchState = {status: 'idle'};

/**
 * Pure transition function of the search state machine.
 * Results that arrive after a cancellation are ignored by the hook, not here.
 */
export function searchReducer(state: SearchState, action: SearchAction): SearchState {
	switch (action.type) {
		case 'started':
			return {status: 'loading', host: action.host};
		case 'partial':
			if (state.status === 'loading') {
				return {status: 'success', result: action.result, related: null, languages: initialLanguagesState, older: initialOlderArtState};
			}
			// A later partial result replaces the previous one.
			return state.status === 'success' && !state.result.isComplete ? {...state, result: action.result} : state;
		case 'progress':
			return state.status === 'success' && (!state.result.isComplete || state.languages.running || state.older.isRunning)
				? {...state, related: action.progress}
				: state;
		case 'succeeded':
			return {status: 'success', result: action.result, related: null, languages: initialLanguagesState, older: initialOlderArtState};
		case 'failed':
			return {status: 'error', error: action.error};
		case 'cancelled':
			if (state.status === 'loading') return initialSearchState;
			if (state.status !== 'success') return state;
			// Stopping the search for related images keeps what was already found.
			if (!state.result.isComplete) {
				return {...state, result: {...state.result, isComplete: true}, related: null};
			}
			if (state.older.isRunning) return {...state, related: null, older: {...state.older, isRunning: false}};
			return state.languages.running ? {...state, related: null, languages: {...state.languages, running: null}} : state;
		case 'languagesStarted':
			if (state.status !== 'success' || !state.result.isComplete || state.languages.running || state.older.isRunning) return state;
			return {...state, related: null, languages: {...state.languages, running: action.locales, blocked: false, added: null, error: null}};
		case 'languagesSucceeded': {
			if (state.status !== 'success' || !state.languages.running) return state;
			// After a refusal or a stop, it is not known which stores were read in full: they can be read again.
			const searched = action.blocked || action.stopped ? state.languages.searched : [...new Set([...state.languages.searched, ...action.locales])];
			return {
				...state,
				result: action.result,
				related: null,
				languages: {
					searched,
					running: null,
					blocked: action.blocked,
					added: action.result.assets.length - state.result.assets.length,
					hidden: state.languages.hidden,
					error: null,
				},
			};
		}
		case 'languagesFailed':
			if (state.status !== 'success' || !state.languages.running) return state;
			return {...state, related: null, languages: {...state.languages, running: null, error: action.error}};
		case 'languagesVisibility': {
			if (state.status !== 'success') return state;
			const hidden = new Set(state.languages.hidden);
			for (const locale of action.locales) {
				if (action.visible) hidden.delete(locale);
				else hidden.add(locale);
			}
			return {...state, languages: {...state.languages, hidden: [...hidden]}};
		}
		case 'olderStarted':
			if (state.status !== 'success' || !state.result.isComplete || state.languages.running || state.older.isRunning) return state;
			return {
				...state,
				related: null,
				older: {
					...state.older,
					isRunning: true,
					fullSearchStarted: state.older.fullSearchStarted || !action.range,
					range: action.range ?? null,
					blocked: false,
					incomplete: false,
					assetsBefore: state.result.assets.length,
					attemptedStores: [...new Set([...state.older.attemptedStores, ...action.locales])],
					error: null,
				},
			};
		case 'olderPartial':
			// The images found so far, while the search goes on.
			return state.status === 'success' && state.older.isRunning ? {...state, result: action.result} : state;
		case 'olderSucceeded':
			if (state.status !== 'success' || !state.older.isRunning) return state;
			return {
				...state,
				result: action.result,
				related: null,
				older: {
					isRunning: false,
					// After a refusal, a stop or sources left unread, the search can run again. A range
					// of days is not every month.
					searched: state.older.searched || (state.older.range === null && !action.blocked && !action.stopped && !action.incomplete),
					fullSearchStarted: state.older.fullSearchStarted,
					range: state.older.range,
					blocked: action.blocked,
					// A new search after an incomplete one adds to the images found before.
					added: (state.older.added ?? 0) + action.result.assets.length - state.older.assetsBefore,
					incomplete: Boolean(action.incomplete),
					assetsBefore: state.older.assetsBefore,
					searchedStores: action.completeLocales ? [...new Set([...state.older.searchedStores, ...action.completeLocales])] : state.older.searchedStores,
					attemptedStores: state.older.attemptedStores,
					error: null,
				},
			};
		case 'olderFailed':
			if (state.status !== 'success' || !state.older.isRunning) return state;
			return {...state, related: null, older: {...state.older, isRunning: false, error: action.error}};
	}
}

/**
 * Stores of other languages whose older art belongs to the result: the stores searched in other
 * languages whose images are shown. The store of the page is always searched, apart from them.
 * @param languages - State of the search in other languages.
 * @param pageLocale - Store of the page, if known.
 */
export function olderArtStores(languages: LanguagesState, pageLocale: string | null): string[] {
	return languages.searched.filter((locale) => locale !== pageLocale && !languages.hidden.includes(locale));
}

/**
 * Stores whose older art is not read in full yet: the stores shown after the last search, and
 * those whose archive did not answer in full.
 * @param stores - Result of {@link olderArtStores}.
 */
export function storesWithoutOlderArt(stores: readonly string[], older: OlderArtState): string[] {
	return stores.filter((locale) => !older.searchedStores.includes(locale));
}

/**
 * Stores to search for older art without asking, after the user already searched it: once the
 * user shows another store (a search in other languages, a store shown again), its older art is
 * searched too, like the art of the other stores. Each store is searched this way once: a store
 * whose search stopped or failed waits for the user, so a busy archive is not asked again and again.
 * @param stores - Result of {@link olderArtStores}.
 * @returns Every store to read (the ones read in full cost no request), or none.
 */
export function storesToSearchAutomatically(stores: readonly string[], older: OlderArtState): string[] {
	// After a search of a range of days alone, the user did not ask for every month of a store.
	if (!older.fullSearchStarted || older.added === null || older.isRunning || older.blocked || older.error) return [];
	return stores.some((locale) => !older.attemptedStores.includes(locale)) ? [...stores] : [];
}
