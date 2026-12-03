import {describe, expect, it} from 'vitest';
import {AppError} from '../../core/domain/AppError.ts';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {CDX_HEADER} from './__fixtures__/api.ts';
import {archivedImages, archiveQueryUrl, parseArchivedArt, SteamOlderArtSearch} from './olderArt.ts';
import {legacyArtUrl} from './storeImages.ts';

const GAME = '1091500';
const OLD_CDN = {host: 'steamcdn-a.akamaihd.net', folder: 'steam/apps/'};

describe('SteamOlderArtSearch', () => {
	it('finds past seasonal art below the active number, and the versions of the files that the archive kept', async () => {
		const http = new FakeHttpClient({
			[legacyArtUrl(GAME, 'header_alt_assets_1.jpg')]: 'jpg',
			[legacyArtUrl(GAME, 'capsule_616x353_alt_assets_1.jpg')]: 'jpg',
			[legacyArtUrl(GAME, 'header_alt_assets_5.jpg')]: 'jpg',
			[archiveQueryUrl(OLD_CDN.host, OLD_CDN.folder, GAME)]: JSON.stringify(CDX_HEADER),
			// The other CDNs answer with errors (404 in the fake client): they only give nothing.
		});
		const progress: number[] = [];
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: 9}).search({http, onProgress: ({done}) => progress.push(done)});

		expect(outcome.blocked).toBe(false);
		expect(progress).toEqual([0, 1, 2, 3, 4, 5]);
		const seasonal = outcome.images.filter(({version}) => version?.kind === 'pastSeasonal');
		expect(seasonal.map(({sourceName}) => sourceName)).toEqual(['header_alt_assets_1.jpg', 'capsule_616x353_alt_assets_1.jpg', 'header_alt_assets_5.jpg']);
		expect(seasonal[0]).toMatchObject({category: 'cover', variant: 'wide', downloadUrl: legacyArtUrl(GAME, 'header_alt_assets_1.jpg')});
		// Numbers 1 to 8 are checked, the active one (9) is not.
		const checked = http.requests.filter((url) => url.startsWith('HEAD ') && url.includes('header_alt_assets_'));
		expect(checked).toHaveLength(8);

		// Four different versions of the header, each one dated by its first capture.
		const archived = outcome.images.filter(({version}) => version?.kind === 'archived');
		expect(archived.map(({version}) => version?.date?.slice(0, 10))).toEqual(['2019-06-09', '2020-05-24', '2022-02-17', '2023-10-21']);
		expect(archived[0]).toMatchObject({
			id: 'archive:5LNJ37GCLU4SNKTVL36LCDU4REIFSNVQ',
			category: 'cover',
			variant: 'wide',
			sourceName: 'header.jpg',
		});
		expect(archived[0]?.downloadUrl).toMatch(/^https:\/\/web\.archive\.org\/web\/20190609205947id_\/https:\/\/steamcdn-a\.akamaihd\.net\/steam\/apps\/1091500\/header\.jpg/);
	});

	it('without active seasonal art, stops after three missing numbers in a row', async () => {
		const http = new FakeHttpClient({
			[legacyArtUrl(GAME, 'header_alt_assets_2.jpg')]: 'jpg',
		});
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: null}).search({http});
		expect(outcome.images.map(({sourceName}) => sourceName)).toEqual(['header_alt_assets_2.jpg']);
		const numbers = http.requests.filter((url) => url.includes('header_alt_assets_')).map((url) => Number(/_(\d+)\.jpg/.exec(url)?.[1]));
		expect(numbers).toEqual([1, 2, 3, 4, 5]);
	});

	it('stops querying the archive when it refuses, keeping what was found', async () => {
		const refused = new AppError('httpStatus', 'slow down', {status: 429});
		const http = new FakeHttpClient({
			[legacyArtUrl(GAME, 'header_alt_assets_1.jpg')]: 'jpg',
			[archiveQueryUrl(OLD_CDN.host, OLD_CDN.folder, GAME)]: refused,
			[archiveQueryUrl('cdn.akamai.steamstatic.com', 'steam/apps/', GAME)]: refused,
		});
		const outcome = await new SteamOlderArtSearch({appid: GAME, activeSeasonal: 2}).search({http});
		expect(outcome.blocked).toBe(true);
		expect(outcome.images).toHaveLength(1);
		// Two queries run at a time: the last two are never sent.
		expect(http.requests.filter((url) => url.includes('/cdx/'))).toHaveLength(2);
	});

	it('ends early when stopped, keeping the past seasonal art', async () => {
		const stop = new AbortController();
		const http = new FakeHttpClient({[legacyArtUrl(GAME, 'header_alt_assets_1.jpg')]: 'jpg'});
		const search = new SteamOlderArtSearch({appid: GAME, activeSeasonal: 2});
		const outcome = await search.search({
			http,
			stopSignal: stop.signal,
			onProgress: ({done}) => {
				if (done === 1) stop.abort();
			},
		});
		expect(outcome.images).toHaveLength(1);
		expect(http.requests.some((url) => url.includes('/cdx/'))).toBe(false);
	});
});

