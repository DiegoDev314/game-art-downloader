import {describe, expect, it} from 'vitest';
import {AppError} from '../../core/domain/AppError.ts';
import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {collectProxyHosts} from '../index.ts';
import {APP_DETAILS, DLC_ITEMS_ENGLISH, DLC_SOLR, GAME_ITEMS_ENGLISH, GAME_ITEMS_JAPANESE, ITEMS_SCHINESE} from './__fixtures__/api.ts';
import {steamLanguageForInterface, steamLanguageOfUrl} from './languages.ts';
import {SteamLanguageSearch} from './regionalImages.ts';
import {appDetailsUrl, dlcSolrUrl, parseStoreItems, storeItemsUrl} from './storeApi.ts';
import {activeSeasonalNumber, legacyArtUrl, screenshotSize} from './storeImages.ts';
import {SteamStoreProvider} from './SteamStoreProvider.ts';

const GAME = '1091500';
const DLC = ['2138330', '1495710', '2060310'];
const LAST_MODIFIED = '1794474878';
const ASSETS = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/';
const json = (value: unknown) => JSON.stringify(value);

/** Answers of a search of Cyberpunk 2077 in English, the logo included. */
function englishResponses(): Record<string, string | AppError> {
	return {
		[storeItemsUrl([GAME], 'english')]: json(GAME_ITEMS_ENGLISH),
		[legacyArtUrl(GAME, 'logo_2x.png', LAST_MODIFIED)]: 'png',
		[appDetailsUrl(GAME)]: json(APP_DETAILS),
		[storeItemsUrl(DLC, 'english')]: json(DLC_ITEMS_ENGLISH),
	};
}

