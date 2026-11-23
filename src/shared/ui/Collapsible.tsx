import {type ReactNode, useLayoutEffect, useRef, useState} from 'react';

/** Props of {@link Collapsible}. */
export interface CollapsibleProps {
	readonly isOpen: boolean;
	/** Id of the content, for the `aria-controls` of the button that folds it. */
	readonly id?: string;
	readonly className?: string;
	readonly children: ReactNode;
}

/** Used when the motion tokens of `tokens.css` cannot be read. */
const FALLBACK_DURATION_MS = 240;
const FALLBACK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Content that folds and unfolds smoothly: its height goes from 0 to its full height (or back)
 * while it fades, with the `--motion-base` duration and the `--ease-out` curve of `tokens.css`.
 *
 * Folded content is `hidden`, so it is out of the tab order and of the accessibility tree. The
 * content is clipped only during the animation, so focus outlines are never cut when it is
 * open. A new toggle in the middle of an animation starts from the current height. Users who
 * ask for reduced motion get the change at once.
 */
export function Collapsible({isOpen, id, className, children}: CollapsibleProps) {
	const ref = useRef<HTMLDivElement>(null);
	// Only the first render sets `hidden`; after that the effect owns it, so React never fights it.
	const [startsHidden] = useState(!isOpen);
	const running = useRef<Animation | null>(null);
	const isFirstRender = useRef(true);

	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		if (isFirstRender.current) {
			isFirstRender.current = false;
			return;
		}
		// The height reached so far, read before the running animation is stopped.
		const from = element.hidden ? 0 : element.getBoundingClientRect().height;
		running.current?.cancel();
		running.current = null;
		if (!canAnimate(element)) {
			element.hidden = !isOpen;
			return;
		}

		element.hidden = false;
		const to = isOpen ? element.scrollHeight : 0;
		const style = getComputedStyle(element);
		const animation = element.animate(
			[
				{height: `${from}px`, opacity: isOpen ? 0 : 1},
				{height: `${to}px`, opacity: isOpen ? 1 : 0},
			],
			{
				duration: Number.parseFloat(style.getPropertyValue('--motion-base')) || FALLBACK_DURATION_MS,
				easing: style.getPropertyValue('--ease-out').trim() || FALLBACK_EASING,
			},
		);
		element.style.overflow = 'hidden';
		running.current = animation;
		animation.addEventListener('finish', () => {
			element.style.overflow = '';
			if (!isOpen) element.hidden = true;
			running.current = null;
		});
		animation.addEventListener('cancel', () => {
			element.style.overflow = '';
		});
	}, [isOpen]);

	return (
		<div ref={ref} id={id} className={className} hidden={startsHidden}>
			{children}
		</div>
	);
}

/** The browser can animate elements and the user did not ask for reduced motion. */
function canAnimate(element: HTMLElement): boolean {
	return typeof element.animate === 'function' && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
