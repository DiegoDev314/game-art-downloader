import type { AppError } from '../../core/domain/AppError.ts';
import type { ExtractionResult } from '../../core/domain/ExtractionResult.ts';

/** State of the search (a small state machine: idle → loading → success | error). */
export type SearchState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly host: string }
  | { readonly status: 'success'; readonly result: ExtractionResult }
  | { readonly status: 'error'; readonly error: AppError };

/** Events that move the search from one state to another. */
export type SearchAction =
  | { readonly type: 'started'; readonly host: string }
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
    case 'succeeded':
      return { status: 'success', result: action.result };
    case 'failed':
      return { status: 'error', error: action.error };
    case 'cancelled':
      return state.status === 'loading' ? initialSearchState : state;
  }
}
