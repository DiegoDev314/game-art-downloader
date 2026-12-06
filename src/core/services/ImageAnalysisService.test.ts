import {describe, expect, it} from 'vitest';
import {FakeImageInspector, makeAsset} from '../../testing/fakes.ts';
import {AppError} from '../domain/AppError.ts';
import type {ImageInspection} from '../domain/ImageInspection.ts';
import {CategoryFolderNamingStrategy} from '../naming/CategoryFolderNamingStrategy.ts';
import {DETAIL_SIZE, encodeDetail} from '../utils/detail.ts';
import {frameDetail, keyArt} from '../../testing/framedArt.ts';
import {artTimeOf, ImageAnalysisService} from './ImageAnalysisService.ts';
import type {ImageAsset} from '../domain/ImageAsset.ts';

/** A detail thumbnail whose first `changed` pixels are white and the rest black. */
function detail(changed: number): string {
	return encodeDetail(
		Uint8ClampedArray.from({length: DETAIL_SIZE * DETAIL_SIZE * 4}, (_, index) => (index % 4 === 3 || Math.floor(index / 4) < changed ? 255 : 0)),
	);
}

/** Fingerprint made of one repeated hexadecimal digit, with `changedBits` bits flipped at the start. */
function fingerprint(digit: string, changedBits = 0): string {
	const base = digit.repeat(64).split('');
	for (let index = 0; index < Math.ceil(changedBits / 4); index += 1) {
		const flips = Math.min(4, changedBits - index * 4);
		base[index] = (Number.parseInt(base[index], 16) ^ ((1 << flips) - 1)).toString(16);
	}
	return base.join('');
}

const size = (width: number, height: number) => ({width, height});

const wideCover = makeAsset({id: 'https://cdn/wide', category: 'cover', variant: 'wide', fileStem: 'cover-wide-01'});
const editionCover = makeAsset({
	id: 'https://cdn/edition',
	category: 'cover',
	variant: 'edition',
	fileStem: 'cover-edition-01'
});
const shot1 = makeAsset({id: 'https://cdn/shot1', fileStem: 'screenshot-01'});
const shot2 = makeAsset({id: 'https://cdn/shot2', fileStem: 'screenshot-02'});
const shot3 = makeAsset({id: 'https://cdn/shot3', fileStem: 'screenshot-03'});
const background = makeAsset({
	id: 'https://cdn/bg',
	category: 'artwork',
	variant: 'background',
	fileStem: 'artwork-background-01'
});

function setup(inspections: Record<string, ImageInspection | Error>) {
	const inspector = new FakeImageInspector(inspections);
	return {inspector, service: new ImageAnalysisService({inspector, naming: new CategoryFolderNamingStrategy()})};
}

