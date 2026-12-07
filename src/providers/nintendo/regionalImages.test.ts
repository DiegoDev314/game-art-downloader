import {describe, expect, it} from 'vitest';
import {AppError} from '../../core/domain/AppError.ts';
import type {LanguageSearchRequest, RelatedProgress} from '../../core/domain/ExtractionResult.ts';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {
	AMERICAS_CDN,
	americasStorePage,
	ESHOP_CDN,
	eshopTitlePage,
	EUROPE_MEDIA,
	europeGamePage,
	europeSearchAnswer,
	hash,
	japanSearchAnswer,
	japanStorePage,
	xenobladeDocument,
	xenobladeEshopItem,
} from './__fixtures__/pages.ts';
import {europeSearchUrl, parseEuropeSearch} from './europeSearch.ts';
import {japanSearchUrl} from './japanStore.ts';
import {
	eshopApplicationUrl,
	NINTENDO_STORE_LOCALES,
	nintendoLanguageSearch,
	NintendoRegionalSearch,
	nintendoStoreLocale,
	storePageAddress,
} from './regionalImages.ts';

const APP = '010074f013262000';
const GERMAN_PAGE = '/de-de/Spiele/Nintendo-Switch-Spiele/Xenoblade-Chronicles-3-2168340.html';
const SQUARE = `${EUROPE_MEDIA}/11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3`;

/** The web eShop of Hong Kong: the same game, with its name and hero banner in traditional Chinese. */
const hongKongPage = () => eshopTitlePage({...xenobladeEshopItem(), formalName: '異度神劍3', nsUid: 70010000053339, heroBannerUrl: `${ESHOP_CDN}/${hash('9')}.jpg`});

/** Every store of the search answers, as the real sites do. */
const responses = () => ({
	[eshopApplicationUrl(APP, 'US')]: americasStorePage(),
	[eshopApplicationUrl(APP, 'JP')]: japanStorePage(),
	[japanSearchUrl('Xenoblade3 (ゼノブレイド3)')]: japanSearchAnswer(),
	[eshopApplicationUrl(APP, 'HK')]: hongKongPage(),
	[europeSearchUrl('de', {application_id_s: APP})]: europeSearchAnswer({...xenobladeDocument(), url: GERMAN_PAGE}),
	[`https://www.nintendo.com${GERMAN_PAGE}`]: europeGamePage(),
	[`${SQUARE}.jpg`]: new Blob(),
});

const request = (locales: readonly string[], includeAddOns = false): LanguageSearchRequest => ({locales, includeAddOns});

