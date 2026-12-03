import type {AppError} from '../../core/domain/AppError.ts';
import type {ExtractionResult, RelatedProgress} from '../../core/domain/ExtractionResult.ts';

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
	/** `true` once a search ran to its end: it is not offered again. */
	readonly searched: boolean;
	/** `true` when a source refused the requests during the last search, which then stopped. */
	readonly blocked: boolean;
	/** Images that the last search added to the result, or `null` before the first search. */
	readonly added: number | null;
	/** Unexpected failure of the last search, if any. */
	readonly error: AppError | null;
}

/** Older art state of a new result: nothing searched yet. */
export const initialOlderArtState: OlderArtState = {isRunning: false, searched: false, blocked: false, added: null, error: null};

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
	| { readonly type: 'olderStarted' }
	| {
	readonly type: 'olderSucceeded';
	readonly result: ExtractionResult;
	readonly blocked: boolean;
	/** `true` when the user stopped the search early, keeping what it found. */
	readonly stopped: boolean;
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
			return {...state, related: null, older: {...state.older, isRunning: true, blocked: false, added: null, error: null}};
		case 'olderSucceeded':
			if (state.status !== 'success' || !state.older.isRunning) return state;
			return {
				...state,
				result: action.result,
				related: null,
				older: {
					isRunning: false,
					// After a refusal or a stop, the search can run again.
					searched: state.older.searched || (!action.blocked && !action.stopped),
					blocked: action.blocked,
					added: action.result.assets.length - state.result.assets.length,
					error: null,
				},
			};
		case 'olderFailed':
			if (state.status !== 'success' || !state.older.isRunning) return state;
			return {...state, related: null, older: {...state.older, isRunning: false, error: action.error}};
	}
}
