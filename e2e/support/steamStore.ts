import {APP_DETAILS, DLC_ITEMS_ENGLISH, GAME_ITEMS_ENGLISH} from '../../src/providers/steam/__fixtures__/api.ts';
import {appDetailsUrl, storeItemsUrl} from '../../src/providers/steam/storeApi.ts';
import {legacyArtUrl} from '../../src/providers/steam/storeImages.ts';

/** Cyberpunk 2077, the game of the Steam fixtures. */
export const STEAM_GAME_URL = 'https://store.steampowered.com/app/1091500/Cyberpunk_2077/';

const GAME = '1091500';
const DLC = ['2138330', '1495710', '2060310'];
const LAST_MODIFIED = '1794474878';

/** Answers of the Steam API for a search of {@link STEAM_GAME_URL} in English, by request URL. */
export const STEAM_API_ANSWERS: Readonly<Record<string, string>> = {
	[storeItemsUrl([GAME], 'english')]: JSON.stringify(GAME_ITEMS_ENGLISH),
	[appDetailsUrl(GAME)]: JSON.stringify(APP_DETAILS),
	[storeItemsUrl(DLC, 'english')]: JSON.stringify(DLC_ITEMS_ENGLISH),
};

/** The only logo files that exist: the store has no logo for other languages. */
export const STEAM_LOGOS: ReadonlySet<string> = new Set([
	legacyArtUrl(GAME, 'logo_2x.png', LAST_MODIFIED),
	legacyArtUrl(GAME, 'logo.png', LAST_MODIFIED),
]);

/** Request of the store items of the game: the first request of a search. */
export const STEAM_GAME_ITEMS_URL = storeItemsUrl([GAME], 'english');
