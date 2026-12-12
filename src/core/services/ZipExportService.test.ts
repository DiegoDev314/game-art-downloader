import {describe, expect, it} from 'vitest';
import {FakeHttpClient, InMemoryArchiveWriter, makeAsset, RecordingFileSaver} from '../../testing/fakes.ts';
import {AppError} from '../domain/AppError.ts';
import {CategoryFolderNamingStrategy} from '../naming/CategoryFolderNamingStrategy.ts';
import {AssetDownloader} from './AssetDownloader.ts';
import {type ExportProgress, SOURCE_LIST_FILE_NAME, ZipExportService} from './ZipExportService.ts';

const png = (bytes: number) => new Blob([new Uint8Array(bytes)], {type: 'image/png'});
const jpeg = (bytes: number) => new Blob([new Uint8Array(bytes)], {type: 'image/jpeg'});
const binary = (...bytes: number[]) => new Blob([new Uint8Array(bytes)], {type: 'application/octet-stream'});

const cover = makeAsset({
	id: 'https://cdn.example.com/cover',
	category: 'cover',
	variant: 'square',
	fileStem: 'cover-square-01'
});
const shot = makeAsset({id: 'https://cdn.example.com/shot.jpg', category: 'screenshot', fileStem: 'screenshot-01'});
const logo = makeAsset({id: 'https://cdn.example.com/logo', category: 'logo', fileStem: 'logo-01'});

function setup(responses: ConstructorParameters<typeof FakeHttpClient>[0]) {
	const archive = new InMemoryArchiveWriter();
	const saver = new RecordingFileSaver();
	const service = new ZipExportService({
		downloader: new AssetDownloader({http: new FakeHttpClient(responses)}),
		naming: new CategoryFolderNamingStrategy(),
		createArchive: () => archive,
		saver,
	});
	return {archive, saver, service};
}

