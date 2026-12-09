import {describe, expect, it} from 'vitest';
import {FakeHttpClient, FakeProvider, makeImage} from '../../testing/fakes.ts';
import {CategoryFolderNamingStrategy} from '../naming/CategoryFolderNamingStrategy.ts';
import {ArchivedHttpClient} from '../services/ArchivedHttpClient.ts';
import {ImageExtractionService} from '../services/ImageExtractionService.ts';
import {ProviderRegistry} from '../services/ProviderRegistry.ts';
import {
	archiveQueriedHost,
	cdxQueryUrl,
	monthsByCaptures,
	monthsByRecency,
	parseArchivedUrl,
	parseCaptureTimes,
	parseSparkline,
	rawSnapshotUrl,
	snapshotDate,
	sparklineUrl,
} from './archive.ts';

const STORE_PAGE = 'https://store.playstation.com/es-es/concept/228748';

describe('parseArchivedUrl', () => {
	it('reads the original page and the time of a snapshot', () => {
		const archived = parseArchivedUrl(new URL(`https://web.archive.org/web/20230121145624/${STORE_PAGE}`));
		expect(archived?.originalUrl.href).toBe(STORE_PAGE);
		expect(archived?.timestamp).toBe('20230121145624');
	});

	it('accepts modifiers, short timestamps, a missing protocol and the query of the original', () => {
		expect(parseArchivedUrl(new URL(`https://web.archive.org/web/2023id_/${STORE_PAGE}`))?.originalUrl.href).toBe(STORE_PAGE);
		expect(parseArchivedUrl(new URL('https://web.archive.org/web/20230121/store.playstation.com/es-es/concept/1'))?.originalUrl.href).toBe(
			'https://store.playstation.com/es-es/concept/1',
		);
		// noinspection HttpUrlsUsage
		expect(parseArchivedUrl(new URL('https://web.archive.org/web/20230121/http://www.playstation.com/games/x/?a=1'))?.originalUrl.href).toBe(
			'https://www.playstation.com/games/x/?a=1',
		);
	});

	it('ignores other URLs', () => {
		expect(parseArchivedUrl(new URL(STORE_PAGE))).toBeNull();
		expect(parseArchivedUrl(new URL('https://web.archive.org/'))).toBeNull();
		expect(parseArchivedUrl(new URL('https://web.archive.org/web/*/store.playstation.com*'))).toBeNull();
	});
});

