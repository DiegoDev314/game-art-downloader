import {describe, expect, it} from 'vitest';
import {AppError} from '../../core/domain/AppError.ts';
import type {DiscoveredImage} from '../../core/domain/ImageAsset.ts';
import type {HttpRequestOptions} from '../../core/ports/HttpClient.ts';
import {rawSnapshotUrl, sparklineUrl} from '../../core/utils/archive.ts';
import {FakeHttpClient, type FakeResponse} from '../../testing/fakes.ts';
import {CDX_HEADER} from './__fixtures__/api.ts';
import {archiveQueryUrl, findArtUrls, firstCaptures, parseArchivedArt, readArtFile, SteamOlderArtSearch} from './olderArt.ts';
import {legacyArtUrl} from './storeImages.ts';

const GAME = '1091500';
const OLD_CDN = {host: 'steamcdn-a.akamaihd.net', folder: 'steam/apps/'};
const STORE_PAGE = `https://store.steampowered.com/app/${GAME}/`;
const HASH = 'a'.repeat(40);
const ART = `https://cdn.akamai.steamstatic.com/steam/apps/${GAME}`;
const BUSY = new AppError('httpStatus', 'Temporarily Offline', {status: 503});
/** Instant pauses, so the tests do not wait. */
const INSTANT = {delaysMs: [5_000, 15_000], sleep: async () => undefined};

/** {@link FakeHttpClient} whose first answers for some URLs are errors. */
class FlakyHttpClient extends FakeHttpClient {
	readonly #failures: Map<string, AppError[]>;

	constructor(responses: Record<string, FakeResponse>, failures: Record<string, AppError[]>) {
		super(responses);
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

const page = (...urls: string[]) => `<html><body>${urls.map((url) => `<img src="${url}">`).join('')}</body></html>`;
const OLD_ART = `https://${OLD_CDN.host}/${OLD_CDN.folder}${GAME}`;
const CDX = archiveQueryUrl(OLD_CDN.host, OLD_CDN.folder, GAME);
/** The list of captures of the former CDN fails every attempt. */
const listDown = () => ({[CDX]: [BUSY, BUSY, BUSY]});
/**
 * A game with past seasonal art, one list of captures and two months of archived pages. The
 * pages name three `?t=` of the header, but only two different files (by size).
 */
const responses = (): Record<string, FakeResponse> => ({
	[legacyArtUrl(GAME, 'header_alt_assets_1.jpg')]: 'jpg',
	[CDX]: JSON.stringify(CDX_HEADER),
	// The other CDNs answer 404 (no fake response): the archive has nothing there.
	[sparklineUrl(STORE_PAGE)]: JSON.stringify({years: {2020: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 14, 0], 2021: [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]}}),
	[rawSnapshotUrl('20201115', STORE_PAGE)]: page(
		`${OLD_ART}/header.jpg?t=1600000000`,
		`${OLD_ART}/ss_${HASH}.1920x1080.jpg?t=1600000000`,
		`${OLD_ART}/extras/Award.png?t=1600000000`,
		`${OLD_ART}/capsule_231x87.jpg?t=1600000000`,
		// A file of a CDN whose list answered: the list already has it.
		`${ART}/page_bg_raw.jpg?t=1600000000`,
	),
	[rawSnapshotUrl('20210215', STORE_PAGE)]: page(
		`${OLD_ART}/header.jpg?t=1600000000`,
		`${OLD_ART}/header.jpg?t=1610000000`,
		`${OLD_ART}/header.jpg?t=1620000000`,
	),
	[rawSnapshotUrl('20201115', `${OLD_ART}/header.jpg?t=1600000000`)]: 'header-1',
	[rawSnapshotUrl('20210215', `${OLD_ART}/header.jpg?t=1610000000`)]: 'header-two',
	[rawSnapshotUrl('20210215', `${OLD_ART}/header.jpg?t=1620000000`)]: 'header-1',
	[legacyArtUrl(GAME, `ss_${HASH}.jpg`)]: 'jpg',
	[rawSnapshotUrl('20201115', `${OLD_ART}/extras/Award.png?t=1600000000`)]: 'png',
});

const read = (rest: string) => readArtFile(GAME, rest, `${ART}/${rest}`);
const sources = (images: readonly DiscoveredImage[]) => images.map(({sourceName, version}) => `${sourceName} ${version?.kind}`);
const isListed = ({id}: DiscoveredImage) => /^archive:[A-Z0-9]{32}$/.test(id);
const isArchived = (url: string) => url.startsWith('https://web.archive.org/');

describe('SteamOlderArtSearch', () => {

	it('finds past seasonal art and the files that the lists of captures name, without reading any archived page', async () => {
		const http = new FakeHttpClient(responses());
		const batches: string[][] = [];
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: 2}, INSTANT).search({
			http,
			onImages: (images) => batches.push(images.map(({sourceName}) => sourceName)),
		});

		expect(outcome).toMatchObject({blocked: false, incomplete: false});
		// One request per CDN: every list answered, so no page is needed.
		expect(http.requests.filter(isArchived)).toHaveLength(4);
		expect(http.requests.some((url) => url.includes('/__wb/sparkline') || url.endsWith(STORE_PAGE))).toBe(false);

		// The list gives the four different headers of the former CDN, dated by their first capture.
		const listed = outcome.images.filter(isListed);
		expect(listed.map(({version}) => version?.date?.slice(0, 10))).toEqual(['2019-06-09', '2020-05-24', '2022-02-17', '2023-10-21']);
		expect(listed[0]?.id).toBe('archive:5LNJ37GCLU4SNKTVL36LCDU4REIFSNVQ');
		expect(outcome.images.map(({sourceName}) => sourceName)).toContain('header_alt_assets_1.jpg');

		// Every image was given as soon as it was found.
		expect(batches.flat()).toHaveLength(outcome.images.length);
	});

