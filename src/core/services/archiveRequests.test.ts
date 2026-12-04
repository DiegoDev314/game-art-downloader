import {describe, expect, it} from 'vitest';
import {AppError} from '../domain/AppError.ts';
import type {HttpClient} from '../ports/HttpClient.ts';
import {isJson, isRetryableArchiveError, readArchiveText} from './archiveRequests.ts';

const URL = 'https://web.archive.org/cdx/search/cdx?url=a.example.com/b';

/** HTTP client that gives the answers in order, one per request. */
function sequence(...answers: (string | AppError)[]): HttpClient & {calls: number} {
	const client = {
		calls: 0,
		async getText(): Promise<string> {
			const answer = answers[client.calls] ?? answers.at(-1);
			client.calls += 1;
			if (answer instanceof AppError) throw answer;
			return answer ?? '';
		},
		getBlob: () => Promise.reject(new Error('unused')),
		exists: () => Promise.reject(new Error('unused')),
		probe: () => Promise.reject(new Error('unused')),
	};
	return client;
}

const busy = (status: number) => new AppError('httpStatus', `HTTP ${status}`, {status});
const waits = () => {
	const pauses: number[] = [];
	return {pauses, sleep: async (ms: number) => void pauses.push(ms)};
};

describe('readArchiveText', () => {
	it('tries again while the archive is busy, after growing pauses', async () => {
		const http = sequence(busy(503), busy(504), new AppError('network'), '[]');
		const {pauses, sleep} = waits();
		const retries: number[] = [];
		expect(await readArchiveText(http, URL, {delaysMs: [1000, 2000, 3000], sleep, onRetry: (seconds) => retries.push(seconds)})).toBe('[]');
		expect(pauses).toEqual([1000, 2000, 3000]);
		expect(retries).toEqual([1, 2, 3]);
	});

	it('gives up with the last error once every attempt failed', async () => {
		const http = sequence(busy(503));
		const {sleep} = waits();
		await expect(readArchiveText(http, URL, {delaysMs: [1, 1], sleep})).rejects.toMatchObject({details: {status: 503}});
		expect(http.calls).toBe(3);
	});

	it('does not try again for an answer that a new attempt cannot change', async () => {
		const http = sequence(busy(404));
		await expect(readArchiveText(http, URL, {delaysMs: [1], sleep: async () => undefined})).rejects.toMatchObject({details: {status: 404}});
		expect(http.calls).toBe(1);
	});

	it('tries again after a cut answer', async () => {
		const http = sequence('', '<html>Temporarily Offline', '[["timestamp"]]');
		const {sleep} = waits();
		expect(await readArchiveText(http, URL, {delaysMs: [1, 1], sleep, isComplete: isJson})).toBe('[["timestamp"]]');
	});

	it('gives up at once when stopped while waiting', async () => {
		const stop = new AbortController();
		const http = sequence(busy(503), '[]');
		const sleep = async () => {
			stop.abort();
			throw new Error('stopped');
		};
		await expect(readArchiveText(http, URL, {delaysMs: [60_000], sleep, stopSignal: stop.signal})).rejects.toMatchObject({details: {status: 503}});
		expect(http.calls).toBe(1);
	});

	it('tells a busy archive from missing data', () => {
		for (const status of [429, 500, 502, 503, 504]) expect(isRetryableArchiveError(busy(status))).toBe(true);
		for (const status of [400, 403, 404]) expect(isRetryableArchiveError(busy(status))).toBe(false);
		expect(isRetryableArchiveError(new AppError('network'))).toBe(true);
		expect(isRetryableArchiveError(new Error('other'))).toBe(false);
	});
});
