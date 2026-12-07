import {describe, expect, it} from 'vitest';
import {AppError, isBlockedError} from '../../core/domain/AppError.ts';
import type {RelatedProgress} from '../../core/domain/ExtractionResult.ts';
import type {HttpClient, HttpProbe, HttpRequestOptions} from '../../core/ports/HttpClient.ts';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {storeConceptUrl, storeProductUrl, toReference} from './addOnImages.ts';
import {RegionalLanguageSearch} from './regionalImages.ts';
import {collectRelatedImages} from './relatedImages.ts';
import {addOnGroupKey, findConceptId, type StoreAddOn} from './storeAddOns.ts';
import {isPlayStationLocale, playStationLocaleOf, REGIONAL_STORE_LOCALES, toLanguageTag} from './storeLocales.ts';
import {mapStorePages, StoreBlockGuard, storeConcurrency, storeRequestPause} from './storeRequests.ts';

const CDN = 'https://image.api.playstation.com/vulcan/ap/rnd/202405';
const CONCEPT_ID = '10002771';
const BLOCKED = new AppError('httpStatus', 'Access Denied', {status: 403, host: 'store.playstation.com'});

const media = (role: string, file: string) => ({__typename: 'Media', role, type: 'IMAGE', url: `${CDN}/${file}`});
const script = (data: unknown) => `<script type="application/json">${JSON.stringify(data)}</script>`;

/** Concept page of a regional store: the art of the game and its main product. */
function conceptPage(cover: string, productId: string): string {
	return script({
		cache: {
			[`Concept:${CONCEPT_ID}`]: {media: [media('MASTER', cover)], defaultProduct: {__ref: `Product:${productId}`}},
			[`Product:${productId}`]: {id: productId},
		},
	});
}

/** Product page of a regional store, listing its add-ons. */
function productPage(productId: string, addOns: readonly {readonly id: string; readonly box: string; readonly name?: string}[]): string {
	return script({
		cache: {
			ROOT_QUERY: {
				[`addOnProductsByProductIdRetrieve({"productId":"${productId}"})`]: {
					addOnProducts: addOns.map(({id}) => ({__ref: `Product:${id}`})),
				},
			},
			...Object.fromEntries(addOns.map(({id, box, name}) => [`Product:${id}`, {
				id,
				name: name ?? id,
				boxArt: {url: `${CDN}/${box}`}
			}])),
		},
	});
}

/** Page of an add-on with its own square cover. */
function addOnPage(productId: string, cover: string): string {
	return script({cache: {[`Product:${productId}`]: {id: productId, media: [media('MASTER', cover)]}}});
}

const JP_PACK: StoreAddOn = {productId: 'JP0005-PPSA03805_00-ADDCONTENT000001', name: '衣装パック', boxArtUrl: `${CDN}/pack-box.png`};
const US_GAME = 'UP0177-PPSA05109_00-P5RGAME000000000';
const EU_GAME = 'EP0177-PPSA05110_00-P5RGAME000000000';
const DE_GAME = 'EP0177-PPSA05110_00-P5RGAME000000001';

/** Pages of three regional stores; the Korean store does not sell the game. */
function storePages(): Record<string, string | AppError> {
	return {
		[storeConceptUrl('en-us', CONCEPT_ID)]: conceptPage('us-cover.png', US_GAME),
		[storeConceptUrl('fr-fr', CONCEPT_ID)]: conceptPage('fr-cover.png', EU_GAME),
		[storeConceptUrl('de-de', CONCEPT_ID)]: conceptPage('fr-cover.png', DE_GAME),
		[storeProductUrl('en-us', US_GAME)]: productPage(US_GAME, [
			// The same pack as in Japan, with the same cover: its page is not read.
			{id: 'UP0177-PPSA05109_00-ADDCONTENT000001', box: 'pack-box.png'},
			// Another label with the same cover: the same art, so its page is not read either.
			{id: 'UP0177-PPSA05109_00-PACKBUNDLE000001', box: 'pack-box.png'},
			// An add-on that the Japanese store does not sell.
			{id: 'UP0177-PPSA05109_00-ADDCONTENT000002', box: 'extra-box.png', name: 'Extra Costume'},
		]),
		[storeProductUrl('fr-fr', EU_GAME)]: productPage(EU_GAME, [
			// The same extra add-on with a European cover: its page is read too.
			{id: 'EP0177-PPSA05110_00-ADDCONTENT000002', box: 'extra-eu-box.png', name: 'Costume supplémentaire'},
		]),
		[storeProductUrl('de-de', DE_GAME)]: productPage(DE_GAME, [
			{id: 'EP0177-PPSA05110_00-ADDCONTENT000002', box: 'extra-eu-box.png'},
		]),
		[storeProductUrl('en-us', 'UP0177-PPSA05109_00-ADDCONTENT000002')]: addOnPage('UP0177-PPSA05109_00-ADDCONTENT000002', 'extra.png'),
		[storeProductUrl('fr-fr', 'EP0177-PPSA05110_00-ADDCONTENT000002')]: addOnPage('EP0177-PPSA05110_00-ADDCONTENT000002', 'extra-eu.png'),
	};
}

