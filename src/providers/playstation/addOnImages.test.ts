import {describe, expect, it} from 'vitest';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {AppError} from '../../core/domain/AppError.ts';
import {collectAddOnImages, storeProductUrl} from './addOnImages.ts';
import {findAddOnProducts, findDefaultProductId, findProductMedia} from './storeAddOns.ts';

const CDN = 'https://image.api.playstation.com/vulcan/ap/rnd/202405';
const GAME_ID = 'JP0005-PPSA07651_00-APPLICATION00000';
const PASS_ID = 'JP0005-PPSA07651_00-ADDCONTENT200099';
const COSTUME_ID = 'JP0005-PPSA07651_00-ADDCONTENT100001';
/** Section of the add-ons: the label of the product, shared by its regional versions. */
const PASS_KEY = 'dlc:ADDCONTENT200099';
const COSTUME_KEY = 'dlc:ADDCONTENT100001';

const media = (role: string, file: string, type = 'IMAGE') => ({
	__typename: 'Media',
	role,
	type,
	url: `${CDN}/${file}`
});

/** Add-on list as embedded by a product page (or a PlayStation.com page). */
const addOnListCache = {
	cache: {
		ROOT_QUERY: {
			[`addOnProductsByProductIdRetrieve({"pageArgs":{"size":48},"productId":"${GAME_ID}"})`]: {
				addOnProducts: [{__ref: `Product:${PASS_ID}`}, {__ref: `Product:${COSTUME_ID}`}, {__ref: `Product:${PASS_ID}`}],
			},
		},
		[`Product:${PASS_ID}`]: {
			id: PASS_ID,
			name: 'Expansion Pass',
			invariantName: 'Persona 3 Reload: Expansion Pass',
			localizedStoreDisplayClassification: 'Add-on',
			boxArt: {url: `${CDN}/pass-box.png`},
		},
		[`Product:${COSTUME_ID}`]: {
			id: COSTUME_ID,
			invariantName: 'Costume Set',
			boxArt: {url: `${CDN}/costume-box.png`}
		},
	},
};

/** Page of an add-on: its own media, plus the media of the game it belongs to. */
function addOnPage(productId: string, ownMedia: object[]): string {
	const data = {
		cache: {
			'Concept:1': {media: [media('SCREENSHOT', 'game-shot.jpg')], defaultProduct: {__ref: `Product:${GAME_ID}`}},
			[`Product:${productId}`]: {id: productId, media: ownMedia, personalizedMeta: {media: ownMedia}},
		},
	};
	return `<html lang="en"><script type="application/json">${JSON.stringify(data)}</script></html>`;
}

describe('Store add-on data', () => {
	it('lists the add-ons of a product once each, in store order', () => {
		expect(findAddOnProducts([addOnListCache])).toEqual([
			{productId: PASS_ID, name: 'Expansion Pass', kind: 'Add-on', boxArtUrl: `${CDN}/pass-box.png`},
			{productId: COSTUME_ID, name: 'Costume Set', boxArtUrl: `${CDN}/costume-box.png`},
		]);
		expect(findAddOnProducts([{cache: {ROOT_QUERY: {}}}, 'not json', null])).toEqual([]);
	});

	it('finds the main product of a concept page', () => {
		const concept = {
			cache: {
				'Concept:1': {defaultProduct: {__ref: `Product:${GAME_ID}`}},
				[`Product:${GAME_ID}`]: {id: GAME_ID}
			}
		};
		expect(findDefaultProductId([concept])).toBe(GAME_ID);
		expect(findDefaultProductId([addOnListCache])).toBeNull();
		// Real pages often keep the product in another script than the concept that points to it.
		const split = [{cache: {'Concept:1': {name: 'Game'}}}, {cache: {'Concept:1': {defaultProduct: {__ref: `Product:${GAME_ID}`}}}}];
		expect(findDefaultProductId(split)).toBe(GAME_ID);
		expect(findDefaultProductId([{cache: {'Concept:1': {defaultProduct: {__ref: 'Product:'}}}}])).toBeNull();
		expect(findDefaultProductId([{cache: {'Concept:1': {defaultProduct: {id: GAME_ID}}}}])).toBe(GAME_ID);
	});

	it('keeps the media of the add-on product only', () => {
		const html = addOnPage(PASS_ID, [media('MASTER', 'pass.png')]);
		const documents = [JSON.parse(/<script[^>]*>(.*)<\/script>/.exec(html)?.[1] ?? 'null') as unknown];
		expect(findProductMedia(documents, PASS_ID).map(({role}) => role)).toEqual(['MASTER']);
	});
});

