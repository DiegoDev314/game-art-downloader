import {describe, expect, it} from 'vitest';
import type {ProviderResult} from '../../core/domain/ExtractionResult.ts';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {AMERICAS_CDN, americasStorePage, ESHOP_CDN, eshopTitlePage, EUROPE_MEDIA, europeGamePage, europeSearchAnswer, hash} from './__fixtures__/pages.ts';
import {eshopTitleUrl} from './eshopTitle.ts';
import {europeSearchUrl} from './europeSearch.ts';
import {NintendoWebsiteProvider} from './NintendoWebsiteProvider.ts';

const AMERICAS_PAGE = 'https://www.nintendo.com/us/store/products/xenoblade-chronicles-3-switch/';
const EUROPE_PAGE = 'https://www.nintendo.com/es-es/Juegos/Juegos-de-Nintendo-Switch/Xenoblade-Chronicles-3-2168340.html';
const SEARCH = europeSearchUrl('es', {fs_id: '2168340'});
const ESHOP = eshopTitleUrl('AU', 'en', '70010000053337');
const SQUARE = `${EUROPE_MEDIA}/11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3`;
const SHARE = `${EUROPE_MEDIA}/10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3`;
const CONTENT = `${EUROPE_MEDIA}/08_content_images/games_6/nintendo_switch_7/nswitch_xenobladechronicles3_1`;

/** The page, the search API, the eShop, and the original of the square image (the others are missing). */
const europeResponses = () => ({
	[EUROPE_PAGE]: europeGamePage(),
	[SEARCH]: europeSearchAnswer(),
	[ESHOP]: eshopTitlePage(),
	[`${SQUARE}.jpg`]: new Blob(),
});

const summary = (result: ProviderResult) =>
	result.images.map(({id, category, variant, addOn}) => ({id, category, variant, ...(addOn ? {addOn: addOn.name} : {})}));