function createSearch(): RegionalLanguageSearch {
	return new RegionalLanguageSearch({
		conceptId: CONCEPT_ID,
		pageLocale: 'ja-jp',
		knownAddOns: [{addOn: JP_PACK, reference: toReference(JP_PACK, 'ja-jp')}],
	});
}

const fileOf = (url: string) => url.slice(CDN.length + 1);

/** HTTP client that runs a callback before each request, to act in the middle of a search. */
class HookedHttpClient implements HttpClient {
	readonly #inner: HttpClient;
	readonly #onRequest: (url: string) => void;

	constructor(inner: HttpClient, onRequest: (url: string) => void) {
		this.#inner = inner;
		this.#onRequest = onRequest;
	}

	getText(url: string, options?: HttpRequestOptions): Promise<string> {
		this.#onRequest(url);
		return this.#inner.getText(url, options);
	}

	getBlob(url: string, options?: HttpRequestOptions): Promise<Blob> {
		return this.#inner.getBlob(url, options);
	}

	exists(url: string, options?: HttpRequestOptions): Promise<boolean> {
		return this.#inner.exists(url, options);
	}

	probe(url: string, options?: HttpRequestOptions): Promise<HttpProbe> {
		return this.#inner.probe(url, options);
	}
}

describe('Store request pacing', () => {
	it('reads large batches more slowly', () => {
		expect([1, 12, 13, 40, 41, 300].map(storeConcurrency)).toEqual([6, 6, 3, 3, 2, 2]);
		expect([1, 12, 13, 40, 41, 300].map(storeRequestPause)).toEqual([0, 0, 100, 100, 250, 250]);
	});

	it('tells a refusal of the site from other failures', () => {
		expect(isBlockedError(BLOCKED)).toBe(true);
		expect(isBlockedError(new AppError('httpStatus', 'Too many', {status: 429}))).toBe(true);
		expect(isBlockedError(new AppError('httpStatus', 'Not found', {status: 404}))).toBe(false);
		expect(isBlockedError(new AppError('network'))).toBe(false);
		expect(isBlockedError(new Error('403'))).toBe(false);
	});

	it('keeps the order of the items and drops the ones that fail', async () => {
		const guard = new StoreBlockGuard();
		const values = await mapStorePages(
			[30, 10, 20, 0],
			async (delay) => {
				await new Promise((resolve) => setTimeout(resolve, delay));
				if (delay === 20) throw new AppError('httpStatus', 'Not found', {status: 404});
				return delay;
			},
			guard,
		);
		expect(values).toEqual([30, 10, 0]);
		expect(guard.blocked).toBe(false);
	});

	it('stops the batch at the first refusal and keeps what arrived before', async () => {
		const guard = new StoreBlockGuard();
		const started: number[] = [];
		const values = await mapStorePages(
			Array.from({length: 10}, (_, index) => index),
			async (item, signal) => {
				started.push(item);
				if (item === 0) return item;
				if (item === 2) throw BLOCKED;
				await new Promise((resolve) => setTimeout(resolve, 20));
				signal.throwIfAborted();
				return item;
			},
			guard,
		);
		expect(values).toEqual([0]);
		expect(guard.blocked).toBe(true);
		expect(guard.signal.aborted).toBe(true);
		// The first six requests were already running; the other four never start.
		expect(started).toEqual([0, 1, 2, 3, 4, 5]);
		// A later batch of the same search does not start at all.
		expect(await mapStorePages([1, 2], async (item) => item, guard)).toEqual([]);
	});

	it('keeps what was found when the user stops, and rejects when the user cancels', async () => {
		const stop = new AbortController();
		const stopped = new StoreBlockGuard(undefined, stop.signal);
		const values = await mapStorePages(
			[0, 1, 2],
			async (item, signal) => {
				if (item === 0) return item;
				stop.abort();
				signal.throwIfAborted();
				return item;
			},
			stopped,
		);
		expect(values).toEqual([0]);
		expect(stopped.blocked).toBe(false);
		expect(stopped.isEnded).toBe(true);

		const cancel = new AbortController();
		const guard = new StoreBlockGuard(cancel.signal);
		await expect(
			mapStorePages(
				[0, 1],
				async (item, signal) => {
					cancel.abort(new AppError('aborted'));
					signal.throwIfAborted();
					return item;
				},
				guard,
				cancel.signal,
			),
		).rejects.toMatchObject({code: 'aborted'});
	});

	it('waits before each request of a large batch', async () => {
		const guard = new StoreBlockGuard();
		const startedAt: number[] = [];
		const begin = Date.now();
		await mapStorePages(
			Array.from({length: 13}, (_, index) => index),
			async (item) => {
				startedAt[item] = Date.now() - begin;
				return item;
			},
			guard,
		);
		// Three requests at a time; the ones after the first three wait 100 ms each.
		expect(startedAt.slice(0, 3).every((time) => time < 50)).toBe(true);
		expect(startedAt.slice(3).every((time) => time >= 90)).toBe(true);
	});
});

