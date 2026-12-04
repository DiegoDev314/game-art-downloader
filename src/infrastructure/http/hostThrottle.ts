/**
 * Paces the requests to some hosts, whoever makes them (the search, the existence checks, the
 * analysis of the images). The Wayback Machine stops accepting the connections of an address that
 * sends too many requests (the proxy then answers 502) and answers 503 when it is busy, so the
 * whole application shares one budget for it: a few requests at a time, a pause between the
 * starts of two requests, and a longer pause for every request after a refusal (an address that
 * goes on after a 429 is blocked for about an hour).
 */

/** Pace of the requests to one group of hosts. */
export interface HostThrottleOptions {
	/** Hosts to pace, e.g. `web.archive.org`. */
	readonly hosts: readonly string[];
	/** Requests in flight at most. */
	readonly concurrency: number;
	/** Shortest time between the starts of two requests, in milliseconds. */
	readonly minIntervalMs: number;
	/** Statuses after which no request starts for {@link cooldownMs}, e.g. 429. */
	readonly cooldownStatuses?: readonly number[];
	/** Pause after one of the {@link cooldownStatuses}, in milliseconds. */
	readonly cooldownMs?: number;
	/** Clock and timer, replaceable in tests. */
	readonly now?: () => number;
	readonly sleep?: (ms: number) => Promise<void>;
}

/** The URL that a request is about: the `url` parameter of a proxy request, or the URL itself. */
export function requestTarget(input: string): string {
	try {
		const url = new URL(input, 'http://localhost');
		return url.searchParams.get('url') ?? url.href;
	} catch {
		return input;
	}
}

/**
 * Wraps a `fetch` function: requests to the given hosts (directly or through the proxy) wait for
 * their turn; the others go at once. A request whose signal is aborted while it waits is rejected.
 */
export function createHostThrottledFetch(fetchImpl: typeof fetch, options: HostThrottleOptions): typeof fetch {
	const {hosts, concurrency, minIntervalMs, cooldownStatuses = [], cooldownMs = 0, now = Date.now, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))} = options;
	const paced = new Set(hosts.map((host) => host.toLowerCase()));
	const refusals = new Set(cooldownStatuses);
	const waiting: (() => void)[] = [];
	let inFlight = 0;
	let nextStart = 0;

	const isPaced = (input: RequestInfo | URL): boolean => {
		const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
		try {
			return paced.has(new URL(requestTarget(raw)).hostname.toLowerCase());
		} catch {
			return false;
		}
	};

	const acquire = async (signal?: AbortSignal | null): Promise<void> => {
		if (inFlight < concurrency) inFlight += 1;
		else {
			// The slot of a finished request is handed over: `inFlight` does not change.
			await new Promise<void>((resolve, reject) => {
				const onAbort = () => {
					const index = waiting.indexOf(grant);
					if (index !== -1) waiting.splice(index, 1);
					reject(signal?.reason);
				};
				const grant = () => {
					signal?.removeEventListener('abort', onAbort);
					resolve();
				};
				if (signal?.aborted) {
					reject(signal.reason);
					return;
				}
				signal?.addEventListener('abort', onAbort, {once: true});
				waiting.push(grant);
			});
		}
		// The slot is taken; keep the pause between two starts.
		const start = Math.max(now(), nextStart);
		nextStart = start + minIntervalMs;
		const delay = start - now();
		if (delay > 0) await sleep(delay);
		if (signal?.aborted) {
			release();
			throw signal.reason;
		}
	};

	const release = () => {
		const next = waiting.shift();
		if (next) next();
		else inFlight -= 1;
	};

	return async (input, init) => {
		if (!isPaced(input)) return fetchImpl(input, init);
		await acquire(init?.signal);
		try {
			const response = await fetchImpl(input, init);
			// A refusal: the next requests wait, so that the address is not blocked.
			if (refusals.has(response.status)) nextStart = Math.max(nextStart, now() + cooldownMs);
			return response;
		} finally {
			release();
		}
	};
}