describe('ImageAnalysisService', () => {
	it('inspects every image, reports progress and skips the images that fail', async () => {
		const {service} = setup({
			[shot1.id]: {dimensions: size(3840, 2160), fingerprint: fingerprint('a')},
			[shot2.id]: new Error('CDN down'),
		});
		const seen: string[] = [];
		const inspections = await service.analyze([shot1, shot2], {onInspected: (id) => seen.push(id)});
		expect(seen).toEqual([shot1.id]);
		expect(inspections.get(shot1.id)?.dimensions).toEqual(size(3840, 2160));
		expect(inspections.has(shot2.id)).toBe(false);
	});

	it('creates a queue that inspects each image once and reports the failures with null', async () => {
		const {inspector, service} = setup({
			[shot1.id]: {dimensions: size(3840, 2160), fingerprint: fingerprint('a')},
			[shot2.id]: new Error('CDN down'),
		});
		const settled = new Map<string, ImageInspection | null>();
		const queue = service.createQueue((id, inspection) => settled.set(id, inspection));
		queue.add([shot1, shot2]);
		queue.add([shot1, shot2, shot3]);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(inspector.inspected).toEqual([shot1.id, shot2.id, shot3.id]);
		expect(settled.get(shot1.id)?.dimensions).toEqual(size(3840, 2160));
		expect(settled.get(shot2.id)).toBeNull();
		expect(settled.get(shot3.id)).toEqual({});
		queue.dispose();
	});

	it('stops when the signal is aborted', async () => {
		const {inspector, service} = setup({});
		const controller = new AbortController();
		controller.abort(new AppError('aborted'));
		await expect(service.analyze([shot1, shot2], {signal: controller.signal})).rejects.toMatchObject({code: 'aborted'});
		expect(inspector.inspected).toEqual([]);
	});

	it('keeps the largest copy of each picture and numbers the remaining files again', async () => {
		const assets = [wideCover, editionCover, shot1, shot2, shot3, background];
		const inspections = new Map<string, ImageInspection>([
			[wideCover.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('1')}],
			[editionCover.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('7')}],
			[shot1.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('a')}],
			[shot2.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('a', 2)}],
			[shot3.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('5')}],
			// The same picture as the wide cover, at half the resolution.
			[background.id, {dimensions: size(1920, 1080), fingerprint: fingerprint('1', 3)}],
		]);
		const {service} = setup({});
		const {assets: kept, duplicates} = service.deduplicate(assets, inspections);

		expect(kept.map(({id}) => id)).toEqual([wideCover.id, editionCover.id, shot1.id, shot3.id]);
		expect(kept.map(({fileStem}) => fileStem)).toEqual(['cover-wide-01', 'cover-edition-01', 'screenshot-01', 'screenshot-02']);
		expect(duplicates).toEqual(
			new Map([
				[shot2.id, {keptId: shot1.id, reason: 'identical'}],
				[background.id, {keptId: wideCover.id, reason: 'lowerResolution'}],
			]),
		);
	});

	it('prefers the higher resolution even when the copy comes later', async () => {
		const {service} = setup({});
		const {assets: kept, duplicates} = service.deduplicate(
			[background, wideCover],
			new Map([
				[background.id, {dimensions: size(1920, 1080), fingerprint: fingerprint('1')}],
				[wideCover.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('1')}],
			]),
		);
		expect(kept.map(({id}) => id)).toEqual([wideCover.id]);
		expect(duplicates.get(background.id)).toEqual({keptId: wideCover.id, reason: 'lowerResolution'});
	});

	it('does not merge different pictures, crops with another shape or images without a fingerprint', async () => {
		const {service} = setup({});
		const assets = [shot1, shot2, shot3];
		const result = service.deduplicate(
			assets,
			new Map<string, ImageInspection>([
				[shot1.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('a')}],
				[shot2.id, {dimensions: size(1440, 2160), fingerprint: fingerprint('a')}],
				[shot3.id, {dimensions: size(3840, 2160)}],
			]),
		);
		expect(result.duplicates.size).toBe(0);
		// Nothing is merged; the order only changes because the images are sorted by shape.
		expect(result.assets.map(({id}) => id)).toEqual([shot1.id, shot3.id, shot2.id]);

		const distant = service.deduplicate(
			[shot1, shot2],
			new Map([
				[shot1.id, {fingerprint: fingerprint('a')}],
				[shot2.id, {fingerprint: fingerprint('a', 25)}],
			]),
		);
		expect(distant.duplicates.size).toBe(0);
	});
});