describe('RegionalLanguageSearch', () => {
	it('offers every regional store, the one of the page included, but never reads that one', async () => {
		const search = createSearch();
		expect(search.pageLocale).toBe('ja-jp');
		expect(search.locales).toEqual(REGIONAL_STORE_LOCALES);
		expect(search.locales).toEqual(expect.arrayContaining(['zh-hant-hk', 'zh-hans-hk', 'zh-hans-cn']));
		const http = new FakeHttpClient(storePages());
		const outcome = await search.search({locales: ['ja-jp'], includeAddOns: true}, {http});
		expect(outcome).toEqual({images: [], blocked: false});
		expect(http.requests).toEqual([]);
	});

	it('gives the concept page of each store, for its older art', () => {
		expect(createSearch().storePage('de-de')).toBe(storeConceptUrl('de-de', CONCEPT_ID));
		expect(createSearch().storePage('xx-yy')).toBeNull();
	});

	it('reads only the stores the user picked, and tags each image with its store', async () => {
		const http = new FakeHttpClient(storePages());
		const outcome = await createSearch().search({locales: ['en-us', 'ja-jp', 'xx-yy', 'en-us'], includeAddOns: false}, {http});
		expect(http.requests).toEqual([storeConceptUrl('en-us', CONCEPT_ID)]);
		expect(outcome.blocked).toBe(false);
		expect(outcome.images.map(({downloadUrl, locales, category, variant}) => [fileOf(downloadUrl), locales, category, variant])).toEqual([
			['us-cover.png', ['en-us'], 'cover', 'square'],
		]);
	});

	it('joins the regional add-ons by label and reads only the covers not seen yet', async () => {
		const http = new FakeHttpClient(storePages());
		const progress: RelatedProgress[] = [];
		const outcome = await createSearch().search(
			{locales: ['en-us', 'fr-fr', 'ko-kr'], includeAddOns: true},
			{http, onProgress: (step) => progress.push(step)},
		);

		expect(outcome.images.map(({downloadUrl, locales, addOn}) => [fileOf(downloadUrl), locales, addOn?.id ?? null])).toEqual([
			['us-cover.png', ['en-us'], null],
			['fr-cover.png', ['fr-fr'], null],
			['extra.png', ['en-us'], 'dlc:ADDCONTENT000002'],
			['extra-eu.png', ['fr-fr'], 'dlc:ADDCONTENT000002'],
		]);
		// Both covers of the extra add-on share one section, named after the first one found.
		const [, , us, eu] = outcome.images;
		expect(eu?.addOn).toBe(us?.addOn);
		expect(us?.addOn).toMatchObject({name: 'Extra Costume', pageUrl: storeProductUrl('en-us', 'UP0177-PPSA05109_00-ADDCONTENT000002')});
		// The pack has the Japanese cover everywhere: its regional page is never read.
		expect(http.requests.some((url) => url.includes('ADDCONTENT000001'))).toBe(false);
		expect(http.requests.some((url) => url.includes('PACKBUNDLE'))).toBe(false);
		// Concept pages (3), product pages of the stores that sell the game (2), new add-on covers (2).
		expect(http.requests).toHaveLength(7);
		expect(progress[0]).toEqual({stage: 'languages', done: 0, total: 3});
		expect(progress.at(-1)).toEqual({stage: 'languages', done: 7, total: 7});
		expect(progress.every(({done, total}, index) => done <= total && (index === 0 || done >= (progress[index - 1]?.done ?? 0)))).toBe(true);
	});

	it('does not read again what an earlier search of the same result read', async () => {
		const http = new FakeHttpClient(storePages());
		const search = createSearch();
		await search.search({locales: ['fr-fr'], includeAddOns: true}, {http});
		const before = http.requests.length;
		const outcome = await search.search({locales: ['de-de'], includeAddOns: true}, {http});
		// The German store shows the European cover of the extra add-on, read by the first search.
		expect(http.requests.slice(before)).toEqual([storeConceptUrl('de-de', CONCEPT_ID), storeProductUrl('de-de', DE_GAME)]);
		expect(outcome.images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['fr-cover.png']);
	});

	it('stops at the first refusal of the Store and returns what it found until then', async () => {
		const pages = {...storePages(), [storeConceptUrl('en-us', CONCEPT_ID)]: BLOCKED};
		const http = new FakeHttpClient(pages);
		const outcome = await createSearch().search({locales: ['fr-fr', 'en-us', 'de-de'], includeAddOns: true}, {http});
		expect(outcome.blocked).toBe(true);
		// The French page arrived before the refusal; no product or add-on page is read afterwards.
		expect(outcome.images.map(({downloadUrl}) => fileOf(downloadUrl))).toContain('fr-cover.png');
		expect(http.requests.every((url) => url.includes('/concept/'))).toBe(true);
	});

	it('stops when the Store refuses an add-on page, keeping the art of the game', async () => {
		const pages = {...storePages(), [storeProductUrl('en-us', 'UP0177-PPSA05109_00-ADDCONTENT000002')]: BLOCKED};
		const outcome = await createSearch().search({locales: ['en-us'], includeAddOns: true}, {http: new FakeHttpClient(pages)});
		expect(outcome).toMatchObject({blocked: true});
		expect(outcome.images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['us-cover.png']);
	});

	it('keeps what it found when the user stops it, and rejects when the user cancels it', async () => {
		const stop = new AbortController();
		const stopping = new HookedHttpClient(new FakeHttpClient(storePages()), (url) => {
			if (url.includes('/product/')) stop.abort();
		});
		const stopped = await createSearch().search({locales: ['en-us', 'fr-fr'], includeAddOns: true}, {
			http: stopping,
			stopSignal: stop.signal
		});
		expect(stopped.blocked).toBe(false);
		expect(stopped.images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['us-cover.png', 'fr-cover.png']);

		const cancel = new AbortController();
		const cancelling = new HookedHttpClient(new FakeHttpClient(storePages()), () => cancel.abort(new AppError('aborted')));
		await expect(
			createSearch().search({locales: ['en-us'], includeAddOns: true}, {http: cancelling, signal: cancel.signal}),
		).rejects.toMatchObject({code: 'aborted'});
	});

	it('reads add-on pages again after a refusal, when a later search asks for them', async () => {
		const refused = {...storePages(), [storeProductUrl('en-us', 'UP0177-PPSA05109_00-ADDCONTENT000002')]: BLOCKED};
		const search = createSearch();
		await search.search({locales: ['en-us'], includeAddOns: true}, {http: new FakeHttpClient(refused)});
		const outcome = await search.search({locales: ['en-us'], includeAddOns: true}, {http: new FakeHttpClient(storePages())});
		expect(outcome.images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['us-cover.png', 'extra.png']);
	});
});