describe('NintendoWebsiteProvider', () => {
	const provider = new NintendoWebsiteProvider();

	it.each([
		AMERICAS_PAGE,
		'https://www.nintendo.com/es-mx/store/products/xenoblade-chronicles-3-switch/',
		'https://nintendo.com/us/store/products/mario-kart-world-switch-2',
		EUROPE_PAGE,
		'https://www.nintendo.com/en-gb/Games/Nintendo-Switch-games/Xenoblade-Chronicles-3-2168340.html',
		'https://www.nintendo.com/de-de/Spiele/Nintendo-Switch-2-Spiele/Donkey-Kong-Bananza-2785804.html',
	])('handles game pages such as %s', (url) => {
		expect(provider.canHandle(new URL(url))).toBe(true);
	});

	it.each([
		'https://www.nintendo.com/es-es/Noticias/2022/junio/Ya-puedes-reservar-Xenoblade-Chronicles-3-2229841.html',
		'https://www.nintendo.com/us/store/',
		'https://store.nintendo.com/es-es/xenoblade-chronicles-3-70010000053337',
	])('does not handle %s', (url) => {
		expect(provider.canHandle(new URL(url))).toBe(false);
	});

	it('builds an example in the region of the interface language', () => {
		expect(provider.exampleUrl('en-US')).toBe(AMERICAS_PAGE);
		expect(provider.exampleUrl('es-ES')).toBe(EUROPE_PAGE);
		expect(provider.exampleUrl('ja-JP')).toBe('https://www.nintendo.com/en-gb/Games/Nintendo-Switch-games/Xenoblade-Chronicles-3-2168340.html');
	});

	describe('store pages of the Americas', () => {
		it('reads the hero banner, the icon, the screenshots and the add-ons of the product', async () => {
			const http = new FakeHttpClient({[AMERICAS_PAGE]: americasStorePage()});
			const result = await provider.extract(new URL(AMERICAS_PAGE), {http});

			expect(result.title).toBe('Xenoblade Chronicles™ 3');
			expect(summary(result)).toEqual([
				{id: `${AMERICAS_CDN}/store/software/switch/70010000053336/${hash('1')}`, category: 'cover', variant: 'wide'},
				{id: 'https://atum-img-lp1.cdn.nintendo.net/i/c/b78e3e69ee654241838f5ba896e6d83f_1024', category: 'cover', variant: 'square'},
				{id: `${AMERICAS_CDN}/store/software/switch/70010000053336/${hash('2')}`, category: 'screenshot', variant: undefined},
				{id: `${AMERICAS_CDN}/store/software/switch/70010000053336/${hash('3')}`, category: 'screenshot', variant: undefined},
				{id: `${AMERICAS_CDN}/store/software/switch/70050000035312/${hash('4')}`, category: 'cover', variant: 'wide', addOn: 'DLC Wave 1'},
			]);
			// Only the page is read: everything is in its data.
			expect(http.requests).toEqual([AMERICAS_PAGE]);
		});

		it('describes the add-ons with their kind and their page', async () => {
			const http = new FakeHttpClient({[AMERICAS_PAGE]: americasStorePage()});
			const {images} = await provider.extract(new URL(AMERICAS_PAGE), {http});
			expect(images.at(-1)?.addOn).toEqual({
				id: 'dlc:70050000035312',
				name: 'DLC Wave 1',
				kind: 'Individual',
				pageUrl: 'https://www.nintendo.com/us/store/products/dlc-wave-1-switch/',
			});
		});

		it('offers the search in other regions, with the store of the page', async () => {
			const http = new FakeHttpClient({[AMERICAS_PAGE]: americasStorePage()});
			const {languageSearch} = await provider.extract(new URL(AMERICAS_PAGE), {http});
			expect(languageSearch?.pageLocale).toBe('en-us');
			expect(languageSearch?.locales).toContain('ja-jp');
		});

		it('reads the page from www.nintendo.com when the link has no www', async () => {
			const http = new FakeHttpClient({[AMERICAS_PAGE]: americasStorePage()});
			await provider.extract(new URL('https://nintendo.com/us/store/products/xenoblade-chronicles-3-switch/'), {http});
			expect(http.requests).toEqual([AMERICAS_PAGE]);
		});
	});

	describe('game pages of Europe', () => {
		it('combines the art of the page, of the search API and of the eShop', async () => {
			const http = new FakeHttpClient(europeResponses());
			const result = await provider.extract(new URL(EUROPE_PAGE), {http});

			expect(result.title).toBe('Xenoblade Chronicles 3');
			expect(summary(result)).toEqual([
				{id: `${SQUARE}.jpg`, category: 'cover', variant: 'square'},
				{id: `${SHARE}.jpg`, category: 'cover', variant: 'wide'},
				{id: `${EUROPE_MEDIA}/06_screenshots/games_5/nintendo_switch_6/nswitch_xenobladechronicles3/NSwitch_XenobladeChronicles3_01.jpg`, category: 'screenshot', variant: undefined},
				{id: `${CONTENT}/XenobladeChronicles3_Char_Carousel_Noah.png`, category: 'artwork', variant: 'character'},
				{id: `${CONTENT}/XenobladeChronicles3_Intro_BG.jpg`, category: 'artwork', variant: 'background'},
				{id: `${CONTENT}/XenobladeChronicles3_ExpansionPass_Wave1_ES.jpg`, category: 'other', variant: undefined},
				{id: `${CONTENT}/XenobladeChronicles3_FightLive_Agnus_Scr_01.jpg`, category: 'screenshot', variant: undefined},
				{id: `${ESHOP_CDN}/${hash('a')}.jpg`, category: 'cover', variant: 'wide'},
				{id: `${ESHOP_CDN}/${hash('b')}.jpg`, category: 'screenshot', variant: undefined},
				{id: `${ESHOP_CDN}/${hash('2')}.jpg`, category: 'screenshot', variant: undefined},
				{id: `${ESHOP_CDN}/${hash('d')}.jpg`, category: 'cover', variant: 'wide', addOn: 'Xenoblade Chronicles 3 Expansion Pass'},
				{id: `${ESHOP_CDN}/${hash('c')}.jpg`, category: 'cover', variant: 'wide', addOn: 'Xenoblade Chronicles 3 – Nintendo Switch 2 Edition Upgrade Pack'},
			]);
		});

		it('offers the search in other regions with the application id of the search API', async () => {
			const {languageSearch} = await provider.extract(new URL(EUROPE_PAGE), {http: new FakeHttpClient(europeResponses())});
			expect(languageSearch?.pageLocale).toBe('es-es');
			// Without the search API, the page does not give the application id.
			const withoutApi = await provider.extract(new URL(EUROPE_PAGE), {http: new FakeHttpClient({[EUROPE_PAGE]: europeGamePage()})});
			expect(withoutApi.languageSearch).toBeUndefined();
		});

		it('downloads the originals that exist, else the largest copy', async () => {
			const http = new FakeHttpClient(europeResponses());
			const {images} = await provider.extract(new URL(EUROPE_PAGE), {http});
			const download = (id: string) => images.find((image) => image.id === id)?.downloadUrl;

			expect(download(`${SQUARE}.jpg`)).toBe(`${SQUARE}.jpg`);
			expect(download(`${CONTENT}/XenobladeChronicles3_ExpansionPass_Wave1_ES.jpg`)).toBe(`${CONTENT}/XenobladeChronicles3_ExpansionPass_Wave1_ES_image950w.jpg`);
			expect(http.requests.filter((request) => request.startsWith('HEAD'))).toEqual([
				`HEAD ${SQUARE}.jpg`,
				`HEAD ${CONTENT}/XenobladeChronicles3_ExpansionPass_Wave1_ES.jpg`,
				`HEAD ${CONTENT}/XenobladeChronicles3_ExpansionPass_Wave1_ES_image1600w.jpg`,
				`HEAD ${CONTENT}/XenobladeChronicles3_ExpansionPass_Wave1_ES_image1280w.jpg`,
			]);
		});

		it('shows the art of the page first, and keeps it when the search API and the eShop fail', async () => {
			const partials: ProviderResult[] = [];
			const http = new FakeHttpClient({[EUROPE_PAGE]: europeGamePage()});
			const result = await provider.extract(new URL(EUROPE_PAGE), {http, onPartialResult: (partial) => partials.push(partial)});

			expect(partials).toHaveLength(1);
			expect(partials[0]?.title).toBe('Xenoblade Chronicles 3');
			expect(partials[0]?.images.map(({id}) => id)).toContain(`${SHARE}.jpg`);
			expect(result.images.map(({id}) => id)).toEqual(partials[0]?.images.map(({id}) => id));
		});

		it('reads no other page for a snapshot of the Wayback Machine', async () => {
			const http = new FakeHttpClient({[EUROPE_PAGE]: europeGamePage()});
			await provider.extract(new URL(EUROPE_PAGE), {http, isArchive: true});
			expect(http.requests.filter((request) => !request.startsWith('HEAD'))).toEqual([EUROPE_PAGE]);
		});
	});
});