describe('ImageAnalysisService.arrange', () => {
	it('shows the chosen copies and keeps every file name unique', () => {
		const {service} = setup({});
		const assets = [shot1, shot2, shot3];
		const duplicates = new Map([[shot2.id, {keptId: shot1.id, reason: 'identical' as const}]]);

		const hidden = service.arrange(assets, new Map(), duplicates, () => false);
		expect(hidden.map(({id, fileStem}) => [id, fileStem])).toEqual([
			[shot1.id, 'screenshot-01'],
			[shot3.id, 'screenshot-02'],
		]);

		const shown = service.arrange(assets, new Map(), duplicates, (asset) => asset.category === 'screenshot');
		expect(shown.map(({id, fileStem}) => [id, fileStem])).toEqual([
			[shot1.id, 'screenshot-01'],
			[shot2.id, 'screenshot-02'],
			[shot3.id, 'screenshot-03'],
		]);
	});

	it('sorts each category from the widest to the narrowest image and numbers the files in that order', () => {
		const {service} = setup({});
		const portrait = makeAsset({
			id: 'https://cdn/portrait',
			category: 'cover',
			variant: 'portrait',
			fileStem: 'cover-portrait-01'
		});
		const square = makeAsset({
			id: 'https://cdn/square',
			category: 'cover',
			variant: 'square',
			fileStem: 'cover-square-01'
		});
		const fourByThree = makeAsset({
			id: 'https://cdn/4x3',
			category: 'cover',
			variant: 'fourByThree',
			fileStem: 'cover-4x3-01'
		});
		const unknown = makeAsset({id: 'https://cdn/unknown', category: 'cover', fileStem: 'cover-01'});
		const inspections = new Map<string, ImageInspection>([
			[portrait.id, {dimensions: size(1440, 2160)}],
			[square.id, {dimensions: size(1024, 1024)}],
			[fourByThree.id, {dimensions: size(2880, 2160)}],
			[wideCover.id, {dimensions: size(3840, 2160)}],
			// Same shape as the wide cover once rounded: it keeps its place after it.
			[editionCover.id, {dimensions: size(1919, 1080)}],
			[shot1.id, {dimensions: size(3840, 2160)}],
		]);

		const sorted = service.arrange([shot1, portrait, unknown, square, editionCover, fourByThree, wideCover], inspections, new Map(), () => true);

		expect(sorted.map(({id}) => id)).toEqual([editionCover.id, wideCover.id, fourByThree.id, square.id, portrait.id, unknown.id, shot1.id]);
		expect(sorted.find(({id}) => id === portrait.id)?.fileStem).toBe('cover-portrait-01');
	});
});

describe('ImageAnalysisService sort orders', () => {
	const small = makeAsset({id: 'https://cdn/small', fileStem: 'screenshot-01'});
	const large = makeAsset({id: 'https://cdn/large', fileStem: 'screenshot-02'});
	const tall = makeAsset({id: 'https://cdn/tall', fileStem: 'screenshot-03'});
	const inspections = new Map<string, ImageInspection>([
		[small.id, {dimensions: size(1920, 1080), fingerprint: fingerprint('a')}],
		[large.id, {dimensions: size(3840, 2160), fingerprint: fingerprint('a', 20)}],
		[tall.id, {dimensions: size(1440, 2160), fingerprint: fingerprint('5')}],
	]);

	it('sorts by page, aspect ratio or resolution', () => {
		const {service} = setup({});
		const order = (sortOrder: 'page' | 'aspectRatio' | 'resolution') =>
			service.arrange([small, large, tall], inspections, new Map(), () => true, sortOrder).map(({id}) => id);
		expect(order('page')).toEqual([small.id, large.id, tall.id]);
		expect(order('aspectRatio')).toEqual([small.id, large.id, tall.id]);
		expect(order('resolution')).toEqual([large.id, tall.id, small.id]);
	});

	it('sorts by date: the current art, past events, then the archived versions from the newest', () => {
		const {service} = setup({});
		const current = makeAsset({id: 'current'});
		const seasonal = makeAsset({id: 'seasonal', version: {kind: 'seasonal'}});
		const pastEvent = makeAsset({id: 'pastEvent', version: {kind: 'pastSeasonal'}});
		const old = makeAsset({id: 'old', version: {kind: 'archived', date: '2019-06-01T00:00:00.000Z'}});
		const newer = makeAsset({id: 'newer', version: {kind: 'archived', date: '2024-12-15T00:00:00.000Z'}});
		const undated = makeAsset({id: 'undated', version: {kind: 'archived'}});
		const sorted = service.arrange([undated, old, pastEvent, newer, current, seasonal], new Map(), new Map(), () => true, 'date');
		expect(sorted.map(({id}) => id)).toEqual(['current', 'seasonal', 'pastEvent', 'newer', 'old', 'undated']);
		expect(artTimeOf(newer)).toBeGreaterThan(artTimeOf(old));
	});

	it('sorts by group first, then by the chosen order inside each group', () => {
		const {service} = setup({});
		// Two groups: the tall image alone ranks first.
		const groupOf = (asset: ImageAsset) => (asset.id === tall.id ? {key: 'tall', rank: 0} : {key: 'wide', rank: 1});
		const sorted = service.arrange([small, large, tall], inspections, new Map(), () => true, 'resolution', groupOf);
		expect(sorted.map(({id}) => id)).toEqual([tall.id, large.id, small.id]);
		// The file names follow the order on screen.
		expect(sorted.map(({fileStem}) => fileStem)).toEqual(['screenshot-01', 'screenshot-02', 'screenshot-03']);
	});
});

