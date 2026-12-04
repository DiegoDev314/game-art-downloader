import {AppError, isAbortError} from '../domain/AppError.ts';
import type {RelatedProgress} from '../domain/ExtractionResult.ts';
import type {HttpClient} from '../ports/HttpClient.ts';

/**
 * Patient requests to the Internet Archive. The Wayback Machine is often overloaded: it answers
 * 503 ("Temporarily Offline"), the proxy gives up after 60 seconds (504), or the CDX server sends
 * an empty body. None of that means the data is missing, so a request is tried again after a
 * growing pause, for several minutes, before it is given up.
 */

/** Pauses before each new attempt: about 7 minutes in all before a request is given up. */
export const ARCHIVE_RETRY_DELAYS_MS: readonly number[] = [5_000, 15_000, 30_000, 60_000, 120_000, 180_000];

/** HTTP statuses of an archive that is busy or down, not of missing data. */
const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);

/** How the requests are tried again (tests make the pauses instant). */
export interface ArchiveRetryOptions {
	/** Pauses before each new attempt; their number is the number of new attempts. */
	readonly delaysMs?: readonly number[];
	/** Waits; it must end early, with a rejection, when `signal` is aborted. */
	readonly sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

/** Options of one patient request. */
export interface ArchiveRequestOptions extends ArchiveRetryOptions {
	/** Cancels at once. */
	readonly signal?: AbortSignal;
	/** Ends the waiting: the request is given up with its last error. */
	readonly stopSignal?: AbortSignal;
	/** Called before each pause, with its length in seconds. */
	readonly onRetry?: (seconds: number) => void;
	/** Tells a complete answer from a cut one (for instance, JSON that does not parse). */
	readonly isComplete?: (text: string) => boolean;
}

/**
 * Whether an error comes from a busy or unreachable archive, so the request is worth trying
 * again: a network failure, a timeout, a refusal for too many requests or a server error.
 */
export function isRetryableArchiveError(error: unknown): boolean {
	if (!(error instanceof AppError)) return false;
	if (error.code === 'network' || error.code === 'invalidContent') return true;
	return error.code === 'httpStatus' && RETRYABLE_STATUSES.has(error.details.status ?? 0);
}

/**
 * Reads a text answer of the archive, trying again while the archive is busy.
 * @throws {AppError} The last error once every attempt failed, or at once for an error that a
 *   new attempt cannot fix (such as 404); `aborted` when the signal is aborted.
 */
export async function readArchiveText(http: HttpClient, url: string, options: ArchiveRequestOptions = {}): Promise<string> {
	const {signal, stopSignal, onRetry, isComplete, delaysMs = ARCHIVE_RETRY_DELAYS_MS, sleep = abortableSleep} = options;
	for (let attempt = 0; ; attempt += 1) {
		let failure: unknown;
		try {
			const text = await http.getText(url, {signal});
			if (!isComplete || isComplete(text)) return text;
			failure = new AppError('invalidContent', `Incomplete answer of the archive for ${url}`);
		} catch (error) {
			if (signal?.aborted || isAbortError(error) || !isRetryableArchiveError(error)) throw error;
			failure = error;
		}
		const delay = delaysMs[attempt];
		if (delay === undefined || stopSignal?.aborted) throw failure;
		onRetry?.(Math.round(delay / 1000));
		const wait = AbortSignal.any([signal, stopSignal].filter((item): item is AbortSignal => item !== undefined));
		try {
			await sleep(delay, wait);
		} catch (error) {
			signal?.throwIfAborted();
			// Stopped while waiting: give up with what the last attempt said.
			if (stopSignal?.aborted) throw failure;
			throw error;
		}
	}
}

/** Whether a text is JSON, as a complete answer of the CDX server or of the sparkline is. */
export function isJson(text: string): boolean {
	try {
		JSON.parse(text);
		return true;
	} catch {
		return false;
	}
}

/** `setTimeout` as a promise that rejects when the signal is aborted. */
function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal.aborted) {
			reject(signal.reason);
			return;
		}
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		const onAbort = () => {
			clearTimeout(timer);
			reject(signal.reason);
		};
		signal.addEventListener('abort', onAbort, {once: true});
	});
}

/** Whether an error says that the archive has nothing at that address (as opposed to being busy). */
export function isMissingInArchive(error: unknown): boolean {
	return error instanceof AppError && error.code === 'httpStatus' && !isRetryableArchiveError(error);
}

/** A source of a search in the archive (a page, a list…), read once. */
export interface ArchiveTask {
	/** Identity of the source: a source read in full is not read again by a later search. */
	readonly key: string;
	readonly run: () => Promise<void>;
}

/** What a search in the archive needs from its context. */
export interface ArchiveSearchContext {
	readonly signal?: AbortSignal;
	readonly stopSignal?: AbortSignal;
	readonly onProgress?: (progress: RelatedProgress) => void;
}

/**
 * The sources of a search in the archive that were read in full, kept between searches: after
 * a search that could not read some of them, the next one reads only those.
 */
export class ArchiveSources {
	readonly #read = new Set<string>();

	/** Whether the source was read in full by an earlier search. */
	has(key: string): boolean {
		return this.#read.has(key);
	}

	/**
	 * Starts a search, which reports its progress as `olderArt` steps.
	 * @param total - Number of steps known so far.
	 */
	start(context: ArchiveSearchContext, total: number): ArchiveSearchRun {
		return new ArchiveSearchRun(this.#read, context, total);
	}
}

/** One search over {@link ArchiveSources}: it counts the steps and remembers the failures. */
export class ArchiveSearchRun {
	readonly #read: Set<string>;
	readonly #context: ArchiveSearchContext;
	#done = 0;
	#total: number;
	#failed = false;

	constructor(read: Set<string>, context: ArchiveSearchContext, total: number) {
		this.#read = read;
		this.#context = context;
		this.#total = total;
		this.report();
	}

	/** `true` when a source could not be read: a later search can read it. */
	get failed(): boolean {
		return this.#failed;
	}

	/** Changes the number of steps, once more sources are known. */
	setTotal(total: number): void {
		this.#total = total;
		this.report();
	}

	/** Reports the progress, with the pause before a new attempt when there is one. */
	report(retryInSeconds?: number): void {
		this.#context.onProgress?.({
			stage: 'olderArt',
			done: this.#done,
			total: this.#total,
			...(retryInSeconds !== undefined ? {retryInSeconds} : {}),
		});
	}

	/**
	 * Reads the sources one after another. A source that the archive does not have (404…) counts
	 * as read; one that still fails after the retries is left for a later search.
	 * @throws When the signal is aborted.
	 */
	async runAll(tasks: readonly ArchiveTask[]): Promise<void> {
		const {signal, stopSignal} = this.#context;
		for (const task of tasks) {
			if (stopSignal?.aborted) return;
			if (!this.#read.has(task.key)) {
				try {
					await task.run();
					this.#read.add(task.key);
				} catch (error) {
					if (signal?.aborted || isAbortError(error)) throw error;
					if (isMissingInArchive(error)) this.#read.add(task.key);
					else if (!stopSignal?.aborted) this.#failed = true;
				}
			}
			this.#done += 1;
			this.report();
		}
	}
}
