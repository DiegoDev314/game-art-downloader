import {describe, expect, it} from 'vitest';
import {FakeHttpClient, FakeProvider, makeImage} from '../../testing/fakes.ts';
import {AppError} from '../domain/AppError.ts';
import type {LanguageSearch, LanguageSearchContext, LanguageSearchRequest, OlderArtRequest} from '../domain/ExtractionResult.ts';
import type {DiscoveredImage} from '../domain/ImageAsset.ts';
import {CategoryFolderNamingStrategy} from '../naming/CategoryFolderNamingStrategy.ts';
import {ImageExtractionService} from './ImageExtractionService.ts';
import {ProviderRegistry} from './ProviderRegistry.ts';

function createService(provider: FakeProvider) {
	return new ImageExtractionService({
		registry: new ProviderRegistry([provider]),
		http: new FakeHttpClient(),
		naming: new CategoryFolderNamingStrategy(),
	});
}

describe('ImageExtractionService', () => {
	it('rejects invalid input', async () => {
		await expect(createService(new FakeProvider()).extract('nope')).rejects.toMatchObject({code: 'invalidUrl'});
	});

	it('reports unknown sites with their host', async () => {
		await expect(createService(new FakeProvider()).extract('https://unknown.example.org/x')).rejects.toMatchObject({
			code: 'unsupportedSite',
			details: {host: 'unknown.example.org'},
		});
	});

	it('reports unsupported pages of known sites', async () => {
		const provider = new FakeProvider({handles: (url) => url.pathname.startsWith('/game/')});
		await expect(createService(provider).extract('games.example.com/news')).rejects.toMatchObject({code: 'unsupportedPage'});
	});

	it('propagates provider errors as AppErrors', async () => {
		const provider = new FakeProvider({
			extract: async () => {
				throw new AppError('httpStatus', 'Not found', {status: 404});
			},
		});
		await expect(createService(provider).extract('https://games.example.com/game/1')).rejects.toMatchObject({
			code: 'httpStatus',
			details: {status: 404},
		});
	});

	it('fails when the page has no images', async () => {
		await expect(createService(new FakeProvider()).extract('https://games.example.com/game/1')).rejects.toMatchObject({
			code: 'noImages',
		});
	});

	it('removes duplicates, sorts by category and names the files', async () => {
		const provider = new FakeProvider({
			extract: async () => ({
				title: '  Game X  ',
				images: [
					makeImage({id: 'shot-1', category: 'screenshot'}),
					makeImage({id: 'logo', category: 'logo'}),
					makeImage({id: 'cover', category: 'cover', variant: 'portrait'}),
					makeImage({id: 'shot-1', category: 'screenshot'}),
					makeImage({id: 'shot-2', category: 'screenshot'}),
				],
			}),
		});
		const result = await createService(provider).extract('https://games.example.com/game/1');
		expect(result).toMatchObject({providerId: 'fake', providerName: 'Fake fake', title: 'Game X'});
		expect(result.sourceUrl).toBe('https://games.example.com/game/1');
		expect(result.assets.map(({id, fileStem}) => `${id}:${fileStem}`)).toEqual([
			'cover:cover-portrait-01',
			'shot-1:screenshot-01',
			'shot-2:screenshot-02',
			'logo:logo-01',
		]);
	});
});

describe('ImageExtractionService progressive results', () => {
	it('hands over the images of the game first, then the complete result with its notices', async () => {
		const game = makeImage({id: 'https://cdn.example.com/cover.png', category: 'cover'});
		const addOn = makeImage({
			id: 'https://cdn.example.com/dlc.png',
			category: 'cover',
			addOn: {id: 'DLC1', name: 'Expansion'}
		});
		const provider = new FakeProvider({
			extract: async (_url, context) => {
				context.onPartialResult?.({title: 'Game', images: [game]});
				context.onRelatedProgress?.({stage: 'addOns', done: 1, total: 1});
				return {title: 'Game', images: [game, addOn], notices: [{code: 'addOnsNotListed'}]};
			},
		});
		const partials: number[] = [];
		const progress: string[] = [];
		const result = await createService(provider).extract('https://games.example.com/game/1', undefined, {
			onPartialResult: (partial) => {
				expect(partial.isComplete).toBe(false);
				partials.push(partial.assets.length);
			},
			onRelatedProgress: ({done, total}) => progress.push(`${done}/${total}`),
		});
		expect(partials).toEqual([1]);
		expect(progress).toEqual(['1/1']);
		expect(result.isComplete).toBe(true);
		expect(result.assets.map(({id}) => id)).toEqual([game.id, addOn.id]);
		expect(result.notices).toEqual([{code: 'addOnsNotListed'}]);
	});
});

