import {IMAGE_SORT_ORDERS, type ImageSortOrder} from '../../core/services/ImageAnalysisService.ts';
import {IMAGE_GROUPINGS, type ImageGrouping} from '../gallery/grouping.ts';

/** Choices that change how results are shown, remembered between visits when the user allows it. */
export interface UserPreferences {
	/** Saves the preferences in this browser. When off, nothing is stored and choices last one visit. */
	readonly remember: boolean;
	/** Order of the images inside each section. */
	readonly sortOrder: ImageSortOrder;
	/** Groups of the images inside each section, under a heading each. */
	readonly groupBy: ImageGrouping;
	/** Also searches the art of the add-ons (DLC) in the stores of other languages. */
	readonly languageAddOns: boolean;
	/** Folds the sections of the add-ons (DLC) when results appear. */
	readonly collapseAddOns: boolean;
	/** Selects the art of the add-ons when results appear. */
	readonly selectAddOns: boolean;
	/** Shows the copies of the same picture instead of hiding them. */
	readonly showDuplicates: boolean;
	/** Keeps the section index unfolded. */
	readonly showIndex: boolean;
	/** Adds `sources.txt` to the ZIP file. */
	readonly includeSourceList: boolean;
}

/** Preferences of a first visit. */
export const DEFAULT_PREFERENCES: UserPreferences = {
	remember: true,
	sortOrder: 'aspectRatio',
	groupBy: 'none',
	languageAddOns: true,
	collapseAddOns: false,
	selectAddOns: false,
	showDuplicates: false,
	showIndex: true,
	includeSourceList: true,
};

/**
 * Version of the stored format. Version 2 changed the default of `collapseAddOns` (every section
 * now starts unfolded), so the value stored by older versions is replaced with the new default.
 */
export const PREFERENCES_VERSION = 2;

const BOOLEAN_KEYS = [
	'remember',
	'languageAddOns',
	'collapseAddOns',
	'selectAddOns',
	'showDuplicates',
	'showIndex',
	'includeSourceList',
] as const satisfies readonly (keyof UserPreferences)[];

/**
 * Reads stored preferences defensively: unknown fields are ignored and every missing or invalid
 * field gets its default, so an old or edited value never breaks the app.
 * @param value - Parsed JSON, of any shape.
 */
export function parsePreferences(value: unknown): UserPreferences {
	if (typeof value !== 'object' || value === null) return DEFAULT_PREFERENCES;
	const stored = value as Record<string, unknown>;
	// Versions before 2 saved the old default (folded add-ons) without the user choosing it.
	const isCurrentVersion = stored.version === PREFERENCES_VERSION;
	const booleans = Object.fromEntries(
		BOOLEAN_KEYS.map((key) => {
			const isOutdated = key === 'collapseAddOns' && !isCurrentVersion;
			return [key, typeof stored[key] === 'boolean' && !isOutdated ? stored[key] : DEFAULT_PREFERENCES[key]];
		}),
	) as Pick<UserPreferences, (typeof BOOLEAN_KEYS)[number]>;
	const sortOrder = (IMAGE_SORT_ORDERS as readonly unknown[]).includes(stored.sortOrder)
		? (stored.sortOrder as ImageSortOrder)
		: DEFAULT_PREFERENCES.sortOrder;
	const groupBy = (IMAGE_GROUPINGS as readonly unknown[]).includes(stored.groupBy) ? (stored.groupBy as ImageGrouping) : DEFAULT_PREFERENCES.groupBy;
	return {...booleans, sortOrder, groupBy};
}

const STORAGE_KEY = 'game-art-downloader.preferences';

/**
 * Keeps the preferences in `localStorage`. Storage can be unavailable (private mode, blocked
 * site data…), so every access is guarded and failures are ignored.
 */
export const preferencesStore = {
	load(): UserPreferences {
		try {
			const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
			return raw ? parsePreferences(JSON.parse(raw)) : DEFAULT_PREFERENCES;
		} catch {
			return DEFAULT_PREFERENCES;
		}
	},

	/** Saves the preferences, or removes them when the user does not want them remembered. */
	save(preferences: UserPreferences): void {
		try {
			if (preferences.remember) globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({
				...preferences,
				version: PREFERENCES_VERSION
			}));
			else globalThis.localStorage?.removeItem(STORAGE_KEY);
		} catch {
			// Storage unavailable: the preferences simply last for this visit.
		}
	},
};