describe('archived Steam art', () => {
	it('asks the archive for the known files of the app folder on one CDN', () => {
		const url = new URL(archiveQueryUrl(OLD_CDN.host, OLD_CDN.folder, GAME));
		expect(url.origin + url.pathname).toBe('https://web.archive.org/cdx/search/cdx');
		expect(url.searchParams.get('url')).toBe('steamcdn-a.akamaihd.net/steam/apps/1091500/');
		expect(url.searchParams.get('matchType')).toBe('prefix');
		expect(url.searchParams.get('collapse')).toBe('digest');
		expect(url.searchParams.getAll('filter')).toContain('statuscode:200');
		const files = new RegExp(`^${url.searchParams.getAll('filter').find((filter) => filter.startsWith('original:'))?.slice('original:'.length)}$`);
		expect(files.test('https://steamcdn-a.akamaihd.net/steam/apps/1091500/header.jpg?t=1607590317')).toBe(true);
		expect(files.test('https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/0123456789abcdef0123456789abcdef01234567/library_hero_2x.jpg')).toBe(true);
		expect(files.test('https://steamcdn-a.akamaihd.net/steam/apps/1091500/header_alt_assets_3.jpg')).toBe(true);
		expect(files.test('https://steamcdn-a.akamaihd.net/steam/apps/1091500/ss_abc.jpg')).toBe(false);
	});

	it('keeps one image per different file, from its first capture, and skips broken rows', () => {
		const captures = parseArchivedArt(JSON.stringify([
			['timestamp', 'original', 'digest'],
			['20210101000000', 'https://cdn.akamai.steamstatic.com/steam/apps/1/logo.png', 'B'],
			['20200101000000', 'https://steamcdn-a.akamaihd.net/steam/apps/1/library_600x900_2x.jpg?t=1', 'A'],
			['20190101000000', 'https://steamcdn-a.akamaihd.net/steam/apps/1/library_600x900_2x.jpg?t=2https://x', 'A'],
			['20220101000000', 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/library_600x900_2x.jpg', 'A'],
			['2022', 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/header.jpg', 'C'],
			['20220101000000', 'https://cdn.cloudflare.steamstatic.com/steam/apps/1/capsule_231x87.jpg', 'D'],
		]));
		const images = archivedImages(captures);
		expect(images.map(({id, category, variant}) => [id, category, variant])).toEqual([
			['archive:A', 'cover', 'portrait'],
			['archive:B', 'logo', undefined],
		]);
		expect(images[0]?.version).toEqual({kind: 'archived', date: '2020-01-01T00:00:00.000Z'});
		expect(parseArchivedArt('[]')).toEqual([]);
		expect(parseArchivedArt('<html>')).toEqual([]);
	});
});
