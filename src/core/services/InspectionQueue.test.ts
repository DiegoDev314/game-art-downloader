import {describe, expect, it} from 'vitest';
import {makeAsset} from '../../testing/fakes.ts';
import type {ImageAsset} from '../domain/ImageAsset.ts';
import type {ImageInspection} from '../domain/ImageInspection.ts';
import type {ImageInspector} from '../ports/ImageInspector.ts';
import {InspectionQueue} from './InspectionQueue.ts';

/** Inspector whose inspections end when the test resolves or rejects them. */
class ManualInspector implements ImageInspector {
	readonly started: string[] = [];
	readonly signals = new Map<string, AbortSignal | undefined>();
	readonly #pending = new Map<string, {resolve: (value: ImageInspection) => void; reject: (reason: unknown) => void}>();

	inspect(asset: ImageAsset, signal?: AbortSignal): Promise<ImageInspection> {
		this.started.push(asset.id);
		this.signals.set(asset.id, signal);
		return new Promise((resolve, reject) => this.#pending.set(asset.id, {resolve, reject}));
	}

	resolve(id: string, inspection: ImageInspection = {dimensions: {width: 100, height: 100}}): void {
		this.#pending.get(id)?.resolve(inspection);
	}

	reject(id: string): void {
		this.#pending.get(id)?.reject(new Error('CDN down'));
	}
}

const asset = (id: string) => makeAsset({id});
/** Lets the promise callbacks of the queue run. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(concurrency = 2) {
	const inspector = new ManualInspector();
	const settled: [string, ImageInspection | null][] = [];
	const queue = new InspectionQueue(inspector, {concurrency, onSettled: (id, inspection) => settled.push([id, inspection])});
	return {inspector, settled, queue};
}

describe('InspectionQueue', () => {
	it('inspects a few images at a time, in the order they were added', async () => {
		const {inspector, settled, queue} = setup(2);
		queue.add([asset('a'), asset('b'), asset('c')]);
		expect(inspector.started).toEqual(['a', 'b']);

		inspector.resolve('a');
		await flush();
		expect(settled.map(([id]) => id)).toEqual(['a']);
		expect(inspector.started).toEqual(['a', 'b', 'c']);
	});

	it('inspects each image once when the list grows, without stopping the images in flight', async () => {
		const {inspector, settled, queue} = setup(2);
		queue.add([asset('a'), asset('b')]);
		// The same images and a new one, as when the art of another store arrives.
		queue.add([asset('a'), asset('b'), asset('c')]);
		expect(inspector.started).toEqual(['a', 'b']);
		expect(inspector.signals.get('a')?.aborted).toBe(false);

		inspector.resolve('a');
		inspector.resolve('b');
		await flush();
		inspector.resolve('c');
		await flush();
		queue.add([asset('a'), asset('b'), asset('c')]);
		expect(inspector.started).toEqual(['a', 'b', 'c']);
		expect(settled.map(([id]) => id)).toEqual(['a', 'b', 'c']);
	});

	it('reports an image that cannot be inspected with null, and goes on', async () => {
		const {inspector, settled, queue} = setup(1);
		queue.add([asset('a'), asset('b')]);
		inspector.reject('a');
		await flush();
		expect(settled).toEqual([['a', null]]);
		expect(inspector.started).toEqual(['a', 'b']);
	});

	it('cancels the inspections in flight when disposed, and reports nothing after', async () => {
		const {inspector, settled, queue} = setup(1);
		queue.add([asset('a'), asset('b')]);
		queue.dispose();
		expect(inspector.signals.get('a')?.aborted).toBe(true);

		inspector.resolve('a');
		await flush();
		queue.add([asset('c')]);
		expect(settled).toEqual([]);
		expect(inspector.started).toEqual(['a']);
	});
});
