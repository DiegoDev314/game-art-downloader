import {AppError} from '../domain/AppError.ts';
import type {ImageAsset} from '../domain/ImageAsset.ts';
import type {ImageInspection} from '../domain/ImageInspection.ts';
import type {ImageInspector} from '../ports/ImageInspector.ts';

/** Options of an {@link InspectionQueue}. */
export interface InspectionQueueOptions {
	/** Images inspected at the same time, at least 1. */
	readonly concurrency: number;
	/**
	 * Called once per image when its inspection ends: with the inspection, or with `null` when the
	 * image cannot be inspected (it is never treated as a duplicate). Not called after
	 * {@link InspectionQueue.dispose}.
	 */
	readonly onSettled: (assetId: string, inspection: ImageInspection | null) => void;
}

/**
 * Inspects images that arrive over time (the add-ons, the art of other stores, older art): each
 * image once, a few at a time, in the order they were added.
 *
 * A list that grows does not start the analysis again: the images in flight go on, and only the
 * new ones are queued. Neither the inspections already made nor the requests in flight are lost,
 * which matters for the Internet Archive, where every request waits for its turn.
 */
export class InspectionQueue {
	readonly #inspector: ImageInspector;
	readonly #concurrency: number;
	readonly #onSettled: InspectionQueueOptions['onSettled'];
	readonly #controller = new AbortController();
	/** Every image ever added, so that an image is inspected once. */
	readonly #added = new Set<string>();
	readonly #waiting: ImageAsset[] = [];
	#active = 0;

	constructor(inspector: ImageInspector, {concurrency, onSettled}: InspectionQueueOptions) {
		this.#inspector = inspector;
		this.#concurrency = Math.max(1, Math.floor(concurrency));
		this.#onSettled = onSettled;
	}

	/** Queues the images that were not added before. Does nothing once disposed. */
	add(assets: readonly ImageAsset[]): void {
		if (this.#controller.signal.aborted) return;
		for (const asset of assets) {
			if (this.#added.has(asset.id)) continue;
			this.#added.add(asset.id);
			this.#waiting.push(asset);
		}
		this.#startWaiting();
	}

	/** Cancels the inspections in flight and drops the waiting ones. No callback is called again. */
	dispose(): void {
		this.#waiting.length = 0;
		this.#controller.abort(new AppError('aborted'));
	}

	#startWaiting(): void {
		while (this.#active < this.#concurrency && this.#waiting.length > 0) {
			const asset = this.#waiting.shift();
			if (!asset) break;
			this.#active += 1;
			void this.#inspect(asset);
		}
	}

	async #inspect(asset: ImageAsset): Promise<void> {
		const {signal} = this.#controller;
		let inspection: ImageInspection | null = null;
		try {
			inspection = await this.#inspector.inspect(asset, signal);
		} catch {
			// An image that cannot be inspected is reported with `null`.
		}
		this.#active -= 1;
		if (signal.aborted) return;
		this.#onSettled(asset.id, inspection);
		this.#startWaiting();
	}
}
