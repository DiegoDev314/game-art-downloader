import {useCallback, useEffect, useLayoutEffect, useReducer, useRef} from 'react';
import {useServices} from '../../app/useServices.ts';
import {AppError} from '../../core/domain/AppError.ts';
import type {LanguageSearchRequest, OlderArtDateRange} from '../../core/domain/ExtractionResult.ts';
import {parseUserUrl} from '../../core/utils/url.ts';
import {initialSearchState, searchReducer, type SearchState} from './searchReducer.ts';
import {writeSharedPageUrl} from './shareLink.ts';

/** What {@link useImageSearch} exposes to components. */
export interface ImageSearch {
	readonly state: SearchState;
	/** Starts a search, cancelling the previous one if it is still running. */
	readonly search: (input: string) => void;
	/**
	 * Cancels the running search, if any. When the images of the game are already shown and
	 * only the related images (add-ons) are still loading, those images are kept.
	 */
	readonly cancel: () => void;
	/**
	 * Searches the art of the current result in the stores of other languages that the user
	 * picked. It does nothing while another search runs.
	 */
	readonly searchLanguages: (request: LanguageSearchRequest) => void;
	/** Ends the search in other languages early, keeping the images found until then. */
	readonly stopLanguages: () => void;
	/**
	 * Shows or hides the images of stores already searched. Nothing is downloaded again: the
	 * images stay in the result.
	 */
	readonly setLanguagesVisible: (locales: readonly string[], visible: boolean) => void;
	/**
	 * Searches older versions of the art of the current result: in the store of the page and, for
	 * a search by store, in the given stores of other languages. It does nothing while another
	 * search runs. With a range, only the archived pages of those days are read (every day,
	 * instead of one page per month).
	 */
	readonly searchOlderArt: (locales: readonly string[], range?: OlderArtDateRange) => void;
	/** Ends the search for older art early, keeping the images found until then. */
	readonly stopOlderArt: () => void;
}

/**
 * Runs the extraction use case and tracks its state.
 *
 * The images of the game are shown as soon as they are known; the related images (add-ons)
 * replace that partial result when they are ready. Only the latest search can update the
 * state, so slow, outdated responses are discarded. The searched page is written to the
 * address bar, so the address can be shared or reloaded.
 *
 * The art in other languages is searched only when the user asks for it, in the stores the user
 * picked, and so is older art; a new search cancels them.
 */