/** Language search that answers with fixed images and records what it was asked. */
function fakeLanguageSearch(images: readonly DiscoveredImage[], blocked = false) {
	const calls: {request: LanguageSearchRequest; context: LanguageSearchContext}[] = [];
	const search: LanguageSearch = {
		pageLocale: 'en-us',
		locales: ['ja-jp', 'fr-fr'],
		search: async (request, context) => {
			calls.push({request, context});
			context.onProgress?.({stage: 'languages', done: 1, total: 1});
			return {images, blocked};
		},
	};
	return {search, calls};
}

describe('ImageExtractionService search in other languages', () => {
	const own = makeImage({id: 'https://cdn.example.com/cover.png', category: 'cover', variant: 'square'});
	const shot = makeImage({id: 'https://cdn.example.com/shot.png', category: 'screenshot'});
	const dlc = makeImage({id: 'https://cdn.example.com/dlc.png', category: 'cover', addOn: {id: 'dlc:X', name: 'Pack'}});

	async function extractWith(languageSearch: LanguageSearch, url = 'https://games.example.com/game/1') {
		const service = createService(new FakeProvider({extract: async () => ({title: 'Game', images: [own, shot, dlc], languageSearch})}));
		return {service, result: await service.extract(url)};
	}

	it('keeps the search offered by the provider, but not for an archived page', async () => {
		const {search} = fakeLanguageSearch([]);
		expect((await extractWith(search)).result.languageSearch).toBe(search);
		const archived = await extractWith(search, 'https://web.archive.org/web/20230121145624/https://games.example.com/game/1');
		expect(archived.result.snapshot).toBeDefined();
		expect(archived.result.languageSearch).toBeUndefined();
	});

	it('adds the new images, joins the locales of repeated ones and keeps the names of the others', async () => {
		const jp = makeImage({id: 'https://cdn.example.com/cover-jp.png', category: 'cover', variant: 'square', locales: ['ja-jp']});
		const jpAgain = {...jp, locales: ['fr-fr']};
		const jpDlc = makeImage({id: 'https://cdn.example.com/dlc-jp.png', category: 'cover', addOn: {id: 'dlc:X', name: 'パック'}, locales: ['ja-jp']});
		// The page already shows this image: it is not repeated, and it gets no locale.
		const ownAgain = {...own, locales: ['ja-jp']};
		const {search, calls} = fakeLanguageSearch([jp, ownAgain, jpDlc, jpAgain]);
		const {service, result} = await extractWith(search);
		const progress: string[] = [];
		const controller = new AbortController();
		const stop = new AbortController();

		const {result: merged, blocked} = await service.searchOtherLanguages(
			result,
			{locales: ['ja-jp', 'fr-fr'], includeAddOns: true},
			{signal: controller.signal, stopSignal: stop.signal, onRelatedProgress: ({done, total}) => progress.push(`${done}/${total}`)},
		);

		expect(blocked).toBe(false);
		expect(calls[0]?.request).toEqual({locales: ['ja-jp', 'fr-fr'], includeAddOns: true});
		expect(calls[0]?.context.signal).toBe(controller.signal);
		expect(calls[0]?.context.stopSignal).toBe(stop.signal);
		expect(progress).toEqual(['1/1']);
		expect(merged.assets.map(({id, fileStem, locales}) => [id.slice('https://cdn.example.com/'.length), fileStem, locales ?? null])).toEqual([
			['cover.png', 'cover-square-01', null],
			['cover-jp.png', 'cover-square-ja-jp-01', ['ja-jp', 'fr-fr']],
			['shot.png', 'screenshot-01', null],
			['dlc.png', 'cover-01', null],
			['dlc-jp.png', 'cover-ja-jp-01', ['ja-jp']],
		]);
		// The images of the page keep their file names.
		for (const asset of result.assets) expect(merged.assets.find(({id}) => id === asset.id)?.fileStem).toBe(asset.fileStem);
		expect(merged).toMatchObject({title: 'Game', sourceUrl: result.sourceUrl, languageSearch: search, isComplete: true});
	});

	it('passes on a refusal of the site with the images found', async () => {
		const jp = makeImage({id: 'https://cdn.example.com/cover-jp.png', category: 'cover', locales: ['ja-jp']});
		const {search} = fakeLanguageSearch([jp], true);
		const {service, result} = await extractWith(search);
		const outcome = await service.searchOtherLanguages(result, {locales: ['ja-jp'], includeAddOns: false});
		expect(outcome.blocked).toBe(true);
		expect(outcome.result.assets).toHaveLength(4);
	});

	it('fails without a search, and when the user cancels', async () => {
		const service = createService(new FakeProvider());
		const plain = {
			providerId: 'fake',
			providerName: 'Fake',
			sourceUrl: 'https://games.example.com/game/1',
			title: null,
			assets: [],
			notices: [],
			isComplete: true,
		};
		await expect(service.searchOtherLanguages(plain, {locales: ['ja-jp'], includeAddOns: false})).rejects.toMatchObject({code: 'unsupportedPage'});

		const {search} = fakeLanguageSearch([]);
		const {service: withSearch, result} = await extractWith(search);
		const controller = new AbortController();
		controller.abort();
		await expect(
			withSearch.searchOtherLanguages(result, {locales: ['ja-jp'], includeAddOns: false}, {signal: controller.signal}),
		).rejects.toMatchObject({code: 'aborted'});
	});
});

