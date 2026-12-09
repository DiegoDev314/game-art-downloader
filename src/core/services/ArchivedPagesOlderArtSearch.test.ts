import {describe, expect, it} from 'vitest';
import {FakeHttpClient, type FakeResponse, FakeProvider, makeImage} from '../../testing/fakes.ts';
import {AppError} from '../domain/AppError.ts';
import type {ExtractionContext} from '../ports/ImageProvider.ts';
import type {HttpRequestOptions} from '../ports/HttpClient.ts';
import {CategoryFolderNamingStrategy} from '../naming/CategoryFolderNamingStrategy.ts';
import {cdxQueryUrl, rawSnapshotUrl, sparklineUrl} from '../utils/archive.ts';
import {ArchivedPagesOlderArtSearch} from './ArchivedPagesOlderArtSearch.ts';
import {StoreArchivesOlderArtSearch} from './StoreArchivesOlderArtSearch.ts';
import {ImageExtractionService} from './ImageExtractionService.ts';
import {ProviderRegistry} from './ProviderRegistry.ts';

const PAGE = 'https://games.example.com/game/1';
const CDN = 'https://cdn.example.com';
const BUSY = new AppError('httpStatus', 'Temporarily Offline', {status: 503});
/** Instant pauses, so the tests do not wait. */
const INSTANT = {delaysMs: [5_000, 15_000], sleep: async () => undefined};

/** A page that names its images, one per line. */
const page = (...files: string[]) => files.map((file) => `${CDN}/${file}`).join('\n');

/** Provider that reads the images named by its page, and records the context of each read. */
function pageProvider(contexts: ExtractionContext[] = []) {
	return new FakeProvider({
		extract: async (url, context) => {
			contexts.push(context);
			const html = await context.http.getText(url.href, {signal: context.signal});
			if (html === 'unknown layout') throw new AppError('invalidContent', 'Unknown layout');
			return {title: 'Game', images: html.split('\n').filter(Boolean).map((id) => makeImage({id}))};
		},
	});
}