describe('ZipExportService', () => {
	it('packs the images in display order with their real extension and saves the archive', async () => {
		const {archive, saver, service} = setup({[cover.downloadUrl]: png(10), [shot.downloadUrl]: jpeg(20)});
		const progress: ExportProgress[] = [];

		const report = await service.export([cover, shot], {
			title: 'Game X',
			sourcePageUrl: 'https://games.example.com/game/1',
			includeSourceList: true,
			onProgress: (value) => progress.push(value),
		});

		expect([...archive.files.keys()]).toEqual(['covers/cover-square-01.png', 'screenshots/screenshot-01.jpg', SOURCE_LIST_FILE_NAME]);
		expect(report).toEqual({fileName: 'Game X.zip', savedCount: 2, failures: [], bytes: 30});
		expect(saver.saved.map(({fileName}) => fileName)).toEqual(['Game X.zip']);
		expect(progress.at(0)).toMatchObject({phase: 'downloading', completed: 0, total: 2});
		expect(progress.at(-1)).toMatchObject({phase: 'packing', completed: 2, failed: 0, bytes: 30});

		const sources = new TextDecoder().decode(archive.files.get(SOURCE_LIST_FILE_NAME));
		expect(sources).toContain('# Page: https://games.example.com/game/1');
		expect(sources).toContain(`covers/cover-square-01.png\t${cover.downloadUrl}`);
	});

	it('puts two add-ons with the same name in two folders', async () => {
		const first = makeAsset({id: 'https://cdn.example.com/a', category: 'cover', fileStem: 'cover-01', addOn: {id: 'dlc:1', name: 'Season Pass'}});
		const second = makeAsset({id: 'https://cdn.example.com/b', category: 'cover', fileStem: 'cover-01', addOn: {id: 'dlc:2', name: 'Season Pass'}});
		const {archive, service} = setup({[first.downloadUrl]: jpeg(10), [second.downloadUrl]: jpeg(10)});

		await service.export([first, second], {title: 'Game', includeSourceList: false});

		expect([...archive.files.keys()]).toEqual(['dlc/Season Pass/cover-01.jpg', 'dlc/Season Pass (2)/cover-01.jpg']);
	});

	it('skips images that fail and reports them', async () => {
		const {archive, service} = setup({
			[cover.downloadUrl]: png(10),
			[shot.downloadUrl]: new AppError('httpStatus', 'Gone', {status: 410}),
			[logo.downloadUrl]: new Blob(['<html lang="en">'], {type: 'text/html'}),
		});
		const report = await service.export([cover, shot, logo], {title: null});
		expect([...archive.files.keys()]).toEqual(['covers/cover-square-01.png']);
		expect(report.fileName).toBe('game-images.zip');
		expect(report.failures.map(({asset, error}) => `${asset.fileStem}:${error.code}`)).toEqual([
			'screenshot-01:httpStatus',
			'logo-01:invalidContent',
		]);
	});

	it('recognises pictures served as generic binary data by their signature', async () => {
		const {archive, service} = setup({[cover.downloadUrl]: binary(0xff, 0xd8, 0xff, 0xe0), [shot.downloadUrl]: binary(0x3c, 0x68, 0x74)});
		const report = await service.export([cover, shot], {title: 'Game X'});
		expect([...archive.files.keys()]).toEqual(['covers/cover-square-01.jpg']);
		expect(report.failures.map(({error}) => error.code)).toEqual(['invalidContent']);
	});

	it('fails without saving anything when no image can be downloaded', async () => {
		const {saver, service} = setup({});
		await expect(service.export([cover], {title: 'Game X'})).rejects.toMatchObject({code: 'exportFailed'});
		expect(saver.saved).toHaveLength(0);
	});

	it('stops when aborted', async () => {
		const {saver, service} = setup({[cover.downloadUrl]: png(1)});
		const controller = new AbortController();
		controller.abort();
		await expect(service.export([cover], {title: 'Game X', signal: controller.signal})).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(saver.saved).toHaveLength(0);
	});

	it('writes each image when it has its turn, without waiting for the slower ones', async () => {
		// The cover is slow: the screenshot and the logo arrive first and wait for it.
		let releaseCover!: () => void;
		const coverArrives = new Promise<void>((resolve) => (releaseCover = resolve));
		const http = new FakeHttpClient({[cover.downloadUrl]: png(1), [shot.downloadUrl]: jpeg(2), [logo.downloadUrl]: png(3)});
		const getBlob = http.getBlob.bind(http);
		http.getBlob = async (url, options) => {
			if (url === cover.downloadUrl) await coverArrives;
			return getBlob(url, options);
		};
		const archive = new InMemoryArchiveWriter();
		const service = new ZipExportService({
			downloader: new AssetDownloader({http}),
			naming: new CategoryFolderNamingStrategy(),
			createArchive: () => archive,
			saver: new RecordingFileSaver(),
		});

		const exported = service.export([cover, shot, logo], {title: 'Game X', concurrency: 3});
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(archive.files.size).toBe(0);

		releaseCover();
		await exported;
		expect([...archive.files.keys()]).toEqual(['covers/cover-square-01.png', 'screenshots/screenshot-01.jpg', 'logos/logo-01.png']);
	});

	it('writes the first images before the last downloads finish', async () => {
		let releaseLogo!: () => void;
		const logoArrives = new Promise<void>((resolve) => (releaseLogo = resolve));
		const http = new FakeHttpClient({[cover.downloadUrl]: png(1), [logo.downloadUrl]: png(3)});
		const getBlob = http.getBlob.bind(http);
		http.getBlob = async (url, options) => {
			if (url === logo.downloadUrl) await logoArrives;
			return getBlob(url, options);
		};
		const archive = new InMemoryArchiveWriter();
		const service = new ZipExportService({
			downloader: new AssetDownloader({http}),
			naming: new CategoryFolderNamingStrategy(),
			createArchive: () => archive,
			saver: new RecordingFileSaver(),
		});

		const exported = service.export([cover, logo], {title: 'Game X', concurrency: 2});
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect([...archive.files.keys()]).toEqual(['covers/cover-square-01.png']);

		releaseLogo();
		await exported;
		expect(archive.files.size).toBe(2);
	});
});
