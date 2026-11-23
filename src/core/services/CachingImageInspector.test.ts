import {describe, expect, it} from 'vitest';
import {FakeImageInspector, makeAsset} from '../../testing/fakes.ts';
import type {ImageInspection} from '../domain/ImageInspection.ts';
import type {InspectionCache} from '../ports/InspectionCache.ts';
import {CachingImageInspector, inspectionCacheKey} from './CachingImageInspector.ts';

class MemoryCache implements InspectionCache {
	readonly entries = new Map<string, ImageInspection>();

	async get(key: string): Promise<ImageInspection | undefined> {
		return this.entries.get(key);
	}

	async set(key: string, inspection: ImageInspection): Promise<void> {
		this.entries.set(key, inspection);
	}
}

const complete: ImageInspection = {dimensions: {width: 10, height: 10}, fingerprint: '0f', detail: 'AAAA'};

describe('CachingImageInspector', () => {
	it('answers from the cache and stores complete inspections', async () => {
		const asset = makeAsset({id: 'https://cdn/a.png'});
		const inner = new FakeImageInspector({[asset.id]: complete});
		const cache = new MemoryCache();
		const inspector = new CachingImageInspector(inner, cache);

		expect(await inspector.inspect(asset)).toEqual(complete);
		expect(await inspector.inspect(asset)).toEqual(complete);
		expect(inner.inspected).toEqual([asset.id]);
		expect(cache.entries.get(inspectionCacheKey(asset))).toEqual(complete);
	});

	it('does not store incomplete inspections, so they are tried again', async () => {
		const asset = makeAsset({id: 'https://cdn/b.png'});
		const inner = new FakeImageInspector({[asset.id]: {fingerprint: '0f'}});
		const inspector = new CachingImageInspector(inner, new MemoryCache());
		await inspector.inspect(asset);
		await inspector.inspect(asset);
		expect(inner.inspected).toEqual([asset.id, asset.id]);
	});

	it('keeps working when the cache fails', async () => {
		const asset = makeAsset({id: 'https://cdn/c.png'});
		const broken: InspectionCache = {
			get: () => Promise.reject(new Error('blocked')),
			set: () => Promise.reject(new Error('blocked')),
		};
		const inspector = new CachingImageInspector(new FakeImageInspector({[asset.id]: complete}), broken);
		expect(await inspector.inspect(asset)).toEqual(complete);
	});

	it('inspects again an entry saved before the detail thumbnail existed', async () => {
		const asset = makeAsset({id: 'https://cdn/d.png'});
		const cache = new MemoryCache();
		await cache.set(inspectionCacheKey(asset), {dimensions: {width: 10, height: 10}, fingerprint: '0f'});
		const inner = new FakeImageInspector({[asset.id]: complete});
		const inspector = new CachingImageInspector(inner, cache);
		expect(await inspector.inspect(asset)).toEqual(complete);
		expect(inner.inspected).toEqual([asset.id]);
		expect(cache.entries.get(inspectionCacheKey(asset))).toEqual(complete);
	});
});