describe('ImageAnalysisService regional versions', () => {
	const spanish = makeAsset({id: 'https://cdn/es', category: 'cover', variant: 'square', fileStem: 'cover-square-01'});
	const german = makeAsset({id: 'https://cdn/de', category: 'cover', variant: 'square', fileStem: 'cover-square-de-de-01', locales: ['de-de']});
	const square = size(2160, 2160);

	it('keeps the same cover with a translated text, which the fingerprint cannot see', () => {
		const {service} = setup({});
		const inspections = new Map<string, ImageInspection>([
			[spanish.id, {dimensions: square, fingerprint: fingerprint('3'), detail: detail(0)}],
			// Almost the same fingerprint, but two full lines of pixels changed, like a subtitle.
			[german.id, {dimensions: square, fingerprint: fingerprint('3', 1), detail: detail(2 * DETAIL_SIZE)}],
		]);
		expect(service.deduplicate([spanish, german], inspections).duplicates.size).toBe(0);
	});

	it('still hides a copy whose details match, or when the details are not known', () => {
		const {service} = setup({});
		const same = new Map<string, ImageInspection>([
			[spanish.id, {dimensions: square, fingerprint: fingerprint('3'), detail: detail(0)}],
			[german.id, {dimensions: size(1024, 1024), fingerprint: fingerprint('3', 2), detail: detail(0)}],
		]);
		expect(service.deduplicate([spanish, german], same).duplicates.get(german.id)).toEqual({keptId: spanish.id, reason: 'lowerResolution'});
		const unknown = new Map<string, ImageInspection>([
			[spanish.id, {dimensions: square, fingerprint: fingerprint('3'), detail: detail(0)}],
			[german.id, {dimensions: square, fingerprint: fingerprint('3')}],
		]);
		expect(service.deduplicate([spanish, german], unknown).duplicates.has(german.id)).toBe(true);
	});
});

