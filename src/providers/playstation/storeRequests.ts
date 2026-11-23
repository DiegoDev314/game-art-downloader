import {isAbortError, isBlockedError} from '../../core/domain/AppError.ts';
import {mapSettledWithConcurrency} from '../../core/utils/concurrency.ts';

/**
 * Pacing of batches of Store requests.
 *
 * The Store protects itself from bots: after a few hundred quick requests from one address, it
 * answers `403 Access Denied` for a while. A small batch is read quickly; a large batch is read
 * with fewer requests at the same time and a short pause before each request. When the Store
 * refuses one request, the rest of the search is cancelled at once.
 */

/** Batches up to this size are read at full speed. */
const SMALL_BATCH = 12;
/** Batches larger than this are read at the slowest pace. */
const LARGE_BATCH = 40;

/**
 * Store pages read at the same time for a batch of pages.
 * @param count - Number of pages in the batch.
 */
export function storeConcurrency(count: number): number {
	if (count <= SMALL_BATCH) return 6;
	return count <= LARGE_BATCH ? 3 : 2;
}

/**
 * Pause, in milliseconds, before each request of a batch (after the first requests).
 * @param count - Number of pages in the batch.
 */
export function storeRequestPause(count: number): number {
	if (count <= SMALL_BATCH) return 0;
	return count <= LARGE_BATCH ? 100 : 250;
}

/**
 * Ends every request of a search early: when the Store refuses one of them, or when the user
 * stops the search but wants to keep what was found.
 *
 * Requests use {@link signal}, which is aborted by the user's cancellation (`outer`), by the
 * user's stop (`stop`) and by a refusal of the Store. {@link blocked} and {@link isEnded} tell
 * these cases apart: only a cancellation discards the result.
 */
export class StoreBlockGuard {
	readonly #controller = new AbortController();
	readonly #stop?: AbortSignal;
	#blocked = false;
	/** Signal for the requests of the search. */
	readonly signal: AbortSignal;

	/**
	 * @param outer - Signal of the user's cancellation, if any.
	 * @param stop - Signal of the user's stop, if any: the search ends but keeps its result.
	 */
	constructor(outer?: AbortSignal, stop?: AbortSignal) {
		this.#stop = stop;
		const signals = [outer, stop, this.#controller.signal].filter((signal): signal is AbortSignal => signal !== undefined);
		this.signal = signals.length === 1 ? this.#controller.signal : AbortSignal.any(signals);
	}

	/** `true` once the Store has refused a request. */
	get blocked(): boolean {
		return this.#blocked;
	}

	/** `true` once the search must end but keep its result: the Store refused it, or the user stopped it. */
	get isEnded(): boolean {
		return this.#blocked || Boolean(this.#stop?.aborted);
	}

	/**
	 * Runs one request. When the Store refuses it, every other request of the search is cancelled.
	 * @param work - The request, which must use {@link signal}.
	 * @throws What `work` throws.
	 */
	async run<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
		try {
			return await work(this.signal);
		} catch (error) {
			if (isBlockedError(error)) this.block(error);
			throw error;
		}
	}

	/**
	 * Ends the search because the Store refused a request.
	 * @param reason - The refusal.
	 */
	block(reason: unknown): void {
		if (this.#blocked) return;
		this.#blocked = true;
		this.#controller.abort(reason);
	}

	/**
	 * Tells whether an error only means that the search ended early (it keeps its result).
	 * @param error - Value caught in a `catch` block.
	 */
	isStop(error: unknown): boolean {
		return this.isEnded && (isBlockedError(error) || isAbortError(error) || this.signal.reason === error);
	}
}

/**
 * Reads a batch of Store pages at a pace that suits its size (see {@link storeConcurrency}).
 *
 * A task that fails only removes its value. When the search ends early (see
 * {@link StoreBlockGuard}), no more requests start, the requests in flight are cancelled, and
 * the values found until then are returned. The batch waits for every request in flight, so no
 * answer that arrived before the end is lost.
 * @param items - Items of the batch, one page (or a few) each.
 * @param task - Work for one item; it must use the signal it receives.
 * @param guard - Guard of the whole search.
 * @param outer - Signal of the user's cancellation.
 * @returns The values of the tasks that succeeded, in the order of the items.
 * @throws When `outer` is aborted.
 */
export async function mapStorePages<T, R>(
	items: readonly T[],
	task: (item: T, signal: AbortSignal) => Promise<R>,
	guard: StoreBlockGuard,
	outer?: AbortSignal,
): Promise<R[]> {
	outer?.throwIfAborted();
	if (guard.isEnded) return [];
	const concurrency = storeConcurrency(items.length);
	const pause = storeRequestPause(items.length);
	const values: (R | typeof MISSING)[] = items.map(() => MISSING);
	// No signal here: every task settles (a cancelled request rejects at once), so none is lost.
	await mapSettledWithConcurrency(items, concurrency, async (item, index) => {
		guard.signal.throwIfAborted();
		if (pause > 0 && index >= concurrency) await wait(pause, guard.signal);
		values[index] = await guard.run((signal) => task(item, signal));
	});
	outer?.throwIfAborted();
	return values.filter((value): value is R => value !== MISSING);
}

const MISSING = Symbol('missing');

/** Resolves after `ms` milliseconds; rejects when the signal is aborted. */
function wait(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal.aborted) {
			reject(signal.reason);
			return;
		}
		const onAbort = () => {
			clearTimeout(timer);
			reject(signal.reason);
		};
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		signal.addEventListener('abort', onAbort, {once: true});
	});
}
