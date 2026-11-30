/** Colour themes of the interface. */
export const THEMES = ['light', 'dark'] as const;

/** One of {@link THEMES}. */
export type Theme = (typeof THEMES)[number];

/** Key of the chosen theme in `localStorage`. `index.html` reads it too, before the app starts. */
export const THEME_STORAGE_KEY = 'game-art-downloader.theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Tells whether a value is one of {@link THEMES}. */
export function isTheme(value: unknown): value is Theme {
	return (THEMES as readonly unknown[]).includes(value);
}

/**
 * Remembers the theme that the user chose. Without a choice, the theme follows the system.
 * Storage can be unavailable (private mode, blocked site data…), so every access is guarded.
 */
export const themePreference = {
	/** The chosen theme, or `null` when the user did not choose one. */
	load(): Theme | null {
		try {
			const stored = globalThis.localStorage?.getItem(THEME_STORAGE_KEY);
			return isTheme(stored) ? stored : null;
		} catch {
			return null;
		}
	},

	save(theme: Theme): void {
		try {
			globalThis.localStorage?.setItem(THEME_STORAGE_KEY, theme);
		} catch {
			// Storage unavailable: the choice lasts for this visit only.
		}
	},
};

/** Theme of the system (operating system or browser). */
export function systemTheme(): Theme {
	return globalThis.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
}

/**
 * Calls `listener` when the theme of the system changes.
 * @returns A function that stops listening.
 */
export function watchSystemTheme(listener: (theme: Theme) => void): () => void {
	const query = globalThis.matchMedia?.(DARK_QUERY);
	if (!query) return () => undefined;
	const onChange = (event: MediaQueryListEvent) => listener(event.matches ? 'dark' : 'light');
	query.addEventListener('change', onChange);
	return () => query.removeEventListener('change', onChange);
}

/**
 * Shows the page in a theme: `data-theme` on the root element selects the colour scheme of the
 * design tokens (`light-dark()`), and the `color-scheme` meta tag the scheme of the browser parts
 * (scroll bars, form controls).
 * @param theme - Theme to force, or `null` to follow the system.
 */
export function applyTheme(theme: Theme | null): void {
	const root = globalThis.document?.documentElement;
	if (!root) return;
	if (theme) root.dataset.theme = theme;
	else delete root.dataset.theme;
	globalThis.document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme ?? 'light dark');
}
