import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useServices } from '../../app/useServices.ts';
import { AppError } from '../../core/domain/AppError.ts';
import { parseUserUrl } from '../../core/utils/url.ts';
import { initialSearchState, searchReducer, type SearchState } from './searchReducer.ts';
import { writeSharedPageUrl } from './shareLink.ts';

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
}

/**
 * Runs the extraction use case and tracks its state.
 *
 * The images of the game are shown as soon as they are known; the related images (add-ons)
 * replace that partial result when they are ready. Only the latest search can update the
 * state, so slow, outdated responses are discarded. The searched page is written to the
 * address bar, so the address can be shared or reloaded.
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
      const isCurrent = () => controllerRef.current === controller;
      dispatch({ type: 'started', host: hostForStatus(input) });
      writeSharedPageUrl(input.trim());

      extraction
        .extract(input, controller.signal, {
          onPartialResult: (result) => {
            if (isCurrent()) dispatch({ type: 'partial', result });
          },
          onRelatedProgress: (progress) => {
            if (isCurrent()) dispatch({ type: 'progress', progress });
          },
        })
        .then((result) => {
          if (isCurrent()) dispatch({ type: 'succeeded', result });
        })
        .catch((error: unknown) => {
          const appError = AppError.from(error);
          if (isCurrent() && appError.code !== 'aborted') dispatch({ type: 'failed', error: appError });
        })
        .finally(() => {
          if (isCurrent()) controllerRef.current = null;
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