describe('ImageExtractionService search for older art', () => {
	const own = makeImage({id: 'https://cdn.example.com/header.jpg', category: 'cover', variant: 'wide'});
	const seasonal = makeImage({id: 'https://cdn.example.com/header_alt.jpg', category: 'cover', variant: 'wide', version: {kind: 'seasonal'}});
	const older = makeImage({id: 'archive:A', category: 'cover', variant: 'wide', version: {kind: 'archived', date: '2021-01-20T19:04:54.000Z'}});
	const past = makeImage({id: 'https://cdn.example.com/header_alt_1.jpg', category: 'cover', variant: 'wide', version: {kind: 'pastSeasonal'}});

	it('adds the older art with names that say so, keeps the other names, and is not offered for an archived page', async () => {
		const olderArtSearch = {search: async () => ({images: [older, own, past], blocked: false})};
		const service = createService(new FakeProvider({extract: async () => ({title: 'Game', images: [own, seasonal], olderArtSearch})}));
		const result = await service.extract('https://games.example.com/game/1');
		expect(result.olderArtSearch).toBe(olderArtSearch);
		expect(result.assets.map(({fileStem}) => fileStem)).toEqual(['cover-wide-01', 'cover-wide-seasonal-01']);

		const {result: merged, blocked} = await service.searchOlderArt(result, []);
		expect(blocked).toBe(false);
		expect(merged.assets.map(({fileStem}) => fileStem)).toEqual([
			'cover-wide-01',
			'cover-wide-seasonal-01',
			'cover-wide-archived-2021-01',
			'cover-wide-seasonal-past-01',
		]);

		const archived = await service.extract('https://web.archive.org/web/2023/https://games.example.com/game/1');
		expect(archived.olderArtSearch).toBeUndefined();
		await expect(service.searchOlderArt(archived, [])).rejects.toMatchObject({code: 'unsupportedPage'});
	});

	it('passes a range of days only to a search that reads days', async () => {
		const requests: (OlderArtRequest | undefined)[] = [];
		const record = async (_context: LanguageSearchContext, request?: OlderArtRequest) => {
			requests.push(request);
			return {images: [], blocked: false};
		};
		const range = {from: '2026-11-01', to: '2026-12-08'};
		for (const olderArtSearch of [{byDate: true, search: record}, {search: record}]) {
			const service = createService(new FakeProvider({extract: async () => ({title: 'Game', images: [own], olderArtSearch})}));
			await service.searchOlderArt(await service.extract('https://games.example.com/game/1'), [], {range});
		}
		expect(requests.map((request) => request?.range)).toEqual([range, undefined]);
	});
});