describe('collectAddOnImages', () => {
	const pageUrl = new URL(`https://store.playstation.com/ja-jp/product/${GAME_ID}`);

	it('reads the page of every add-on and tags its images with the add-on', async () => {
		const http = new FakeHttpClient({
			[storeProductUrl('ja-jp', PASS_ID)]: addOnPage(PASS_ID, [
				media('MASTER', 'pass.png'),
				media('GAMEHUB_COVER_ART', 'pass-wide.png'),
				media('SCREENSHOT', 'pass-shot.jpg'),
				media('PREVIEW', 'trailer.mp4', 'VIDEO'),
			]),
			[storeProductUrl('ja-jp', COSTUME_ID)]: addOnPage(COSTUME_ID, [media('MASTER', 'costume.png')]),
		});
		const {images} = await collectAddOnImages([addOnListCache], pageUrl, {http});

		expect(images.map(({
			                   downloadUrl,
			                   category,
			                   variant,
			                   addOn
		                   }) => [downloadUrl.slice(CDN.length + 1), category, variant, addOn?.id])).toEqual([
			['pass.png', 'cover', 'square', PASS_KEY],
			['pass-wide.png', 'cover', 'wide', PASS_KEY],
			['pass-shot.jpg', 'screenshot', undefined, PASS_KEY],
			['costume.png', 'cover', 'square', COSTUME_KEY],
		]);
		expect(images[0]?.addOn).toEqual({
			id: PASS_KEY,
			name: 'Expansion Pass',
			kind: 'Add-on',
			pageUrl: storeProductUrl('ja-jp', PASS_ID)
		});
		// The art of the game, also embedded in those pages, is not taken.
		expect(images.some(({downloadUrl}) => downloadUrl.endsWith('game-shot.jpg'))).toBe(false);
	});

	it('falls back to the square cover of the list when an add-on page cannot be read', async () => {
		const http = new FakeHttpClient({[storeProductUrl('ja-jp', PASS_ID)]: addOnPage(PASS_ID, [media('MASTER', 'pass.png')])});
		const {images} = await collectAddOnImages([addOnListCache], pageUrl, {http});
		expect(images.map(({downloadUrl, addOn}) => [downloadUrl.slice(CDN.length + 1), addOn?.id])).toEqual([
			['pass.png', PASS_KEY],
			['costume-box.png', COSTUME_KEY],
		]);
	});

	it('gets the list from the main product when the page is a concept page', async () => {
		const concept = {
			cache: {
				'Concept:1': {defaultProduct: {__ref: `Product:${GAME_ID}`}},
				[`Product:${GAME_ID}`]: {id: GAME_ID}
			}
		};
		const http = new FakeHttpClient({
			[storeProductUrl('en-gb', GAME_ID)]: `<script type="application/json">${JSON.stringify(addOnListCache)}</script>`,
			[storeProductUrl('en-gb', PASS_ID)]: addOnPage(PASS_ID, [media('MASTER', 'pass.png')]),
			[storeProductUrl('en-gb', COSTUME_ID)]: addOnPage(COSTUME_ID, [media('MASTER', 'costume.png')]),
		});
		const {images} = await collectAddOnImages([concept], new URL('https://store.playstation.com/en-gb/concept/1'), {http});
		expect(images).toHaveLength(2);
		expect(http.requests[0]).toBe(storeProductUrl('en-gb', GAME_ID));
	});

	it('does not read the same product page again and returns nothing without add-ons', async () => {
		const concept = {
			cache: {
				'Concept:1': {defaultProduct: {__ref: `Product:${GAME_ID}`}},
				[`Product:${GAME_ID}`]: {id: GAME_ID}
			}
		};
		const http = new FakeHttpClient();
		expect(await collectAddOnImages([concept], pageUrl, {http})).toEqual({images: [], isListed: false, addOns: [], blocked: false});
		expect(await collectAddOnImages([], pageUrl, {http})).toEqual({images: [], isListed: false, addOns: [], blocked: false});
		expect(http.requests).toEqual([]);
	});

	it('passes a cancellation on', async () => {
		const controller = new AbortController();
		controller.abort(new AppError('aborted'));
		await expect(collectAddOnImages([addOnListCache], pageUrl, {
			http: new FakeHttpClient(),
			signal: controller.signal
		})).rejects.toMatchObject({
			code: 'aborted',
		});
	});
});

describe('collectAddOnImages progress', () => {
	it('reports every add-on page read and says that the list was found', async () => {
		const pageUrl = new URL(`https://store.playstation.com/ja-jp/product/${GAME_ID}`);
		const progress: string[] = [];
		const search = await collectAddOnImages([addOnListCache], pageUrl, {
			http: new FakeHttpClient(),
			onRelatedProgress: ({done, total}) => progress.push(`${done}/${total}`),
		});
		expect(progress).toEqual(['0/2', '1/2', '2/2']);
		expect(search.isListed).toBe(true);
	});
});
