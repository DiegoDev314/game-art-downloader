import {flushSync} from 'react-dom';

/**
 * Applies a state change that moves much of the page (images shown or hidden, another order…)
 * with a view transition: the old page cross-fades into the new one instead of jumping (see
 * `::view-transition-*` in `global.css`).
 *
 * The update runs at once, without a transition, when the browser has no view transitions or
 * when the user asks for reduced motion.
 * @param update - The state change. It is applied synchronously inside the transition.
 */
export function withViewTransition(update: () => void): void {
	const canTransition =
		typeof document !== 'undefined' &&
		typeof document.startViewTransition === 'function' &&
		!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
	if (!canTransition) {
		update();
		return;
	}
	document.startViewTransition(() => {
		flushSync(update);
	});
}
