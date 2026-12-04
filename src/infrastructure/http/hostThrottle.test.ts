import {describe, expect, it, vi} from 'vitest';
import {createHostThrottledFetch, requestTarget} from './hostThrottle.ts';

const proxied = (url: string) => `/api/proxy?url=${encodeURIComponent(url)}`;
const ARCHIVE = 'https://web.archive.org/web/2021id_/https://cdn.example.com/a.jpg';

/** A fetch whose answers the test releases one by one, the oldest request to the archive first. */
function controlledFetch() {
	const pending: {readonly url: string; readonly finish: () => void}[] = [];
	const started: string[] = [];
	const fetchImpl = vi.fn<typeof fetch>((input) => {
		const url = String(input);
		started.push(url);
		return new Promise((resolve) => pending.push({url, finish: () => resolve(new Response('ok'))}));
	});
	const finishOne = () => {
		const index = pending.findIndex(({url}) => url.includes('web.archive.org'));
		pending.splice(index, 1)[0]?.finish();
	};
	return {fetchImpl, started, finishOne};
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createHostThrottledFetch', () => {
	it('reads the target of a proxy request', () => {
		expect(requestTarget(proxied(ARCHIVE))).toBe(ARCHIVE);
		expect(requestTarget('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
	});

	it('keeps a few requests to the paced host in flight, and lets the others go at once', async () => {
		const {fetchImpl, started, finishOne} = controlledFetch();
		const throttled = createHostThrottledFetch(fetchImpl, {hosts: ['web.archive.org'], concurrency: 2, minIntervalMs: 0});
		const archived = [1, 2, 3].map(() => throttled(proxied(ARCHIVE)));
		void throttled(proxied('https://cdn.example.com/b.jpg'));
		await tick();
		expect(started).toHaveLength(3);
		expect(started.filter((url) => url.includes('cdn.example.com%2Fb'))).toHaveLength(1);

		finishOne();
		await tick();
		await tick();
		expect(started).toHaveLength(4);
		finishOne();
		finishOne();
		finishOne();
		await Promise.all(archived);
	});

	it('leaves a pause between the starts of two requests', async () => {
		let clock = 0;
		const pauses: number[] = [];
		const throttled = createHostThrottledFetch(async () => new Response('ok'), {
			hosts: ['web.archive.org'],
			concurrency: 5,
			minIntervalMs: 1500,
			now: () => clock,
			sleep: async (ms) => {
				pauses.push(ms);
				clock += ms;
			},
		});
		await Promise.all([throttled(ARCHIVE), throttled(ARCHIVE), throttled(ARCHIVE)]);
		expect(pauses).toEqual([1500, 1500]);
	});

	it('waits longer after a refusal', async () => {
		let clock = 0;
		const pauses: number[] = [];
		const statuses = [429, 200, 200];
		const throttled = createHostThrottledFetch(async () => new Response('', {status: statuses.shift()}), {
			hosts: ['web.archive.org'],
			concurrency: 1,
			minIntervalMs: 1000,
			cooldownStatuses: [429],
			cooldownMs: 60_000,
			now: () => clock,
			sleep: async (ms) => {
				pauses.push(ms);
				clock += ms;
			},
		});
		for (let index = 0; index < 3; index += 1) await throttled(ARCHIVE);
		expect(pauses).toEqual([60_000, 1000]);
	});

	it('rejects a waiting request whose signal is aborted, without blocking the others', async () => {
		const {fetchImpl, started, finishOne} = controlledFetch();
		const throttled = createHostThrottledFetch(fetchImpl, {hosts: ['web.archive.org'], concurrency: 1, minIntervalMs: 0});
		const first = throttled(ARCHIVE);
		const controller = new AbortController();
		const second = throttled(ARCHIVE, {signal: controller.signal});
		const third = throttled(ARCHIVE);
		controller.abort(new Error('cancelled'));
		await expect(second).rejects.toThrow('cancelled');
		finishOne();
		await first;
		await tick();
		await tick();
		expect(started).toHaveLength(2);
		finishOne();
		await third;
	});
});
