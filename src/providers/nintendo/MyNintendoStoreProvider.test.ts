import {describe, expect, it} from 'vitest';
import {AppError} from '../../core/domain/AppError.ts';
import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {
	ESHOP_CDN,
	eshopTitlePage,
	EUROPE_MEDIA,
	europeSearchAnswer,
	europeStorePage,
	hash,
	japanSearchAnswer,
	japanStorePage,
	WAITING_ROOM_PAGE,
	xenobladeDocument,
} from './__fixtures__/pages.ts';
import {eshopTitleUrl} from './eshopTitle.ts';
import {europeSearchUrl} from './europeSearch.ts';
import {japanSearchUrl} from './japanStore.ts';
import {MyNintendoStoreProvider} from './MyNintendoStoreProvider.ts';

const EUROPE_PAGE = 'https://store.nintendo.com/es-es/xenoblade-chronicles-3-70010000053337';
const JAPAN_PAGE = 'https://store-jp.nintendo.com/item/software/D70010000053335';
const SEARCH = europeSearchUrl('es', {nsuid_txt: '70010000053337'});
const ESHOP = eshopTitleUrl('AU', 'en', '70010000053337');
const SQUARE = `${EUROPE_MEDIA}/11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3`;
const SHARE = `${EUROPE_MEDIA}/10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3`;
const TILE = 'https://assets.nintendo.eu/image/upload/MNS/NOE/70010000053337/1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE';

const summary = (result: ProviderResult) =>
	result.images.map(({id, category, variant, addOn}) => ({id, category, variant, ...(addOn ? {addOn: addOn.id} : {})}));

