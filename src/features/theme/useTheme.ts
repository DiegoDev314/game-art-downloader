import {useCallback, useEffect, useState} from 'react';
import {applyTheme, systemTheme, type Theme, themePreference, watchSystemTheme} from './theme.ts';

/** The theme shown and a way to switch it. */
export interface ThemeControl {
	/** Theme shown now: the one the user chose, or the one of the system. */
	readonly theme: Theme;
	/** Switches between the light and the dark theme, and remembers the choice. */
	readonly toggle: () => void;
}

/**
 * Theme of the interface. It follows the system until the user switches it; the choice is then
 * remembered in this browser.
 */
export function useTheme(): ThemeControl {
	const [chosen, setChosen] = useState<Theme | null>(() => themePreference.load());
	const [system, setSystem] = useState<Theme>(() => systemTheme());

	useEffect(() => watchSystemTheme(setSystem), []);
	useEffect(() => applyTheme(chosen), [chosen]);

	const theme = chosen ?? system;
	const toggle = useCallback(() => {
		const next: Theme = theme === 'dark' ? 'light' : 'dark';
		themePreference.save(next);
		setChosen(next);
	}, [theme]);

	return {theme, toggle};
}