describe('SteamStoreProvider', () => {
	const provider = new SteamStoreProvider();

	it('reads store links of apps, and nothing else', () => {
		for (const url of [
			'https://store.steampowered.com/app/1091500/Cyberpunk_2077/',
			'https://store.steampowered.com/app/1091500',
			'https://store.steampowered.com/app/1091500/?l=japanese',
			'https://store.steampowered.com/agecheck/app/1091500/',
		]) {
			expect(provider.canHandle(new URL(url)), url).toBe(true);
		}
		for (const url of [
			'https://store.steampowered.com/',
			'https://store.steampowered.com/bundle/28950/',
			'https://store.steampowered.com/sub/367653/',
			'https://steamcommunity.com/app/1091500',
			'https://store.steampowered.com/app/abc/',
		]) {
			expect(provider.canHandle(new URL(url)), url).toBe(false);
		}
	});

	it('gives an example in the language of the interface', () => {
		expect(provider.exampleUrl('en-GB')).toBe('https://store.steampowered.com/app/1091500/Cyberpunk_2077/');
		expect(provider.exampleUrl('ja-JP')).toBe('https://store.steampowered.com/app/1091500/Cyberpunk_2077/?l=japanese');
		expect(provider.exampleUrl('zh-CN')).toBe('https://store.steampowered.com/app/1091500/Cyberpunk_2077/?l=schinese');
		expect(steamLanguageForInterface('pt-BR')).toBe('brazilian');
		expect(steamLanguageForInterface('es-MX')).toBe('latam');
	});

	it('declares the API, the current CDN and the former CDNs, which are only read through the archive', () => {
		expect(collectProxyHosts([provider]).toSorted()).toEqual([
			'api.steampowered.com',
			'cdn.akamai.steamstatic.com',
			'cdn.cloudflare.steamstatic.com',
			'shared.akamai.steamstatic.com',
			'steamcdn-a.akamaihd.net',
			'store.steampowered.com',
		]);
	});

	it('reads the art of the game from the API: current and usual art, screenshots, logo, then the DLC', async () => {
		const http = new FakeHttpClient(englishResponses());
		const partials: ProviderResult[] = [];
		const progress: number[] = [];
		const result = await provider.extract(new URL('https://store.steampowered.com/app/1091500/Cyberpunk_2077/'), {
			http,
			onPartialResult: (partial) => partials.push(partial),
			onRelatedProgress: ({done}) => progress.push(done),
		});

		expect(result.title).toBe('Cyberpunk 2077');
		const game = result.images.filter((image) => !image.addOn);
		const byName = new Map(game.map((image) => [image.sourceName, image]));
		// The seasonal art that the store shows now, marked as such, and the usual art behind it.
		expect(byName.get('header_alt_assets_9_2x.jpg')).toMatchObject({
			category: 'cover',
			variant: 'wide',
			version: {kind: 'seasonal'},
			previewUrl: `${ASSETS}48a93d6445a67520ea49833c93dae8f2e68fc540/header_alt_assets_9.jpg?t=${LAST_MODIFIED}`,
			downloadUrl: `${ASSETS}48a93d6445a67520ea49833c93dae8f2e68fc540/header_alt_assets_9_2x.jpg?t=${LAST_MODIFIED}`,
			id: `${ASSETS}48a93d6445a67520ea49833c93dae8f2e68fc540/header_alt_assets_9_2x.jpg`,
		});
		expect(byName.get('header_2x.jpg')).toMatchObject({category: 'cover', variant: 'wide'});
		expect(byName.get('header_2x.jpg')?.version).toBeUndefined();
		expect(byName.get('library_capsule_2x.jpg')).toMatchObject({category: 'cover', variant: 'portrait'});
		expect(byName.get('hero_capsule_alt_assets_9_2x.jpg')).toMatchObject({category: 'cover', variant: 'portrait', version: {kind: 'seasonal'}});
		expect(byName.get('library_hero_2x.jpg')).toMatchObject({category: 'artwork', variant: 'background'});
		// The raw background, not the one that the page builds from it.
		expect(byName.get('page_bg_raw.jpg')).toMatchObject({category: 'artwork', variant: 'background'});
		expect(byName.has('page_bg_v6.jpg')).toBe(false);
		// Library capsule and hero are not seasonal: one image each.
		expect(game.filter(({sourceName}) => sourceName === 'library_capsule_2x.jpg')).toHaveLength(1);
		expect(byName.get('logo_2x.png')).toMatchObject({category: 'logo', downloadUrl: `${ASSETS}logo_2x.png?t=${LAST_MODIFIED}`});

		const screenshots = game.filter(({category}) => category === 'screenshot');
		// All-ages screenshots, then the mature ones.
		expect(screenshots.map(({sourceName}) => sourceName)).toEqual([
			'ss_2f649b68d579bf87011487d29bc4ccbfdd97d34f.jpg',
			'ss_900f9bda156599fcd235f08ffb64667f9baa1afe.jpg',
			'ss_f678ed77c2fe7060ac9c64e32e1472e3ec3ab7dc.jpg',
			'ss_7924f64b6e5d586a80418c9896a1c92881a7905b.jpg',
		]);
		expect(screenshots[1]).toMatchObject({
			previewUrl: `${ASSETS}900f9bda156599fcd235f08ffb64667f9baa1afe/ss_900f9bda156599fcd235f08ffb64667f9baa1afe.600x338.jpg?t=${LAST_MODIFIED}`,
			largePreviewUrl: `${ASSETS}900f9bda156599fcd235f08ffb64667f9baa1afe/ss_900f9bda156599fcd235f08ffb64667f9baa1afe.1920x1080.jpg?t=${LAST_MODIFIED}`,
			downloadUrl: `${ASSETS}900f9bda156599fcd235f08ffb64667f9baa1afe/ss_900f9bda156599fcd235f08ffb64667f9baa1afe.jpg?t=${LAST_MODIFIED}`,
		});

		// DLC, each one in its own group, with its page.
		const dlcNames = [...new Set(result.images.flatMap(({addOn}) => (addOn ? [addOn.name] : [])))];
		expect(dlcNames).toEqual(['Cyberpunk 2077: Phantom Liberty', 'Cyberpunk 2077 Bonus Content', 'Cyberpunk 2077 REDmod']);
		// An item without library capsule names a placeholder that does not exist: it is left out.
		expect(result.images.some(({sourceName}) => sourceName === 'portrait.png')).toBe(false);
		expect(result.images.find(({addOn}) => addOn?.id === 'dlc:2138330')?.addOn).toEqual({
			id: 'dlc:2138330',
			name: 'Cyberpunk 2077: Phantom Liberty',
			pageUrl: 'https://store.steampowered.com/app/2138330/',
		});

		// The game first, without the DLC, then the progress of the DLC.
		expect(partials).toHaveLength(1);
		expect(partials[0]?.images.some(({addOn}) => addOn)).toBe(false);
		expect(partials[0]?.images).toHaveLength(game.length);
		expect(progress).toEqual([0, 3]);
		expect(result.languageSearch).toMatchObject({pageLocale: 'en-us'});
		expect(result.languageSearch?.locales).toContain('zh-hans-cn');
		expect(result.olderArtSearch).toBeDefined();
		// Only the API and the CDN: never the store page.
		expect(http.requests.every((url) => !url.includes('store.steampowered.com/app/'))).toBe(true);
	});

	it('reads the language of the link, and the DLC from the Solr list when the store details fail', async () => {
		const items = {response: {store_items: ITEMS_SCHINESE.response.store_items.slice(0, 1)}};
		const http = new FakeHttpClient({
			[storeItemsUrl([GAME], 'schinese')]: json(items),
			[legacyArtUrl(GAME, 'logo_schinese.png', LAST_MODIFIED)]: 'png',
			[appDetailsUrl(GAME)]: new AppError('httpStatus', 'busy', {status: 429}),
			[dlcSolrUrl(GAME)]: json(DLC_SOLR),
			[storeItemsUrl(['2138330', '2060310', '1495710'], 'schinese')]: json({response: {store_items: ITEMS_SCHINESE.response.store_items.slice(1)}}),
		});
		const url = new URL('https://store.steampowered.com/app/1091500/?l=schinese');
		expect(steamLanguageOfUrl(url)).toBe('schinese');
		const result = await provider.extract(url, {http});

		expect(result.title).toBe('赛博朋克 2077');
		expect(result.images.some(({sourceName}) => sourceName === 'capsule_616x353_alt_assets_9_schinese_2x.jpg')).toBe(true);
		// The double-size logo of the language is missing: the normal one is used.
		expect(result.images.find(({category}) => category === 'logo')?.sourceName).toBe('logo_schinese.png');
		expect(result.images.some(({addOn}) => addOn?.name === '《赛博朋克 2077：往日之影》')).toBe(true);
		expect(result.languageSearch?.pageLocale).toBe('zh-hans-cn');
	});

	it('keeps the art of the game when the DLC cannot be read, and finds nothing for an unknown app', async () => {
		const http = new FakeHttpClient({...englishResponses(), [storeItemsUrl(DLC, 'english')]: new AppError('network')});
		const result = await provider.extract(new URL('https://store.steampowered.com/app/1091500/'), {http});
		expect(result.images.length).toBeGreaterThan(10);
		expect(result.images.some(({addOn}) => addOn)).toBe(false);

		const unknown = new FakeHttpClient({
			[storeItemsUrl(['1'], 'english')]: json({response: {store_items: [{item_type: 0, id: 1, success: 15, visible: false, name: '', appid: 0}]}}),
		});
		expect(await provider.extract(new URL('https://store.steampowered.com/app/1/'), {http: unknown})).toEqual({title: null, images: []});
	});

	it('refuses Wayback Machine snapshots: the API has no past', async () => {
		await expect(
			provider.extract(new URL('https://store.steampowered.com/app/1091500/'), {http: new FakeHttpClient(), isArchive: true}),
		).rejects.toMatchObject({code: 'unsupportedPage'});
	});
});

