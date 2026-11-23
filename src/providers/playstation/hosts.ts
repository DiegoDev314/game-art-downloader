import {isPlayStationLocale} from './storeLocales.ts';

/** Host names of the PlayStation sites and image CDNs. */
export const PLAYSTATION_HOSTS = {
	/** PlayStation Store web shop. */
	store: 'store.playstation.com',
	/** PlayStation.com, the editorial site. */
	website: ['www.playstation.com', 'playstation.com'],
	/** CDN of the PlayStation Store artwork (covers, screenshots…). */
	imageApi: 'image.api.playstation.com',
	/** Adobe Scene7 CDN used by PlayStation.com. */
	gmedia: 'gmedia.playstation.com',
} as const;

/**
 * Store and site locales use the `xx-yy` form (`es-es`, `pt-br`, `ja-jp`…).
 * @param locale - BCP 47 tag of the interface language.
 * @returns The matching PlayStation locale segment, defaulting to `en-gb`.
 */
export function toPlayStationLocale(locale: string): string {
	const normalized = locale.toLowerCase();
	return isPlayStationLocale(normalized) ? normalized : 'en-gb';
}