	it('when a list does not answer, reads the archived pages for the files of that CDN, busiest month first', async () => {
		const http = new FlakyHttpClient(responses(), listDown());
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: null}, INSTANT).search({http});

		expect(outcome.incomplete).toBe(true);
		const pages = http.requests.filter((url) => isArchived(url) && url.endsWith(STORE_PAGE));
		expect(pages).toEqual([rawSnapshotUrl('20201115', STORE_PAGE), rawSnapshotUrl('20210215', STORE_PAGE)]);
		// The file of a CDN whose list answered is not checked.
		expect(http.requests.filter((url) => url.includes('page_bg_raw.jpg?t='))).toEqual([]);

		// Three `?t=` of the header, two different files: the versions are told apart by their size.
		const fromPages = outcome.images.filter(({version}) => version?.kind === 'archived');
		expect(sources(fromPages)).toEqual(['header.jpg archived', `ss_${HASH}.jpg archived`, 'Award.png archived', 'header.jpg archived']);
		const [header, screenshot, award, newer] = fromPages;
		expect(header).toMatchObject({category: 'cover', variant: 'wide', downloadUrl: rawSnapshotUrl('20201115', `${OLD_ART}/header.jpg?t=1600000000`)});
		expect(header?.version?.date).toBe(new Date(1_600_000_000_000).toISOString());
		expect(newer?.downloadUrl).toBe(rawSnapshotUrl('20210215', `${OLD_ART}/header.jpg?t=1610000000`));
		// The screenshot comes from the Steam CDN, which still has it.
		expect(screenshot).toMatchObject({category: 'screenshot', id: legacyArtUrl(GAME, `ss_${HASH}.jpg`), downloadUrl: legacyArtUrl(GAME, `ss_${HASH}.jpg`)});
		expect(award).toMatchObject({category: 'other', downloadUrl: rawSnapshotUrl('20201115', `${OLD_ART}/extras/Award.png?t=1600000000`)});
	});

	it('waits for a busy archive and tries again, saying how long it waits', async () => {
		const http = new FlakyHttpClient(responses(), {[CDX]: [BUSY]});
		const waits: number[] = [];
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: null}, INSTANT).search({
			http,
			onProgress: ({retryInSeconds}) => {
				if (retryInSeconds !== undefined) waits.push(retryInSeconds);
			},
		});
		expect(waits).toEqual([5]);
		expect(outcome.incomplete).toBe(false);
		expect(http.requests.filter((url) => url === CDX)).toHaveLength(2);
	});

	it('leaves a source that keeps failing for a later search, which reads only what is missing', async () => {
		const search = new SteamOlderArtSearch({appid: GAME, activeSeasonal: null}, INSTANT);
		const first = await search.search({http: new FlakyHttpClient(responses(), listDown())});
		expect(first.incomplete).toBe(true);
		expect(first.images.some(isListed)).toBe(false);

		const http = new FakeHttpClient(responses());
		const second = await search.search({http});
		expect(second.incomplete).toBe(false);
		expect(http.requests.filter((url) => !url.startsWith('HEAD '))).toEqual([CDX]);
		expect(second.images.filter(isListed)).toHaveLength(4);
	});

	it('without active seasonal art, stops after three missing numbers in a row', async () => {
		const http = new FakeHttpClient({[legacyArtUrl(GAME, 'header_alt_assets_2.jpg')]: 'jpg'});
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: null}, INSTANT).search({http});
		expect(outcome.images.map(({sourceName}) => sourceName)).toEqual(['header_alt_assets_2.jpg']);
		const numbers = http.requests.filter((url) => url.includes('header_alt_assets_')).map((url) => Number(/_(\d+)\.jpg/.exec(url)?.[1]));
		expect(numbers).toEqual([1, 2, 3, 4, 5]);
	});

	it('ends early when stopped, keeping the past seasonal art', async () => {
		const stop = new AbortController();
		const http = new FakeHttpClient(responses());
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: 2}, INSTANT).search({
			http,
			stopSignal: stop.signal,
			onProgress: ({done}) => {
				if (done === 1) stop.abort();
			},
		});
		expect(outcome.images).toHaveLength(1);
		expect(outcome.incomplete).toBe(false);
		expect(http.requests.some((url) => url.includes('web.archive.org'))).toBe(false);
	});
});

