import type {ImageProvider, ProviderDescriptor} from '../core/ports/ImageProvider.ts';
import {MyNintendoStoreProvider} from './nintendo/MyNintendoStoreProvider.ts';
import {NintendoEshopProvider} from './nintendo/NintendoEshopProvider.ts';
import {NintendoWebsiteProvider} from './nintendo/NintendoWebsiteProvider.ts';
import {PlayStationStoreProvider} from './playstation/PlayStationStoreProvider.ts';
import {PlayStationWebsiteProvider} from './playstation/PlayStationWebsiteProvider.ts';
import {SteamStoreProvider} from './steam/SteamStoreProvider.ts';

/**
 * Every supported website, in priority order. **This is the extension point of the app.**
 *
 * To support a new site, implement `ImageProvider` (usually by extending `HtmlPageProvider`)
 * and add an instance here. The search box, the extraction use case and the proxy
 * allow-list pick it up automatically.
 *
 * Providers must stay side-effect free and runtime-agnostic (no DOM APIs, no
 * `import.meta.env`): this module is also imported by `vite.config.ts` and by the
 * Cloudflare Worker in `proxy/`.
 */
export const imageProviders: readonly ImageProvider[] = [
	new PlayStationStoreProvider(),
	new PlayStationWebsiteProvider(),
	new NintendoWebsiteProvider(),
	new MyNintendoStoreProvider(),
	new NintendoEshopProvider(),
	new SteamStoreProvider(),
];

/**
 * Hosts the CORS proxy may contact: every page host and asset host of the given providers.
 * @param providers - Provider descriptors, usually {@link imageProviders}.
 */
export function collectProxyHosts(providers: readonly ProviderDescriptor[]): string[] {
	return [...new Set(providers.flatMap(({pageHosts, assetHosts}) => [...pageHosts, ...assetHosts]))];
}
