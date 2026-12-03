import {AppError} from '../../core/domain/AppError.ts';
import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import type {AddOnReference, DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {ExtractionContext, ImageProvider} from '../../core/ports/ImageProvider.ts';
import {STEAM_ASSET_HOSTS, STEAM_HOSTS} from './hosts.ts';
import {steamLanguageForInterface, steamLanguageOfUrl, steamStoreLocale} from './languages.ts';
import {SteamOlderArtSearch} from './olderArt.ts';
import {SteamLanguageSearch} from './regionalImages.ts';
import {activeSeasonalNumber, storeItemImages} from './storeImages.ts';
import {findLogo, readDlcIds, readStoreItems} from './storeRequests.ts';

/** Store pages of an app: `/app/<appid>/<slug>/`, also behind the age check. */
const APP_PATH = /^\/(?:agecheck\/)?app\/(\d+)(?:\/|$)/i;

/** Most DLC read, as for the PlayStation Store: some games have more than a hundred. */
export const MAX_STEAM_DLC = 48;

/** Cyberpunk 2077, used by the "Try an example": it has seasonal art, localised art and DLC. */
const EXAMPLE_APP = {appid: '1091500', slug: 'Cyberpunk_2077'};

/**
 * Reads Steam store links (`store.steampowered.com/app/<appid>/…`) through the public Steam API,
 * not the store page: `IStoreBrowseService/GetItems` describes the store and library art and the
 * screenshots of the game and of its DLC, in the language of the link (`?l=<language>`, English
 * by default). The library logo, which the API does not describe, is found at its fixed path.
 *
 * The result can also search the art of the other languages of the store, and older art (past
 * seasonal art and former versions archived by the Internet Archive). A Wayback Machine snapshot
 * of a store page is refused: the API has no past, and the store replaced its old files in place,
 * so the older art search is the way to the past.
 */
export class SteamStoreProvider implements ImageProvider {
	readonly id = 'steam-store';
	readonly displayName = 'Steam';
	readonly pageHosts: readonly string[] = [STEAM_HOSTS.store, STEAM_HOSTS.api];
	readonly assetHosts: readonly string[] = STEAM_ASSET_HOSTS;

	exampleUrl(locale: string): string {
		const language = steamLanguageForInterface(locale);
		const query = language === 'english' ? '' : `?l=${language}`;
		return `https://${STEAM_HOSTS.store}/app/${EXAMPLE_APP.appid}/${EXAMPLE_APP.slug}/${query}`;
	}

	canHandle(url: URL): boolean {
		return url.hostname === STEAM_HOSTS.store && APP_PATH.test(url.pathname);
	}

	async extract(url: URL, context: ExtractionContext): Promise<ProviderResult> {
		if (context.isArchive) {
			throw new AppError('unsupportedPage', 'Steam pages are read through the API, which has no snapshots', {host: url.hostname});
		}
		const [, appid = ''] = APP_PATH.exec(url.pathname) ?? [];
		const language = steamLanguageOfUrl(url);
		const {signal} = context;

		const [game] = await readStoreItems(context, [appid], language);
		if (!game) return {title: null, images: []};
		const logo = await findLogo(context, appid, language, game.art?.lastModified);
		const addOns: AddOnReference[] = [];
		const searches = {
			languageSearch: new SteamLanguageSearch({appid, pageLocale: steamStoreLocale(language), addOns}),
			olderArtSearch: new SteamOlderArtSearch({appid, activeSeasonal: activeSeasonalNumber(game)}),
		};
		const images: DiscoveredImage[] = [...storeItemImages(game), ...(logo ? [logo] : [])];
		context.onPartialResult?.({title: game.name, images: [...images], ...searches});

		const dlcIds = (await readDlcIds(context, appid)).slice(0, MAX_STEAM_DLC);
		if (dlcIds.length > 0) {
			context.onRelatedProgress?.({stage: 'addOns', done: 0, total: dlcIds.length});
			try {
				const items = await readStoreItems(context, dlcIds, language, (done, total) =>
					context.onRelatedProgress?.({stage: 'addOns', done: Math.round((done / total) * dlcIds.length), total: dlcIds.length}),
				);
				for (const item of items) {
					const addOn: AddOnReference = {
						id: `dlc:${item.appid}`,
						name: item.name ?? item.appid,
						pageUrl: `https://${STEAM_HOSTS.store}/app/${item.appid}/`,
					};
					addOns.push(addOn);
					images.push(...storeItemImages(item, {addOn}));
				}
			} catch (error) {
				// The art of the game is enough without the DLC.
				signal?.throwIfAborted();
				if (error instanceof AppError && error.code === 'aborted') throw error;
			}
		}
		return {title: game.name, images, ...searches};
	}
}