/** The page has two months of captures: three in March 2021, ten in June 2022. */
const responses = (): Record<string, FakeResponse> => ({
	[sparklineUrl(PAGE)]: JSON.stringify({years: {2021: [0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2022: [0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0, 0]}}),
	[rawSnapshotUrl('20220615', PAGE)]: page('current.png', 'key-art-2022.png', 'gone.png'),
	[rawSnapshotUrl('20210315', PAGE)]: page('key-art-2021.png', 'key-art-2022.png'),
	// The store still has two old images; the third one is only in the archive.
	[`${CDN}/key-art-2022.png`]: 'png',
	[`${CDN}/key-art-2021.png`]: 'png',
	[rawSnapshotUrl('20220615', `${CDN}/gone.png`)]: 'png',
});

/** {@link FakeHttpClient} whose first answers for some URLs are errors. */
class FlakyHttpClient extends FakeHttpClient {
	readonly #failures: Map<string, AppError[]>;

	constructor(answers: Record<string, FakeResponse>, failures: Record<string, AppError[]>) {
		super(answers);
		this.#failures = new Map(Object.entries(failures));
	}

	override async getText(url: string, options?: HttpRequestOptions): Promise<string> {
		const next = this.#failures.get(url)?.shift();
		if (next) {
			this.requests.push(url);
			throw next;
		}
		return super.getText(url, options);
	}
}

const search = (contexts?: ExtractionContext[]) => new ArchivedPagesOlderArtSearch({
	extractor: pageProvider(contexts),
	url: new URL(PAGE),
	pageUrl: PAGE,
	knownIds: [`${CDN}/current.png`],
}, INSTANT);

describe('ArchivedPagesOlderArtSearch', () => {
	it('reads the archived pages from the most recent month down and keeps the images that the result does not have', async () => {
		const http = new FakeHttpClient(responses());
		const contexts: ExtractionContext[] = [];
		const batches: string[][] = [];
		const outcome = await search(contexts).search({http, onImages: (images) => batches.push(images.map(({id}) => id))});

		expect(outcome).toMatchObject({blocked: false, incomplete: false});
		const pages = http.requests.filter((url) => url.endsWith(PAGE) && url.includes('/web/'));
		expect(pages).toEqual([rawSnapshotUrl('20220615', PAGE), rawSnapshotUrl('20210315', PAGE)]);
		// The provider reads each copy as a snapshot, without other pages.
		expect(contexts.every(({isArchive, pageOnly}) => isArchive && pageOnly)).toBe(true);

		// The older page also shows key-art-2022.png: it is given again, with the older date.
		expect(batches).toEqual([[`${CDN}/key-art-2022.png`, `${CDN}/gone.png`], [`${CDN}/key-art-2021.png`, `${CDN}/key-art-2022.png`]]);
		const [kept, archived, older, redated] = outcome.images;
		// An image that the store still has is downloaded from the store, and dated by the month of the page.
		expect(kept).toMatchObject({downloadUrl: `${CDN}/key-art-2022.png`, version: {kind: 'archived'}});
		expect(kept?.version?.date?.slice(0, 7)).toBe('2022-06');
		// One that the store no longer has comes from the archive.
		expect(archived).toMatchObject({id: `${CDN}/gone.png`, downloadUrl: rawSnapshotUrl('20220615', `${CDN}/gone.png`), previewUrl: rawSnapshotUrl('20220615', `${CDN}/gone.png`)});
		expect(older?.version?.date?.slice(0, 7)).toBe('2021-03');
		expect(redated).toMatchObject({downloadUrl: `${CDN}/key-art-2022.png`});
		expect(redated?.version?.date?.slice(0, 7)).toBe('2021-03');
		// The current image and an image already found are not checked again.
		expect(http.requests.filter((url) => url.startsWith('HEAD ') && url.endsWith('key-art-2022.png'))).toHaveLength(1);
		expect(http.requests.some((url) => url.endsWith('current.png'))).toBe(false);
	});

	it('reads the most recent month first, even when older months have more captures', async () => {
		const http = new FakeHttpClient({
			...responses(),
			// The art replaced last is in the only capture of the last month.
			[sparklineUrl(PAGE)]: JSON.stringify({years: {2021: [0, 0, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2022: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]}}),
		});
		await search().search({http});
		const pages = http.requests.filter((url) => url.endsWith(PAGE) && url.includes('/web/'));
		expect(pages).toEqual([rawSnapshotUrl('20220615', PAGE), rawSnapshotUrl('20210315', PAGE)]);
	});

	describe('in a range of days', () => {
		const range = {from: '2022-06-01', to: '2022-06-30'};
		const list = cdxQueryUrl({url: PAGE, fields: ['timestamp'], filters: ['statuscode:200'], collapse: 'timestamp:8', from: '20220601', to: '20220630'});
		/** Two captures in June 2022: the art changed between them. */
		const rangeResponses = (): Record<string, FakeResponse> => ({
			[list]: JSON.stringify([['timestamp'], ['20220602080000'], ['20220620093000']]),
			[rawSnapshotUrl('20220620093000', PAGE)]: page('current.png', 'key-art-2022.png'),
			[rawSnapshotUrl('20220602080000', PAGE)]: page('spring-sale.png', 'key-art-2022.png'),
			[`${CDN}/key-art-2022.png`]: 'png',
			[`${CDN}/spring-sale.png`]: 'png',
		});

		it('reads the first capture of every day that the archive lists, the most recent first, dated by its time', async () => {
			const http = new FakeHttpClient(rangeResponses());
			const outcome = await search().search({http}, {locales: [], knownIds: [], range});
			expect(outcome).toMatchObject({blocked: false, incomplete: false});
			expect(http.requests.filter((url) => !url.startsWith('HEAD '))).toEqual([
				list,
				rawSnapshotUrl('20220620093000', PAGE),
				rawSnapshotUrl('20220602080000', PAGE),
			]);
			const sale = outcome.images.find(({id}) => id.endsWith('spring-sale.png'));
			expect(sale?.version).toEqual({kind: 'archived', date: '2022-06-02T08:00:00.000Z'});
			// key-art-2022.png is given first with the later page, then again with the older one.
			expect(outcome.images.filter(({id}) => id.endsWith('key-art-2022.png')).map(({version}) => version?.date)).toEqual([
				'2022-06-20T09:30:00.000Z',
				'2022-06-02T08:00:00.000Z',
			]);
		});

		it('leaves a list that the archive does not give for a later search, and never reads the months for it', async () => {
			const target = search();
			const first = await target.search({http: new FlakyHttpClient(rangeResponses(), {[list]: [BUSY, BUSY, BUSY]})}, {locales: [], knownIds: [], range});
			expect(first).toMatchObject({incomplete: true, images: []});

			const http = new FakeHttpClient(rangeResponses());
			const second = await target.search({http}, {locales: [], knownIds: [], range});
			expect(second.incomplete).toBe(false);
			expect(http.requests).not.toContain(sparklineUrl(PAGE));
			expect(http.requests[0]).toBe(list);
			// Read again, the same range asks nothing more.
			const again = new FakeHttpClient(rangeResponses());
			await target.search({http: again}, {locales: [], knownIds: [], range});
			expect(again.requests).toEqual([]);
		});
	});

	it('leaves a page that the archive does not give for a later search, which reads only that page', async () => {
		const target = search();
		const busy = rawSnapshotUrl('20210315', PAGE);
		const first = await target.search({http: new FlakyHttpClient(responses(), {[busy]: [BUSY, BUSY, BUSY]})});
		expect(first.incomplete).toBe(true);
		expect(first.images.map(({id}) => id)).toEqual([`${CDN}/key-art-2022.png`, `${CDN}/gone.png`]);

		const http = new FakeHttpClient(responses());
		const second = await target.search({http});
		expect(second.incomplete).toBe(false);
		expect(http.requests.filter((url) => !url.startsWith('HEAD '))).toEqual([busy]);
		expect(second.images.map(({id}) => id)).toEqual([`${CDN}/key-art-2021.png`, `${CDN}/key-art-2022.png`]);
	});

	it('counts a page that the provider cannot read as read, and a page that the archive does not have', async () => {
		const http = new FakeHttpClient({...responses(), [rawSnapshotUrl('20220615', PAGE)]: 'unknown layout'});
		const missing = {...responses()};
		delete missing[rawSnapshotUrl('20210315', PAGE)];
		expect((await search().search({http})).incomplete).toBe(false);
		expect((await search().search({http: new FakeHttpClient(missing)})).incomplete).toBe(false);
	});

	it('is offered for a page whose provider has no search of its own, and keys the archive by the page it read', async () => {
		const http = new FakeHttpClient({[PAGE]: page('current.png'), ...responses()});
		const service = new ImageExtractionService({
			registry: new ProviderRegistry([pageProvider()]),
			http,
			naming: new CategoryFolderNamingStrategy(),
		});
		const result = await service.extract(PAGE);
		expect(result.olderArtSearch).toBeInstanceOf(StoreArchivesOlderArtSearch);

		const older = await service.searchOlderArt(result, []);
		const ids = older.result.assets.map(({id}) => id);
		expect(ids.toSorted()).toEqual([`${CDN}/current.png`, `${CDN}/gone.png`, `${CDN}/key-art-2021.png`, `${CDN}/key-art-2022.png`]);
		// The image given again keeps one place in the result, with the older date.
		expect(older.result.assets.find(({id}) => id.endsWith('key-art-2022.png'))?.version?.date?.slice(0, 7)).toBe('2021-03');
		expect(http.requests).toContain(sparklineUrl(PAGE));

		// A snapshot given by the user has no search for older art.
		const snapshot = await service.extract(rawSnapshotUrl('20220615', PAGE).replace('id_/', '/'));
		expect(snapshot.olderArtSearch).toBeUndefined();
	});
});