describe('Steam API answers', () => {
	it('reads the store items, their art at both sizes and their screenshots', () => {
		const [game] = parseStoreItems(json(GAME_ITEMS_ENGLISH));
		expect(game?.appid).toBe(GAME);
		expect(game?.art?.lastModified).toBe(LAST_MODIFIED);
		expect(game?.art?.files.get('main_capsule')?.url2x).toContain('capsule_616x353_alt_assets_9_2x.jpg');
		expect(game?.baseArt?.files.get('main_capsule')?.url2x).toContain('a757b56d2078be8b09a04e2ad531f1fefafaa129/capsule_616x353_2x.jpg');
		expect(game && activeSeasonalNumber(game)).toBe(9);
		expect(parseStoreItems('not json')).toEqual([]);
		expect(parseStoreItems(json(GAME_ITEMS_JAPANESE))[0]?.name).toBe('サイバーパンク2077');
	});

	it('builds the API requests and the sizes of the screenshots', () => {
		const url = new URL(storeItemsUrl(['1091500', '2138330'], 'japanese'));
		expect(url.hostname).toBe('api.steampowered.com');
		expect(JSON.parse(url.searchParams.get('input_json') ?? '')).toMatchObject({
			ids: [{appid: 1091500}, {appid: 2138330}],
			context: {language: 'japanese'},
			data_request: {include_assets: true, include_assets_without_overrides: true, include_screenshots: true},
		});
		expect(screenshotSize(`${ASSETS}ss_abc.jpg?t=1`, '600x338')).toBe(`${ASSETS}ss_abc.600x338.jpg?t=1`);
		expect(screenshotSize(`${ASSETS}header.jpg`, '600x338')).toBe(`${ASSETS}header.jpg`);
	});
});