describe('ImageAnalysisService file identity', () => {
	const first = makeAsset({id: 'https://cdn/wide-1', category: 'cover', variant: 'wide', fileStem: 'cover-wide-01'});
	const second = makeAsset({id: 'https://cdn/wide-3', category: 'cover', variant: 'wide', fileStem: 'cover-wide-03'});
	const wide = size(3840, 2160);

	it('groups the same file published under two URLs, even if the CDN scaled the previews differently', () => {
		const {service} = setup({});
		const inspections = new Map<string, ImageInspection>([
			[first.id, {dimensions: wide, fingerprint: fingerprint('4'), detail: detail(0), contentHash: '1677876:abc'}],
			// The previews look different (another sharpness), but the file is the same.
			[second.id, {dimensions: wide, fingerprint: fingerprint('4', 5), detail: detail(2 * DETAIL_SIZE), contentHash: '1677876:abc'}],
		]);
		expect(service.deduplicate([first, second], inspections).duplicates.get(second.id)).toEqual({keptId: first.id, reason: 'identical'});
	});

	it('still compares the pictures of two different files', () => {
		const {service} = setup({});
		const copies = new Map<string, ImageInspection>([
			[first.id, {dimensions: wide, fingerprint: fingerprint('4'), detail: detail(0), contentHash: '1677876:abc'}],
			[second.id, {dimensions: size(1920, 1080), fingerprint: fingerprint('4', 2), detail: detail(0), contentHash: '412345:def'}],
		]);
		expect(service.deduplicate([first, second], copies).duplicates.get(second.id)).toEqual({keptId: first.id, reason: 'lowerResolution'});
		const different = new Map<string, ImageInspection>([
			[first.id, {dimensions: wide, fingerprint: fingerprint('4'), detail: detail(0), contentHash: '1677876:abc'}],
			[second.id, {dimensions: wide, fingerprint: fingerprint('4', 2), detail: detail(2 * DETAIL_SIZE), contentHash: '1700157:def'}],
		]);
		expect(service.deduplicate([first, second], different).duplicates.size).toBe(0);
	});
});

describe('ImageAnalysisService: covers with another framing', () => {
	const {service} = setup({});
	const pageCover = makeAsset({id: 'https://cdn/us-icon', category: 'cover', variant: 'square', fileStem: 'cover-square-01'});
	const europeCover = makeAsset({id: 'https://cdn/eu-square', category: 'cover', variant: 'square', fileStem: 'cover-square-en-gb-01', locales: ['en-gb', 'es-es']});
	const japanCover = makeAsset({id: 'https://cdn/jp-square', category: 'cover', variant: 'square', fileStem: 'cover-square-ja-jp-01', locales: ['ja-jp']});
	// The same key art, zoomed and moved, with fingerprints too far apart for the usual comparison.
	const inspections = new Map<string, ImageInspection>([
		[pageCover.id, {dimensions: size(1024, 1024), fingerprint: fingerprint('a'), detail: frameDetail(keyArt)}],
		[europeCover.id, {dimensions: size(1080, 1080), fingerprint: fingerprint('5'), detail: frameDetail(keyArt, 0.9, 6, 4)}],
		[japanCover.id, {dimensions: size(1024, 1024), fingerprint: fingerprint('c'), detail: frameDetail(keyArt, 0.9, 6, 4)}],
	]);

	it('keeps one of two framings of the same cover when their stores share a language', () => {
		const {duplicates} = service.deduplicate([pageCover, europeCover], inspections, {pageLocale: 'en-us'});
		// The European square has more pixels: the cover of the page is the copy.
		expect(Object.fromEntries(duplicates)).toEqual({[pageCover.id]: {keptId: europeCover.id, reason: 'reframed'}});
	});

	it('keeps both framings when their stores have no language in common', () => {
		expect(service.deduplicate([pageCover, japanCover], inspections, {pageLocale: 'en-us'}).duplicates.size).toBe(0);
		// Without the store of the page, the language of its images is unknown.
		expect(service.deduplicate([pageCover, europeCover], inspections).duplicates.size).toBe(0);
	});

	it('only looks for other framings among covers of the same kind', () => {
		const pageShot = makeAsset({id: pageCover.id, category: 'screenshot', fileStem: 'screenshot-01'});
		const europeShot = makeAsset({id: europeCover.id, category: 'screenshot', fileStem: 'screenshot-en-gb-01', locales: ['en-gb']});
		expect(service.deduplicate([pageShot, europeShot], inspections, {pageLocale: 'en-us'}).duplicates.size).toBe(0);
		const europeWide = {...europeCover, variant: 'wide' as const};
		expect(service.deduplicate([pageCover, europeWide], inspections, {pageLocale: 'en-us'}).duplicates.size).toBe(0);
	});
});