/** Page whose root query names a concept. */
const conceptCache = (key: string) => ({cache: {ROOT_QUERY: {[key]: {}}}});

describe('PlayStation concepts and locales', () => {

	it('finds the concept of a page by priority', () => {
		expect(findConceptId([], new URL('https://store.playstation.com/es-es/concept/228748'))).toBe('228748');
		expect(findConceptId([conceptCache('conceptRetrieve({"conceptId":"10000657"})')], new URL('https://www.playstation.com/es-es/games/helldivers-2/'))).toBe('10000657');
		const productUrl = new URL(`https://store.playstation.com/en-us/product/${US_GAME}`);
		const product = {
			cache: {
				[`Product:${US_GAME}`]: {concept: {__ref: `Concept:${CONCEPT_ID}`}},
				'Concept:1': {},
				'Concept:2': {}
			}
		};
		expect(findConceptId([product], productUrl)).toBe(CONCEPT_ID);
		const mentions = [{cache: {'Concept:5': {}}}, {cache: {'Concept:7': {}}}, {cache: {'Concept:7': {}}}];
		expect(findConceptId(mentions, new URL('https://www.playstation.com/en-us/games/x/'))).toBe('7');
		expect(findConceptId([], new URL('https://www.playstation.com/en-us/games/x/'))).toBeNull();
	});

	it('joins the regional versions of an add-on by its label', () => {
		expect(addOnGroupKey('JP0005-PPSA07651_00-ADDCONTENT100012')).toBe('dlc:ADDCONTENT100012');
		expect(addOnGroupKey('EP0177-PPSA07650_00-ADDCONTENT100012')).toBe('dlc:ADDCONTENT100012');
		expect(addOnGroupKey('A-B-C-D')).toBe('dlc:C-D');
		expect(addOnGroupKey('no-label')).toBe('no-label');
		expect(addOnGroupKey('A-B-')).toBe('A-B-');
	});

	it('reads and converts PlayStation locales', () => {
		expect(playStationLocaleOf(new URL('https://store.playstation.com/zh-hant-hk/product/X'))).toBe('zh-hant-hk');
		expect(playStationLocaleOf(new URL('https://store.playstation.com/JA-JP/concept/1'))).toBe('ja-jp');
		expect(playStationLocaleOf(new URL('https://store.playstation.com/product/X'))).toBeNull();
		expect(isPlayStationLocale('pt-br')).toBe(true);
		expect(isPlayStationLocale('zh-hant-tw')).toBe(true);
		expect(isPlayStationLocale('english')).toBe(false);
		expect(toLanguageTag('zh-hant-hk')).toBe('zh-Hant-HK');
		expect(toLanguageTag('ja-jp')).toBe('ja-JP');
		expect(new Set(REGIONAL_STORE_LOCALES).size).toBe(REGIONAL_STORE_LOCALES.length);
		expect(REGIONAL_STORE_LOCALES.every(isPlayStationLocale)).toBe(true);
	});
});