describe('SteamLanguageSearch', () => {
	const addOns = [
		{id: 'dlc:2138330', name: 'Cyberpunk 2077: Phantom Liberty'},
		{id: 'dlc:1495710', name: 'Cyberpunk 2077 Bonus Content'},
		{id: 'dlc:2060310', name: 'Cyberpunk 2077 REDmod'},
	];
	const allIds = [GAME, ...DLC];

	it('reads the art and the logo of each language, with the DLC when asked', async () => {
		const http = new FakeHttpClient({
			[storeItemsUrl(allIds, 'schinese')]: json(ITEMS_SCHINESE),
			[legacyArtUrl(GAME, 'logo_schinese_2x.png', LAST_MODIFIED)]: 'png',
			[storeItemsUrl(allIds, 'japanese')]: json(GAME_ITEMS_JAPANESE),
		});
		const search = new SteamLanguageSearch({appid: GAME, pageLocale: 'en-us', addOns});
		const progress: number[] = [];
		const outcome = await search.search(
			{locales: ['en-us', 'zh-hans-cn', 'ja-jp'], includeAddOns: true},
			{http, onProgress: ({done}) => progress.push(done)},
		);

		expect(outcome.blocked).toBe(false);
		expect(progress.at(-1)).toBe(2);
		// The store of the page is not read again.
		expect(http.requests.some((url) => url.includes('english'))).toBe(false);
		const chinese = outcome.images.filter(({locales}) => locales?.includes('zh-hans-cn'));
		expect(chinese.map(({sourceName}) => sourceName)).toEqual(
			expect.arrayContaining(['capsule_616x353_alt_assets_9_schinese_2x.jpg', 'library_capsule_schinese_2x.jpg', 'logo_schinese_2x.png']),
		);
		expect(chinese.find(({sourceName}) => sourceName === 'capsule_616x353_schinese_2x.jpg' && !sourceName.includes('alt'))).toBeDefined();
		// The DLC keep the name that the page gave them, so each one stays in one section.
		expect(chinese.find(({addOn}) => addOn?.id === 'dlc:2138330')?.addOn?.name).toBe('Cyberpunk 2077: Phantom Liberty');
		// Japanese has no localised art: the same files as the page, which the extraction drops.
		expect(outcome.images.filter(({locales}) => locales?.includes('ja-jp')).every(({sourceName}) => !sourceName.includes('japanese'))).toBe(true);
		expect(search.locales).toHaveLength(30);
	});

	it('stops at a refusal of the API and keeps what it found', async () => {
		const http = new FakeHttpClient({
			[storeItemsUrl([GAME], 'schinese')]: new AppError('httpStatus', 'refused', {status: 429}),
		});
		const search = new SteamLanguageSearch({appid: GAME, pageLocale: 'en-us', addOns: []});
		const outcome = await search.search({locales: ['zh-hans-cn'], includeAddOns: false}, {http});
		expect(outcome).toEqual({images: [], blocked: true});
	});
});
