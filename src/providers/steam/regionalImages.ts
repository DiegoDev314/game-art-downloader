import {isBlockedError} from '../../core/domain/AppError.ts';
import type {LanguageSearch, LanguageSearchContext, LanguageSearchOutcome, LanguageSearchRequest} from '../../core/domain/ExtractionResult.ts';
import type {AddOnReference, DiscoveredImage, ImageClassification} from '../../core/domain/ImageAsset.ts';
import {mapSettledWithConcurrency} from '../../core/utils/concurrency.ts';
import {STEAM_STORE_LOCALES, steamLanguageOfLocale} from './languages.ts';
import {storeItemImages} from './storeImages.ts';
import {findLogo, readStoreItems} from './storeRequests.ts';

/** Languages read at the same time. */
const LANGUAGE_CONCURRENCY = 3;

/** Kinds of art that most Steam games publish (for the notice of missing art). */
const STEAM_IMAGE_TYPES: readonly ImageClassification[] = [
	{category: 'cover', variant: 'wide'},
	{category: 'cover', variant: 'portrait'},
	{category: 'screenshot'},
	{category: 'logo'},
	{category: 'artwork', variant: 'background'},
];

/** The game to search, as the provider found it. */
export interface SteamGame {
	readonly appid: string;
	/** Store locale of the language of the page. */
	readonly pageLocale: string;
	/**
	 * DLC of the game, in the order of the page. The provider fills the list while it reads the
	 * DLC, so it is complete once the result is.
	 */
	readonly addOns: readonly AddOnReference[];
}

/**
 * Search of the art of a Steam game in the other languages of the store.
 *
 * The art of a store item can be localised per language: a capsule or a library logo with the
 * translated name, or a different picture. For each language, one `GetItems` request gives the
 * art of the game (and of its DLC, when asked) in that language, and `HEAD` requests look for
 * the localised library logo (`logo_<language>.png`). Files that are the same in every language
 * have the same URL, so only the localised ones are new.
 */
export class SteamLanguageSearch implements LanguageSearch {
	readonly pageLocale: string;
	readonly locales = STEAM_STORE_LOCALES;
	readonly expectedImageTypes = STEAM_IMAGE_TYPES;
	readonly #game: SteamGame;

	constructor(game: SteamGame) {
		this.#game = game;
		this.pageLocale = game.pageLocale;
	}

	async search({locales, includeAddOns}: LanguageSearchRequest, context: LanguageSearchContext): Promise<LanguageSearchOutcome> {
		const {signal, stopSignal, onProgress} = context;
		const {appid} = this.#game;
		const addOns = new Map(this.#game.addOns.map((addOn) => [addOn.id.replace(/^dlc:/, ''), addOn]));
		const appids = includeAddOns ? [appid, ...addOns.keys()] : [appid];
		const targets = locales.filter((locale) => locale !== this.pageLocale && steamLanguageOfLocale(locale));
		let done = 0;
		let blocked = false;
		onProgress?.({stage: 'languages', done, total: targets.length});

		const results = await mapSettledWithConcurrency(
			targets,
			LANGUAGE_CONCURRENCY,
			async (locale): Promise<DiscoveredImage[]> => {
				const language = steamLanguageOfLocale(locale);
				if (!language || blocked || stopSignal?.aborted) return [];
				try {
					const items = await readStoreItems(context, appids, language);
					const game = items.find((item) => item.appid === appid);
					const logo = await findLogo(context, appid, language, game?.art?.lastModified, locale);
					return [
						...items.flatMap((item) => {
							const addOn = item.appid === appid ? undefined : addOns.get(item.appid);
							return item.appid === appid || addOn ? storeItemImages(item, {locale, ...(addOn ? {addOn} : {})}) : [];
						}),
						...(logo ? [logo] : []),
					];
				} catch (error) {
					if (isBlockedError(error)) blocked = true;
					throw error;
				} finally {
					done += 1;
					onProgress?.({stage: 'languages', done, total: targets.length});
				}
			},
			signal,
		);
		return {
			images: results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
			blocked,
		};
	}
}