describe('collectRelatedImages', () => {
	const JP_GAME = 'JP0005-PPSA03805_00-P5RGAME000000000';
	const pageUrl = new URL(`https://store.playstation.com/ja-jp/product/${JP_GAME}`);
	const html = script({
		cache: {
			ROOT_QUERY: {[`addOnProductsByProductIdRetrieve({"productId":"${JP_GAME}"})`]: {addOnProducts: [{__ref: `Product:${JP_PACK.productId}`}]}},
			[`Product:${JP_GAME}`]: {id: JP_GAME, concept: {__ref: `Concept:${CONCEPT_ID}`}},
			[`Product:${JP_PACK.productId}`]: {id: JP_PACK.productId, name: JP_PACK.name, boxArt: {url: JP_PACK.boxArtUrl}},
		},
	});
	const base = {title: 'P5R', images: []};

	it('offers the search in other languages without running it', async () => {
		const http = new FakeHttpClient({[storeProductUrl('ja-jp', JP_PACK.productId)]: addOnPage(JP_PACK.productId, 'pack.png')});
		const related = await collectRelatedImages(html, pageUrl, {http}, base);
		expect(related.images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['pack.png']);
		expect(related.notices).toEqual([]);
		expect(related.languageSearch?.pageLocale).toBe('ja-jp');
		expect(related.languageSearch?.locales).toContain('ja-jp');
		// The add-on page, and the concept pages of the Stores that may have the console art. No product
		// page of another Store is read: the search in other languages waits for the user.
		expect(http.requests).toEqual([
			storeProductUrl('ja-jp', JP_PACK.productId),
			...['en-us', 'en-gb', 'en-sg', 'ko-kr'].map((locale) => storeConceptUrl(locale, CONCEPT_ID)),
		]);
	});

	it('says that the add-ons are incomplete when the Store refuses their pages', async () => {
		const http = new FakeHttpClient({[storeProductUrl('ja-jp', JP_PACK.productId)]: BLOCKED});
		const related = await collectRelatedImages(html, pageUrl, {http}, base, {
			unlistedAddOnsNotice: () => ({code: 'addOnsNotListed'}),
		});
		expect(related.notices).toEqual([{code: 'storeBlocked'}]);
		expect(related.images).toEqual([]);
	});

	it('offers no search when the page names no concept', async () => {
		const related = await collectRelatedImages('<html lang="en"></html>', new URL('https://www.playstation.com/en-us/games/x/'), {http: new FakeHttpClient()}, base);
		expect(related.languageSearch).toBeUndefined();
	});
});