describe('art files of the Steam CDN', () => {
	it('reads the art that the store replaces in place, with its version, language and category', () => {
		expect(read('header.jpg?t=1636646834')).toMatchObject({key: 'header.jpg?t=1636646834', classification: {category: 'cover', variant: 'wide'}});
		expect(read('capsule_616x353_alt_assets_3_french.jpg')).toMatchObject({classification: {category: 'cover'}, locale: 'fr-fr'});
		expect(read('logo_schinese_2x.png')).toMatchObject({classification: {category: 'logo'}, locale: 'zh-hans-cn'});
		expect(read('page_bg_generated_v6b.jpg?t=1')).toMatchObject({classification: {category: 'artwork', variant: 'background'}});
		expect(read('library_600x900_2x.jpg')?.locale).toBeUndefined();
	});

	it('reads screenshots, description images and files in hash folders, which the Steam CDN keeps', () => {
		expect(read(`ss_${HASH}.600x338.jpg?t=1`)).toMatchObject({key: `ss:${HASH}`, classification: {category: 'screenshot'}, cdnUrl: legacyArtUrl(GAME, `ss_${HASH}.jpg`)});
		expect(read('extras/Season_14.PNG?t=1')).toMatchObject({key: 'extra:Season_14.PNG', classification: {category: 'other'}});
		expect(read(`${HASH}/library_hero.jpg?t=1`)).toMatchObject({key: `hash:${HASH}/library_hero.jpg`, cdnUrl: legacyArtUrl(GAME, `${HASH}/library_hero.jpg`)});
	});

	it('leaves out small capsules, panels, animations and unknown suffixes', () => {
		for (const rest of ['capsule_231x87.jpg', 'broadcast_left_panel.jpg', 'extras/intro.gif', 'library_hero_blur.jpg', 'header_292x136.jpg']) {
			expect(read(rest)).toBeNull();
		}
	});

	it('finds the art of the app named by a page, also in escaped JSON', () => {
		const html = `<img src="${ART}/header.jpg?t=1&amp;x=2">`
			+ `<script>{"bg":"https:\\/\\/cdn.akamai.steamstatic.com\\/steam\\/apps\\/${GAME}\\/page_bg_raw.jpg"}</script>`
			+ `<img src="https://cdn.akamai.steamstatic.com/steam/apps/42/header.jpg">`;
		expect(findArtUrls(html, GAME).map(({rest}) => rest)).toEqual(['header.jpg?t=1&x=2', 'page_bg_raw.jpg']);
	});

});

describe('lists of captures', () => {
	it('asks the archive for the art files of the app folder on one CDN', () => {
		const url = new URL(archiveQueryUrl(OLD_CDN.host, OLD_CDN.folder, GAME));
		expect(url.origin + url.pathname).toBe('https://web.archive.org/cdx/search/cdx');
		expect(url.searchParams.get('url')).toBe('steamcdn-a.akamaihd.net/steam/apps/1091500/');
		expect(url.searchParams.get('matchType')).toBe('prefix');
		expect(url.searchParams.get('collapse')).toBe('digest');
		const files = new RegExp(`^${url.searchParams.getAll('filter').find((filter) => filter.startsWith('original:'))?.slice('original:'.length)}$`);
		for (const accepted of [
			'header.jpg?t=1607590317',
			`${HASH}/library_hero_2x.jpg`,
			'header_alt_assets_3.jpg',
			'capsule_616x353_french.jpg',
			`ss_${HASH}.jpg`,
			`ss_${HASH}.1920x1080.jpg?t=1`,
			'extras/Award.PNG',
		]) {
			expect(files.test(`https://steamcdn-a.akamaihd.net/steam/apps/1091500/${accepted}`)).toBe(true);
		}
		expect(files.test(`https://steamcdn-a.akamaihd.net/steam/apps/1091500/ss_${HASH}.116x65.jpg`)).toBe(false);
	});

	it('keeps the first capture of each different file and skips broken rows', () => {
		const captures = parseArchivedArt(JSON.stringify([
			['timestamp', 'original', 'digest'],
			['20210101000000', 'https://cdn.akamai.steamstatic.com/steam/apps/1/logo.png', 'B'],
			['20200101000000', 'https://steamcdn-a.akamaihd.net/steam/apps/1/library_600x900_2x.jpg?t=1', 'A'],
			['20190101000000', 'https://steamcdn-a.akamaihd.net/steam/apps/1/library_600x900_2x.jpg?t=2https://x', 'A'],
			['20220101000000', 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/library_600x900_2x.jpg', 'A'],
			['2022', 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/header.jpg', 'C'],
			['20220101000000', 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/capsule_231x87.jpg', 'D'],
		]), '1');
		expect(firstCaptures(captures).map(({digest, timestamp}) => [digest, timestamp])).toEqual([
			['A', '20200101000000'],
			['B', '20210101000000'],
		]);
		expect(parseArchivedArt('[]', '1')).toEqual([]);
		expect(() => parseArchivedArt('<html>', '1')).toThrow(AppError);
	});
});
