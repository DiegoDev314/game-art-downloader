import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useServices } from '../../app/useServices.ts';
import { AppError } from '../../core/domain/AppError.ts';
import { parseUserUrl } from '../../core/utils/url.ts';
import { initialSearchState, searchReducer, type SearchState } from './searchReducer.ts';

/** What {@link useImageSearch} exposes to components. */
export interface ImageSearch {
  readonly state: SearchState;
  /** Starts a search, cancelling the previous one if it is still running. */
  readonly search: (input: string) => void;
  /** Cancels the running search, if any. */
  readonly cancel: () => void;
}

/**
 * Runs the extraction use case and tracks its state.
 * Only the latest search can update the state, so slow, outdated responses are discarded.
 */
export function useImageSearch(): ImageSearch {
  const { extraction } = useServices();
  const [state, dispatch] = useReducer(searchReducer, initialSearchState);
  const controllerRef = useRef<AbortController | null>(null);

  const search = useCallback(
    (input: string) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      dispatch({ type: 'started', host: hostForStatus(input) });

      extraction
        .extract(input, controller.signal)
        .then((result) => {
          if (controllerRef.current === controller) dispatch({ type: 'succeeded', result });
        })
        .catch((error: unknown) => {
          const appError = AppError.from(error);
          if (controllerRef.current === controller && appError.code !== 'aborted') {
            dispatch({ type: 'failed', error: appError });
          }
        })
        .finally(() => {
          if (controllerRef.current === controller) controllerRef.current = null;
        });
    },
    [extraction],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: 'cancelled' });
  }, []);

  useEffect(() => () => controllerRef.current?.abort(), []);

  return { state, search, cancel };
}

/** Host shown in the "Searching …" message; falls back to the raw input. */
function hostForStatus(input: string): string {
  try {
    return parseUserUrl(input).hostname;
  } catch {
    return input.trim();
  }
}