export function useImageSearch(): ImageSearch {
	const {extraction} = useServices();
	const [state, dispatch] = useReducer(searchReducer, initialSearchState);
	const controllerRef = useRef<AbortController | null>(null);
	const stopRef = useRef<AbortController | null>(null);
	const stateRef = useRef(state);
	// A layout effect runs before the effects of the components below, so one that starts a
	// search as soon as the state allows it (the older art of a store shown later) sees this state.
	useLayoutEffect(() => {
		stateRef.current = state;
	}, [state]);

	const search = useCallback(
		(input: string) => {
			controllerRef.current?.abort();
			const controller = new AbortController();
			controllerRef.current = controller;
			stopRef.current = null;
			const isCurrent = () => controllerRef.current === controller;
			dispatch({type: 'started', host: hostForStatus(input)});
			writeSharedPageUrl(input.trim());

			extraction
				.extract(input, controller.signal, {
					onPartialResult: (result) => {
						if (isCurrent()) dispatch({type: 'partial', result});
					},
					onRelatedProgress: (progress) => {
						if (isCurrent()) dispatch({type: 'progress', progress});
					},
				})
				.then((result) => {
					if (isCurrent()) dispatch({type: 'succeeded', result});
				})
				.catch((error: unknown) => {
					const appError = AppError.from(error);
					if (isCurrent() && appError.code !== 'aborted') dispatch({type: 'failed', error: appError});
				})
				.finally(() => {
					if (isCurrent()) controllerRef.current = null;
				});
		},
		[extraction],
	);

	const searchLanguages = useCallback(
		(request: LanguageSearchRequest) => {
			const current = stateRef.current;
			if (current.status !== 'success' || !current.result.isComplete || current.languages.running) return;
			if (controllerRef.current || request.locales.length === 0) return;
			const controller = new AbortController();
			const stop = new AbortController();
			controllerRef.current = controller;
			stopRef.current = stop;
			const isCurrent = () => controllerRef.current === controller;
			dispatch({type: 'languagesStarted', locales: request.locales});
			// The state is read again only when the next render runs: keep it in step now.
			stateRef.current = searchReducer(current, {type: 'languagesStarted', locales: request.locales});

			extraction
				.searchOtherLanguages(current.result, request, {
					signal: controller.signal,
					stopSignal: stop.signal,
					onRelatedProgress: (progress) => {
						if (isCurrent()) dispatch({type: 'progress', progress});
					},
				})
				.then(({result, blocked}) => {
					if (isCurrent()) {
						dispatch({type: 'languagesSucceeded', result, locales: request.locales, blocked, stopped: stop.signal.aborted});
					}
				})
				.catch((error: unknown) => {
					const appError = AppError.from(error);
					if (isCurrent() && appError.code !== 'aborted') dispatch({type: 'languagesFailed', error: appError});
				})
				.finally(() => {
					if (isCurrent()) {
						controllerRef.current = null;
						stopRef.current = null;
					}
				});
		},
		[extraction],
	);

	const searchOlderArt = useCallback((locales: readonly string[], range?: OlderArtDateRange) => {
		const current = stateRef.current;
		if (current.status !== 'success' || !current.result.isComplete || current.languages.running || current.older.isRunning) return;
		if (controllerRef.current) return;
		const controller = new AbortController();
		const stop = new AbortController();
		controllerRef.current = controller;
		stopRef.current = stop;
		const isCurrent = () => controllerRef.current === controller;
		const started = {type: 'olderStarted', locales, ...(range ? {range} : {})} as const;
		dispatch(started);
		stateRef.current = searchReducer(current, started);

		extraction
			.searchOlderArt(current.result, locales, {
				...(range ? {range} : {}),
				signal: controller.signal,
				stopSignal: stop.signal,
				onRelatedProgress: (progress) => {
					if (isCurrent()) dispatch({type: 'progress', progress});
				},
				onPartialResult: (result) => {
					if (isCurrent()) dispatch({type: 'olderPartial', result});
				},
			})
			.then(({result, blocked, incomplete, completeLocales}) => {
				if (isCurrent()) dispatch({type: 'olderSucceeded', result, blocked, incomplete, stopped: stop.signal.aborted, completeLocales});
			})
			.catch((error: unknown) => {
				const appError = AppError.from(error);
				if (isCurrent() && appError.code !== 'aborted') dispatch({type: 'olderFailed', error: appError});
			})
			.finally(() => {
				if (isCurrent()) {
					controllerRef.current = null;
					stopRef.current = null;
				}
			});
	}, [extraction]);

	const stopLanguages = useCallback(() => stopRef.current?.abort(), []);
	const setLanguagesVisible = useCallback(
		(locales: readonly string[], visible: boolean) => dispatch({type: 'languagesVisibility', locales, visible}),
		[],
	);

	const cancel = useCallback(() => {
		controllerRef.current?.abort();
		controllerRef.current = null;
		stopRef.current = null;
		dispatch({type: 'cancelled'});
	}, []);

	useEffect(() => () => controllerRef.current?.abort(), []);

	return {state, search, cancel, searchLanguages, stopLanguages, setLanguagesVisible, searchOlderArt, stopOlderArt: stopLanguages};
}

/** Host shown in the "Searching …" message; falls back to the raw input. */
function hostForStatus(input: string): string {
	try {
		return parseUserUrl(input).hostname;
	} catch {
		return input.trim();
	}
}
