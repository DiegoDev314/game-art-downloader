import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, updated when it changes (window resized, device rotated…).
 * @param query - Media query, e.g. `(min-width: 64rem)`.
 * @returns `false` where `matchMedia` is not available.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = globalThis.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => globalThis.matchMedia?.(query).matches ?? false,
    () => false,
  );
}