describe('Nintendo stores of other regions', () => {
	it('names the stores by language and country', () => {
		expect(nintendoStoreLocale('AU', 'en')).toBe('en-au');
		expect(nintendoStoreLocale('HK', 'zh')).toBe('zh-hant-hk');
		expect(eshopApplicationUrl('010074F013262000', 'jp')).toBe('https://ec.nintendo.com/apps/010074f013262000/JP');
		expect(NINTENDO_STORE_LOCALES).toEqual(['en-us', 'es-mx', 'pt-br', 'en-gb', 'es-es', 'fr-fr', 'de-de', 'it-it', 'nl-nl', 'pt-pt', 'en-au', 'ja-jp', 'zh-hant-hk']);
	});

	it('offers the search only when the application id is known', () => {
		expect(nintendoLanguageSearch({}, 'en-us')).toEqual({});
		expect(nintendoLanguageSearch({applicationId: APP}, 'en-us').languageSearch).toMatchObject({pageLocale: 'en-us', locales: NINTENDO_STORE_LOCALES});
	});

	it('reads each store from the application id and tags the images with the stores where they were found', async () => {
		const http = new FakeHttpClient(responses());
		const progress: RelatedProgress[] = [];
		const search = new NintendoRegionalSearch({applicationId: APP, platform: 'HAC'}, 'en-gb');

		const {images, blocked} = await search.search(request(['en-us', 'ja-jp', 'zh-hant-hk', 'de-de', 'en-gb', 'ko-kr']), {http, onProgress: (value) => progress.push(value)});
		const localesOf = (id: string) => images.find((image) => image.id === id)?.locales;

		expect(blocked).toBe(false);
		// The store of the page and the stores without a route are not read. Stores are read in parallel.
		expect(http.requests.filter((url) => !url.startsWith('HEAD')).toSorted()).toEqual(
			[
				eshopApplicationUrl(APP, 'US'),
				eshopApplicationUrl(APP, 'JP'),
				eshopApplicationUrl(APP, 'HK'),
				japanSearchUrl('Xenoblade3 (ゼノブレイド3)'),
				europeSearchUrl('de', {application_id_s: APP}),
				`https://www.nintendo.com${GERMAN_PAGE}`,
			].toSorted(),
		);
		expect(localesOf(`${AMERICAS_CDN}/store/software/switch/70010000053336/${hash('1')}`)).toEqual(['en-us']);
		expect(localesOf(`${ESHOP_CDN}/${hash('f')}.jpg`)).toEqual(['ja-jp']);
		expect(localesOf(`${ESHOP_CDN}/${hash('9')}.jpg`)).toEqual(['zh-hant-hk']);
		// The same eShop screenshot in Japan and Hong Kong is one image found in both stores.
		expect(localesOf(`${ESHOP_CDN}/${hash('b')}.jpg`)).toEqual(['ja-jp', 'zh-hant-hk']);
		expect(localesOf(`${SQUARE}.jpg`)).toEqual(['de-de']);
		expect(images.some(({addOn}) => addOn)).toBe(false);
		expect(progress.at(0)).toEqual({stage: 'languages', done: 0, total: 4});
		expect(progress.at(-1)).toEqual({stage: 'languages', done: 4, total: 4});
	});

	it('knows the page of the game in each store read, for its older art', async () => {
		const search = new NintendoRegionalSearch({applicationId: APP, platform: 'HAC'}, 'en-gb');
		expect(search.storePage('de-de')).toBeNull();
		await search.search(request(['en-us', 'ja-jp', 'zh-hant-hk', 'de-de']), {http: new FakeHttpClient(responses())});
		// The web eShop (Hong Kong, Australia): its title page, from the id of the title.
		expect(search.storePage('zh-hant-hk')).toBe('https://ec.nintendo.com/HK/zh/titles/70010000053339');
		// Europe: the game page that the search API names.
		expect(search.storePage('de-de')).toBe(`https://www.nintendo.com${GERMAN_PAGE}`);
		// The Americas and Japan: the page that the eShop address redirected to, from the ids it gives.
		expect(search.storePage('en-us')).toMatch(/^https:\/\/www\.nintendo\.com\/us\/store\/products\/[^/]+\/$/);
		expect(search.storePage('ja-jp')).toMatch(/^https:\/\/store-jp\.nintendo\.com\/item\/software\/D\d{14}$/);
		expect(search.storePage('fr-fr')).toBeNull();
	});

	it('builds the address of a store page from the ids that the page gives', () => {
		expect(storePageAddress({kind: 'americas', urlKey: 'game-switch'}, 'US', 'en')).toBe('https://www.nintendo.com/us/store/products/game-switch/');
		expect(storePageAddress({kind: 'americas', urlKey: 'game-switch'}, 'MX', 'es')).toBe('https://www.nintendo.com/es-mx/store/products/game-switch/');
		expect(storePageAddress({kind: 'japan', nsuid: '70010000053336'}, 'JP', 'ja')).toBe('https://store-jp.nintendo.com/item/software/D70010000053336');
		expect(storePageAddress({kind: 'eshop', nsuid: '70010000053336'}, 'HK', 'zh')).toBe('https://ec.nintendo.com/HK/zh/titles/70010000053336');
	});

	it('includes the add-ons on request', async () => {
		const http = new FakeHttpClient(responses());
		const {images} = await new NintendoRegionalSearch({applicationId: APP}, null).search(request(['en-us', 'zh-hant-hk'], true), {http});
		expect(images.filter(({addOn}) => addOn).map(({addOn, locales}) => `${addOn?.id} ${locales?.join()}`)).toEqual([
			'dlc:70050000035312 en-us',
			'dlc:70070000014695 zh-hant-hk',
			'dlc:70050000074399 zh-hant-hk',
		]);
		expect(images.find(({addOn}) => addOn?.id === 'dlc:70070000014695')?.addOn?.pageUrl).toBe('https://ec.nintendo.com/HK/zh/titles/70070000014695');
	});

	it('skips a store that does not sell the game or cannot be read', async () => {
		const http = new FakeHttpClient({
			...responses(),
			// A country without the game redirects to a page of another application.
			[eshopApplicationUrl(APP, 'AU')]: eshopTitlePage({...xenobladeEshopItem(), applications: [{id: '0100000000010000'}]}),
			[eshopApplicationUrl(APP, 'MX')]: new AppError('httpStatus', 'Not found', {status: 404}),
		});
		const {images, blocked} = await new NintendoRegionalSearch({applicationId: APP}, null).search(request(['en-au', 'es-mx', 'en-us']), {http});
		expect(blocked).toBe(false);
		expect(new Set(images.flatMap(({locales}) => locales ?? []))).toEqual(new Set(['en-us']));
	});

	it('reads nothing more after a stop', async () => {
		const http = new FakeHttpClient(responses());
		const stop = new AbortController();
		stop.abort();
		const {images} = await new NintendoRegionalSearch({applicationId: APP}, null).search(request(['en-us', 'ja-jp']), {http, stopSignal: stop.signal});
		expect(images).toEqual([]);
		expect(http.requests).toEqual([]);
	});
});

describe('parseEuropeSearch', () => {
	const answer = JSON.stringify({
		response: {
			docs: [
				{type: 'DLC', title: 'Upgrade Pack', nsuid_txt: ['70050000074399'], originally_for_t: 'BEE'},
				{type: 'GAME', title: 'Xenoblade Chronicles 3', nsuid_txt: ['70010000053337'], originally_for_t: 'HAC', url: '/es-es/Juegos/a-1.html'},
				{type: 'GAME', title: 'Xenoblade Chronicles 3 – Nintendo Switch 2 Edition', nsuid_txt: ['70050000074399', '70010000122697'], playable_on_txt: ['BEE']},
			],
		},
	});

	it('picks the game of the platform of the page, and a game before an add-on', () => {
		expect(parseEuropeSearch(answer, 'BEE')).toMatchObject({nsuid: '70010000122697', platform: 'BEE'});
		expect(parseEuropeSearch(answer, 'HAC')).toMatchObject({nsuid: '70010000053337', pagePath: '/es-es/Juegos/a-1.html'});
		expect(parseEuropeSearch(answer)).toMatchObject({title: 'Xenoblade Chronicles 3'});
	});
});
