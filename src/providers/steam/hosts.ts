/** Host names of the Steam store, its APIs and its image CDNs. */
export const STEAM_HOSTS = {
	/** Steam store: the pages that the user links to. The provider reads its JSON API only (`/api/appdetails`). */
	store: 'store.steampowered.com',
	/** Steam Web API (`IStoreBrowseService`), which describes the art of each store item. */
	api: 'api.steampowered.com',
	/** Current CDN of the store art (`/store_item_assets/steam/apps/<appid>/…`). */
	assets: 'shared.akamai.steamstatic.com',
} as const;

/** Base URL of the store art on the current CDN: the API gives paths relative to it. */
export const STEAM_ASSET_BASE = `https://${STEAM_HOSTS.assets}/store_item_assets/`;

/**
 * Former CDNs of the store art, with the folder of the art on each one. They are only reached
 * through the Internet Archive, which captured the files that they served over the years.
 */
export const STEAM_LEGACY_ASSET_FOLDERS: readonly {readonly host: string; readonly folder: string}[] = [
	// 2014 to 2021.
	{host: 'steamcdn-a.akamaihd.net', folder: 'steam/apps/'},
	// 2021 to 2024.
	{host: 'cdn.akamai.steamstatic.com', folder: 'steam/apps/'},
	{host: 'cdn.cloudflare.steamstatic.com', folder: 'steam/apps/'},
	// Since 2024: the current CDN.
	{host: STEAM_HOSTS.assets, folder: 'store_item_assets/steam/apps/'},
];

/** Hosts of the images that the provider returns, archived ones included. */
export const STEAM_ASSET_HOSTS: readonly string[] = [...new Set(STEAM_LEGACY_ASSET_FOLDERS.map(({host}) => host))];
