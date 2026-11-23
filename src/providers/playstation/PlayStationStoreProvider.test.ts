import {describe, expect, it} from 'vitest';
import {FakeHttpClient} from '../../testing/fakes.ts';
import storeConceptHtml from './__fixtures__/store-concept.html?raw';
import {storeConceptUrl} from './addOnImages.ts';
import {PlayStationStoreProvider} from './PlayStationStoreProvider.ts';

const PAGE_URL = 'https://store.playstation.com/en-gb/concept/10001850';
const CDN = 'https://image.api.playstation.com/vulcan/ap/rnd';

async function extractFrom(html: string) {
	const provider = new PlayStationStoreProvider();
	const http = new FakeHttpClient({[PAGE_URL]: html});
	return {result: await provider.extract(new URL(PAGE_URL), {http}), http};
}

describe('PlayStationStoreProvider', () => {
	const provider = new PlayStationStoreProvider();

	it.each([
		'https://store.playstation.com/en-gb/concept/10001850',
		'https://store.playstation.com/es-es/product/EP9000-PPSA08331_00-GOWRAGNAROK00000',
		'https://store.playstation.com/concept/10001850',
	])('handles game pages such as %s', (url) => {
		expect(provider.canHandle(new URL(url))).toBe(true);
	});

	it.each([
		'https://store.playstation.com/en-gb/pages/latest',
		'https://www.playstation.com/en-gb/games/god-of-war-ragnarok/',
	])('does not handle %s', (url) => {
		expect(provider.canHandle(new URL(url))).toBe(false);
	});

	it('builds a localised example URL', () => {
		expect(provider.exampleUrl('es-ES')).toBe('https://store.playstation.com/es-es/concept/10001850');
	});

	it('downloads the page through the HTTP client, then the console art it lacks', async () => {
		const {http} = await extractFrom(storeConceptHtml);
		// The page has no character or background layer: the other Stores are asked for them.
		expect(http.requests).toEqual([PAGE_URL, ...['en-us', 'ja-jp', 'en-sg', 'ko-kr'].map((locale) => storeConceptUrl(locale, '10001850'))]);
	});

	it('reads the title from the JSON-LD data', async () => {
		const {result} = await extractFrom(storeConceptHtml);
		expect(result.title).toBe('God of War Ragnarök');
	});

	it('classifies every media image by its role, without duplicates', async () => {
		const {result} = await extractFrom(storeConceptHtml);
		expect(result.images.map(({id, category, variant}) => ({id, category, variant}))).toEqual([
			{id: `${CDN}/202503/2016/master.png`, category: 'cover', variant: 'square'},
			{id: `${CDN}/202503/2016/logo.png`, category: 'logo', variant: undefined},
			{id: `${CDN}/202503/2016/portrait.jpg`, category: 'cover', variant: 'portrait'},
			{id: `${CDN}/202207/1117/shot-1.jpg`, category: 'screenshot', variant: undefined},
			{id: `${CDN}/202207/1117/shot-2.jpg`, category: 'screenshot', variant: undefined},
			{id: `${CDN}/202503/2016/background.png`, category: 'artwork', variant: 'background'},
			{id: `${CDN}/202503/2016/banner-16x9.jpg`, category: 'cover', variant: 'wide'},
			{id: `${CDN}/202503/2016/new-role.jpg`, category: 'other', variant: undefined},
		]);
	});

	it('skips videos and age-rating badges', async () => {
		const {result} = await extractFrom(storeConceptHtml);
		const urls = result.images.map(({downloadUrl}) => downloadUrl).join('\n');
		expect(urls).not.toContain('.mp4');
		expect(urls).not.toContain('/grc/');
	});

	it('downloads originals and previews resized copies', async () => {
		const {result} = await extractFrom(storeConceptHtml);
		const shot = result.images.find(({id}) => id.endsWith('shot-2.jpg'));
		expect(shot).toMatchObject({
			downloadUrl: `${CDN}/202207/1117/shot-2.jpg`,
			previewUrl: `${CDN}/202207/1117/shot-2.jpg?w=440&thumb=false`,
			largePreviewUrl: `${CDN}/202207/1117/shot-2.jpg?w=1920&thumb=false`,
			sourceName: 'shot-2',
			altText: 'Kratos and Atreus',
		});
		expect(shot?.previewSrcSet).toContain('?w=880&thumb=false 880w');
	});

	it('falls back to scanning the HTML when there is no structured media', async () => {
		const html = `<html lang="en"><head><title>Some Game | PlayStation Store</title></head><body>
      <img src="${CDN}/202401/0101/cover.jpg?w=54&amp;thumb=true" alt="">
      <img src="https://image.api.playstation.com/grc/images/ratings/4k/pegi/12.png" alt="">
    </body></html>`;
		const {result} = await extractFrom(html);
		expect(result.title).toBe('Some Game');
		expect(result.images).toHaveLength(1);
		expect(result.images[0]).toMatchObject({id: `${CDN}/202401/0101/cover.jpg`, category: 'other'});
	});
});
