import type { AppError } from '../../core/domain/AppError.ts';
import type { ExtractionResult } from '../../core/domain/ExtractionResult.ts';
import type { RelatedProgress } from '../../core/ports/ImageProvider.ts';

/**
 * State of the search (a small state machine: idle → loading → success | error).
 *
 * `success` starts with the partial result (the images of the game itself) while the related
 * images (add-ons) are still being found; `related` then tells how far that search is. The
 * state stays `success` when the final result replaces the partial one.
 */
export type SearchState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly host: string }
  | { readonly status: 'success'; readonly result: ExtractionResult; readonly related: RelatedProgress | null }
  | { readonly status: 'error'; readonly error: AppError };

/** Events that move the search from one state to another. */
export type SearchAction =
  | { readonly type: 'started'; readonly host: string }
  | { readonly type: 'partial'; readonly result: ExtractionResult }
  | { readonly type: 'progress'; readonly progress: RelatedProgress }
  | { readonly type: 'succeeded'; readonly result: ExtractionResult }
  | { readonly type: 'failed'; readonly error: AppError }
  | { readonly type: 'cancelled' };

/** State before the first search. */
export const initialSearchState: SearchState = { status: 'idle' };

/**
 * Pure transition function of the search state machine.
 * Results that arrive after a cancellation are ignored by the hook, not here.
 */
export function searchReducer(state: SearchState, action: SearchAction): SearchState {
  switch (action.type) {
    case 'started':
      return { status: 'loading', host: action.host };
    case 'partial':
      return state.status === 'loading' ? { status: 'success', result: action.result, related: null } : state;
    case 'progress':
      return state.status === 'success' && !state.result.isComplete ? { ...state, related: action.progress } : state;
    case 'succeeded':
      return { status: 'success', result: action.result, related: null };
    case 'failed':
      return { status: 'error', error: action.error };
    case 'cancelled':
      if (state.status === 'loading') return initialSearchState;
      // Stopping the search for related images keeps what was already found.
      if (state.status === 'success' && !state.result.isComplete) {
        return { status: 'success', result: { ...state.result, isComplete: true }, related: null };
      }
      return state;
  }
}