describe('snapshot helpers', () => {
	it('builds raw snapshot URLs and dates', () => {
		expect(rawSnapshotUrl('20230121145624', STORE_PAGE)).toBe(`https://web.archive.org/web/20230121145624id_/${STORE_PAGE}`);
		expect(snapshotDate('20230121145624')).toBe('2023-01-21T14:56:24.000Z');
		expect(snapshotDate('2023')).toBe('2023-01-01T00:00:00.000Z');
		expect(snapshotDate('1')).toBeNull();
	});

	it('builds queries of the list of captures, and tells which host they list', () => {
		const query = cdxQueryUrl({url: 'cdn.example.com/a/', matchType: 'prefix', fields: ['timestamp', 'original'], filters: ['statuscode:200'], limit: 10});
		expect(query).toBe(
			'https://web.archive.org/cdx/search/cdx?url=cdn.example.com%2Fa%2F&output=json&fl=timestamp%2Coriginal&matchType=prefix&filter=statuscode%3A200&collapse=digest&limit=10',
		);
		expect(archiveQueriedHost(new URL(query))).toBe('cdn.example.com');
		expect(archiveQueriedHost(new URL('https://web.archive.org/cdx/search/cdx?url=https://CDN.example.com/a.jpg'))).toBe('cdn.example.com');
		expect(archiveQueriedHost(new URL('https://web.archive.org/cdx/search/cdx?url=cdn.example.com'))).toBeNull();
		expect(archiveQueriedHost(new URL('https://web.archive.org/cdx/search/cdx?url=cdn.example.com/a&matchType=domain'))).toBeNull();
		expect(archiveQueriedHost(new URL(`https://web.archive.org/web/2023id_/${STORE_PAGE}`))).toBeNull();
	});

	it('builds and reads the counts of captures per month, and tells which host they count', () => {
		const query = sparklineUrl('store.example.com/app/1/');
		expect(query).toBe('https://web.archive.org/__wb/sparkline?output=json&url=store.example.com%2Fapp%2F1%2F&collection=web');
		expect(archiveQueriedHost(new URL(query))).toBe('store.example.com');
		expect(archiveQueriedHost(new URL('https://web.archive.org/__wb/sparkline?url=store.example.com/*'))).toBeNull();
		expect(archiveQueriedHost(new URL('https://web.archive.org/__wb/sparkline?url=store.example.com/a&url=evil.example.com/b'))).toBeNull();

		const json = JSON.stringify({years: {2021: [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], 2020: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 14, 0], bad: [1]}});
		expect(parseSparkline(json)).toEqual([{month: '202011', count: 14}, {month: '202102', count: 3}, {month: '202112', count: 1}]);
		expect(parseSparkline('<html>')).toEqual([]);
		expect(parseSparkline('{}')).toEqual([]);
	});

	it('reads the busiest months first, older ones first among equals', () => {
		const months = [{month: '202001', count: 2}, {month: '202011', count: 14}, {month: '202102', count: 2}];
		expect(monthsByCaptures(months).map(({month}) => month)).toEqual(['202011', '202001', '202102']);
	});

	it('reads the most recent months first', () => {
		const months = [{month: '202001', count: 2}, {month: '202011', count: 14}, {month: '202102', count: 1}];
		expect(monthsByRecency(months).map(({month}) => month)).toEqual(['202102', '202011', '202001']);
	});

	it('lists the first capture of each day of a range, and reads its times', () => {
		const query = cdxQueryUrl({url: 'store.example.com/game/1', fields: ['timestamp'], filters: ['statuscode:200'], collapse: 'timestamp:8', from: '20261101', to: '20261208'});
		expect(query).toBe(
			'https://web.archive.org/cdx/search/cdx?url=store.example.com%2Fgame%2F1&output=json&fl=timestamp&filter=statuscode%3A200&collapse=timestamp%3A8&from=20261101&to=20261208',
		);
		expect(archiveQueriedHost(new URL(query))).toBe('store.example.com');
		expect(parseCaptureTimes('[["timestamp"],["20261126082337"],["2026"],[7],"x"]')).toEqual(['20261126082337']);
		expect(parseCaptureTimes('[]')).toEqual([]);
		expect(() => parseCaptureTimes('<html>')).toThrow(SyntaxError);
	});

	it('reads pages from the archive and binary files from their own URLs', async () => {
		const inner = new FakeHttpClient({
			[rawSnapshotUrl('2023', STORE_PAGE)]: '<html lang="en"></html>',
			'https://cdn.example.com/a.png': new Blob(['png'], {type: 'image/png'}),
		});
		const client = new ArchivedHttpClient(inner, '2023');
		await client.getText(STORE_PAGE);
		await client.getBlob('https://cdn.example.com/a.png');
		expect(inner.requests).toEqual([rawSnapshotUrl('2023', STORE_PAGE), 'https://cdn.example.com/a.png']);
	});
});

describe('extraction of a snapshot', () => {
	it('reads the archived page with the provider of the original site and describes the snapshot', async () => {
		const provider = new FakeProvider({
			host: 'store.playstation.com',
			extract: async (url, {http}) => {
				const html = await http.getText(url.href);
				return {title: html, images: [makeImage({id: 'https://cdn.example.com/cover.png', category: 'cover'})]};
			},
		});
		const http = new FakeHttpClient({[rawSnapshotUrl('20230121145624', STORE_PAGE)]: 'Fortnite'});
		const service = new ImageExtractionService({
			registry: new ProviderRegistry([provider]),
			http,
			naming: new CategoryFolderNamingStrategy()
		});

		const snapshotUrl = `https://web.archive.org/web/20230121145624/${STORE_PAGE}`;
		const result = await service.extract(snapshotUrl);

		expect(result.title).toBe('Fortnite');
		expect(result.sourceUrl).toBe(snapshotUrl);
		expect(result.snapshot).toEqual({
			timestamp: '20230121145624',
			capturedAt: '2023-01-21T14:56:24.000Z',
			originalUrl: STORE_PAGE
		});
	});

	it('rejects snapshots of unsupported sites with the host of the original page', async () => {
		const service = new ImageExtractionService({
			registry: new ProviderRegistry([new FakeProvider({host: 'store.playstation.com'})]),
			http: new FakeHttpClient(),
			naming: new CategoryFolderNamingStrategy(),
		});
		await expect(service.extract('https://web.archive.org/web/2023/https://example.org/game')).rejects.toMatchObject({
			code: 'unsupportedSite',
			details: {host: 'example.org'},
		});
	});
});