describe('MyNintendoStoreProvider', () => {
	const provider = new MyNintendoStoreProvider();

	it.each([EUROPE_PAGE, 'https://store.nintendo.com/en-gb/x-70010000096810', JAPAN_PAGE])('handles product pages such as %s', (url) => {
		expect(provider.canHandle(new URL(url))).toBe(true);
	});

	it.each(['https://store.nintendo.com/es-es/', 'https://store.nintendo.com/es-es/games', 'https://store-jp.nintendo.com/list/software/'])(
		'does not handle %s',
		(url) => {
			expect(provider.canHandle(new URL(url))).toBe(false);
		},
	);

	it('builds an example in the store of the interface language', () => {
		expect(provider.exampleUrl('es-ES')).toBe('https://store.nintendo.com/es-es/xenoblade-chronicles-3-70010000053337');
		expect(provider.exampleUrl('ja-JP')).toBe(JAPAN_PAGE);
		expect(provider.exampleUrl('en-US')).toBe('https://store.nintendo.com/en-gb/xenoblade-chronicles-3-70010000053337');
	});

	describe('European store', () => {
		it('combines the store images with the search API and the eShop, without repeating a screenshot', async () => {
			const http = new FakeHttpClient({[EUROPE_PAGE]: europeStorePage(), [SEARCH]: europeSearchAnswer(), [ESHOP]: eshopTitlePage(), [`${SQUARE}.jpg`]: new Blob()});
			const result = await provider.extract(new URL(EUROPE_PAGE), {http});

			expect(result.title).toBe('Xenoblade Chronicles 3');
			expect(result.languageSearch?.pageLocale).toBe('es-es');
			expect(summary(result)).toEqual([
				{id: TILE, category: 'cover', variant: 'square'},
				// The screenshot synchronised from the eShop is read from the eShop CDN: the eShop page shows it again.
				{id: `${ESHOP_CDN}/${hash('b')}.jpg`, category: 'screenshot', variant: undefined},
				{id: 'https://assets.nintendo.eu/image/private/hnfitfa0ru09j4fodasp', category: 'screenshot', variant: undefined},
				{id: `${SQUARE}.jpg`, category: 'cover', variant: 'square'},
				{id: `${SHARE}.jpg`, category: 'cover', variant: 'wide'},
				{id: `${ESHOP_CDN}/${hash('a')}.jpg`, category: 'cover', variant: 'wide'},
				{id: `${ESHOP_CDN}/${hash('2')}.jpg`, category: 'screenshot', variant: undefined},
				{id: `${ESHOP_CDN}/${hash('d')}.jpg`, category: 'cover', variant: 'wide', addOn: 'dlc:70070000014695'},
				{id: `${ESHOP_CDN}/${hash('c')}.jpg`, category: 'cover', variant: 'wide', addOn: 'dlc:70050000074399'},
			]);
		});

		it('finds the art from the eShop id of the address when the store shows its waiting room', async () => {
			const partials: ProviderResult[] = [];
			const http = new FakeHttpClient({
				[EUROPE_PAGE]: new AppError('httpStatus', 'redirect_not_allowed', {status: 403}),
				[SEARCH]: europeSearchAnswer(),
				[ESHOP]: eshopTitlePage(),
			});
			const result = await provider.extract(new URL(EUROPE_PAGE), {http, onPartialResult: (partial) => partials.push(partial)});

			expect(partials).toEqual([]);
			expect(result.title).toBe('Xenoblade Chronicles 3');
			expect(result.images.map(({id}) => id)).toContain(`${ESHOP_CDN}/${hash('a')}.jpg`);
			expect(result.images.map(({id}) => id)).toContain(`${SHARE}.jpg`);
		});

		it('reads a waiting room page as a page without a product', async () => {
			const http = new FakeHttpClient({[EUROPE_PAGE]: WAITING_ROOM_PAGE, [SEARCH]: europeSearchAnswer({...xenobladeDocument(), image_url_h2x1_s: undefined})});
			const result = await provider.extract(new URL(EUROPE_PAGE), {http});
			expect(result.images.map(({id}) => id)).toEqual([`${SQUARE}.jpg`]);
		});

		it('reports the error of the page when nothing else can be read', async () => {
			const http = new FakeHttpClient({[EUROPE_PAGE]: new AppError('httpStatus', 'redirect_not_allowed', {status: 403})});
			await expect(provider.extract(new URL(EUROPE_PAGE), {http})).rejects.toMatchObject({code: 'httpStatus', details: {status: 403}});
		});
	});

	describe('Japanese store', () => {
		it('adds the square icon of the search API to the hero banner and screenshots of the page', async () => {
			const http = new FakeHttpClient({[JAPAN_PAGE]: japanStorePage(), [japanSearchUrl('Xenoblade3 (ゼノブレイド3)')]: japanSearchAnswer()});
			const result = await provider.extract(new URL(JAPAN_PAGE), {http});

			expect(result.title).toBe('Xenoblade3 (ゼノブレイド3)');
			expect(summary(result)).toEqual([
				{id: `${ESHOP_CDN}/${hash('f')}.jpg`, category: 'cover', variant: 'square'},
				{id: `${ESHOP_CDN}/${hash('a')}.jpg`, category: 'cover', variant: 'wide'},
				{id: `${ESHOP_CDN}/${hash('b')}.jpg`, category: 'screenshot', variant: undefined},
				{id: `${ESHOP_CDN}/${hash('c')}.jpg`, category: 'screenshot', variant: undefined},
				{id: `${ESHOP_CDN}/${hash('d')}.jpg`, category: 'screenshot', variant: undefined},
			]);
		});

		it('offers the search in other regions with the application id of the page', async () => {
			const {languageSearch} = await provider.extract(new URL(JAPAN_PAGE), {http: new FakeHttpClient({[JAPAN_PAGE]: japanStorePage()})});
			expect(languageSearch?.pageLocale).toBe('ja-jp');
		});

		it('keeps the images of the page when the search API fails', async () => {
			const http = new FakeHttpClient({[JAPAN_PAGE]: japanStorePage()});
			const result = await provider.extract(new URL(JAPAN_PAGE), {http});
			expect(result.images).toHaveLength(3);
		});

		it('searches with spaces written as %20', () => {
			expect(japanSearchUrl('スーパーマリオ オデッセイ')).toBe(
				'https://search.nintendo.jp/nintendo_soft/search.json?q=%E3%82%B9%E3%83%BC%E3%83%91%E3%83%BC%E3%83%9E%E3%83%AA%E3%82%AA%20%E3%82%AA%E3%83%87%E3%83%83%E3%82%BB%E3%82%A4&limit=20',
			);
		});
	});
});
