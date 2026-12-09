import {describe, expect, it} from 'vitest';
import {FakeHttpClient, type FakeResponse, FakeProvider, makeImage} from '../../testing/fakes.ts';
import type {RelatedProgress} from '../domain/ExtractionResult.ts';
import {cdxQueryUrl, rawSnapshotUrl, sparklineUrl} from '../utils/archive.ts';
import {StoreArchivesOlderArtSearch} from './StoreArchivesOlderArtSearch.ts';

const PAGE = 'https://games.example.com/es-es/game/1';
const JAPAN = 'https://games.example.com/ja-jp/game/1';
const CDN = 'https://cdn.example.com';
const INSTANT = {delaysMs: [5_000], sleep: async () => undefined};

/** A page that names its images, one per line. */
const page = (...files: string[]) => files.map((file) => `${CDN}/${file}`).join('\n');
/** Captures of a page in one month. */
const sparkline = (year: number, month: number) => JSON.stringify({years: {[year]: Array.from({length: 12}, (_, index) => (index === month - 1 ? 5 : 0))}});

const provider = new FakeProvider({
	extract: async (url, context) => {
		const html = await context.http.getText(url.href, {signal: context.signal});
		return {title: 'Game', images: html.split('\n').filter(Boolean).map((id) => makeImage({id}))};
	},
});

/** The page of the link has one capture month (June 2022), the Japanese page another one (March 2021). */
const responses = (): Record<string, FakeResponse> => ({
	[sparklineUrl(PAGE)]: sparkline(2022, 6),
	[rawSnapshotUrl('20220615', PAGE)]: page('current.png', 'old-es.png'),
	[sparklineUrl(JAPAN)]: sparkline(2021, 3),
	[rawSnapshotUrl('20210315', JAPAN)]: page('old-ja.png', 'old-es.png'),
	[`${CDN}/old-es.png`]: 'png',
	[`${CDN}/old-ja.png`]: 'png',
});

/** List of the captures of a page in March 2021, one per day. */
const listOf = (pageUrl: string) => cdxQueryUrl({url: pageUrl, fields: ['timestamp'], filters: ['statuscode:200'], collapse: 'timestamp:8', from: '20210301', to: '20210331'});

function setup() {
	const pages: Record<string, string> = {'ja-jp': JAPAN};
	return new StoreArchivesOlderArtSearch({
		page: {extractor: provider, url: new URL(PAGE), pageUrl: PAGE},
		knownIds: [`${CDN}/current.png`],
		storePage: (locale) => (pages[locale] ? {extractor: provider, url: new URL(pages[locale]), pageUrl: pages[locale]} : null),
		retry: INSTANT,
	});
}

describe('StoreArchivesOlderArtSearch', () => {
	it('reads the store of the link, then each other store, whose older images carry its locale', async () => {
		const http = new FakeHttpClient(responses());
		const progress: RelatedProgress[] = [];
		const outcome = await setup().search({http, onProgress: (step) => progress.push(step)}, {locales: ['ja-jp'], knownIds: [`${CDN}/current.png`]});

		expect(outcome.images.map(({id, locales}) => [id, locales])).toEqual([
			[`${CDN}/old-es.png`, undefined],
			// An older image of the link store found again in Japan is not repeated.
			[`${CDN}/old-ja.png`, ['ja-jp']],
		]);
		expect(outcome.completeLocales).toEqual(['ja-jp']);
		const sparklines = http.requests.filter((url) => url.includes('sparkline'));
		expect(sparklines).toEqual([sparklineUrl(PAGE), sparklineUrl(JAPAN)]);
		// The steps of every store add up, and the search ends at its total.
		const last = progress.at(-1);
		expect(last?.done).toBe(last?.total);
		expect(progress.every(({done, total}) => done <= total)).toBe(true);
	});

	it('reads a store shown later with the next search, and asks nothing again for the stores read in full', async () => {
		const search = setup();
		const first = await search.search({http: new FakeHttpClient(responses())}, {locales: [], knownIds: [`${CDN}/current.png`]});
		expect(first.images.map(({id}) => id)).toEqual([`${CDN}/old-es.png`]);
		expect(first.completeLocales).toEqual([]);

		const http = new FakeHttpClient(responses());
		const second = await search.search({http}, {locales: ['ja-jp'], knownIds: [`${CDN}/current.png`, `${CDN}/old-es.png`]});
		expect(second.images.map(({id}) => id)).toEqual([`${CDN}/old-ja.png`]);
		expect(second.completeLocales).toEqual(['ja-jp']);
		// The page of the link was read in full: only the Japanese page is asked for.
		expect(http.requests.some((url) => url.includes('es-es'))).toBe(false);

		const again = new FakeHttpClient(responses());
		expect((await search.search({http: again}, {locales: ['ja-jp'], knownIds: []})).images).toEqual([]);
		expect(again.requests).toEqual([]);
	});

	it('leaves out a store whose page is not known, which is not read in full', async () => {
		const http = new FakeHttpClient(responses());
		const outcome = await setup().search({http}, {locales: ['ko-kr'], knownIds: [`${CDN}/current.png`]});
		expect(outcome.completeLocales).toEqual([]);
		expect(http.requests.some((url) => url.includes('ko-kr'))).toBe(false);
	});

	it('does not count a store left by a stop as read in full', async () => {
		const stop = new AbortController();
		stop.abort();
		const outcome = await setup().search({http: new FakeHttpClient(responses()), stopSignal: stop.signal}, {locales: ['ja-jp'], knownIds: []});
		expect(outcome.completeLocales).toEqual([]);
	});

	it('reads a range of days in every store, without counting a store as read in full', async () => {
		const http = new FakeHttpClient({
			[listOf(PAGE)]: JSON.stringify([['timestamp']]),
			[listOf(JAPAN)]: JSON.stringify([['timestamp'], ['20210310120000']]),
			[rawSnapshotUrl('20210310120000', JAPAN)]: page('old-ja.png'),
			[`${CDN}/old-ja.png`]: 'png',
		});
		const search = setup();
		expect(search.byDate).toBe(true);
		const outcome = await search.search({http}, {locales: ['ja-jp'], knownIds: [], range: {from: '2021-03-01', to: '2021-03-31'}});
		expect(outcome.images.map(({id, locales}) => [id, locales])).toEqual([[`${CDN}/old-ja.png`, ['ja-jp']]]);
		expect(outcome.completeLocales).toEqual([]);
		expect(http.requests.some((url) => url.includes('sparkline'))).toBe(false);
	});
});
