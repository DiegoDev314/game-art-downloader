import {afterEach, describe, expect, it, vi} from 'vitest';
import {applyTheme, isTheme, THEME_STORAGE_KEY, themePreference} from './theme.ts';

/** A minimal `localStorage`. */
function fakeStorage(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	return {getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value)};
}

afterEach(() => vi.unstubAllGlobals());

describe('theme', () => {
	it('recognises the themes', () => {
		expect(isTheme('dark')).toBe(true);
		expect(isTheme('light')).toBe(true);
		expect(isTheme('sepia')).toBe(false);
		expect(isTheme(null)).toBe(false);
	});

	it('remembers the chosen theme and ignores unknown values', () => {
		vi.stubGlobal('localStorage', fakeStorage());
		expect(themePreference.load()).toBeNull();
		themePreference.save('dark');
		expect(themePreference.load()).toBe('dark');
		vi.stubGlobal('localStorage', fakeStorage({[THEME_STORAGE_KEY]: 'sepia'}));
		expect(themePreference.load()).toBeNull();
	});

	it('works without storage and without a document', () => {
		vi.stubGlobal('localStorage', undefined);
		expect(themePreference.load()).toBeNull();
		expect(() => themePreference.save('light')).not.toThrow();
		expect(() => applyTheme('dark')).not.toThrow();
	});

	it('marks the root element with the chosen theme, and removes the mark to follow the system', () => {
		const meta = {setAttribute: vi.fn()};
		const root = {dataset: {} as Record<string, string>};
		vi.stubGlobal('document', {documentElement: root, querySelector: () => meta});
		applyTheme('dark');
		expect(root.dataset.theme).toBe('dark');
		expect(meta.setAttribute).toHaveBeenLastCalledWith('content', 'dark');
		applyTheme(null);
		expect(root.dataset.theme).toBeUndefined();
		expect(meta.setAttribute).toHaveBeenLastCalledWith('content', 'light dark');
	});
});
