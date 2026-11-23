import {describe, expect, it} from 'vitest';
import {fileIdentity, fileSize, IDENTITY_BYTES} from './fileIdentity.ts';

const bytes = (length: number, seed = 1) => Uint8Array.from({length}, (_, index) => (index * 31 + seed) % 251);
const response = (status: number, headers: Record<string, string>) => ({status, headers: new Headers(headers)});

describe('file identity', () => {
	it('is the same for the same start of the same file, wherever it comes from', async () => {
		const file = bytes(IDENTITY_BYTES + 5000);
		const first = await fileIdentity(file, 1_677_876);
		// Another download that got more bytes: only the first ones count.
		expect(await fileIdentity(bytes(IDENTITY_BYTES * 2), 1_677_876)).toBe(first);
		expect(first).toMatch(/^1677876:[0-9a-f]{32}$/);
	});

	it('differs for another size or other first bytes', async () => {
		const file = bytes(IDENTITY_BYTES);
		const identity = await fileIdentity(file, 1000);
		expect(await fileIdentity(file, 1001)).not.toBe(identity);
		const changed = file.slice();
		changed[IDENTITY_BYTES - 1] ^= 1;
		expect(await fileIdentity(changed, 1000)).not.toBe(identity);
	});

	it('marks an unknown size', async () => {
		expect(await fileIdentity(bytes(10), null)).toMatch(/^\?:[0-9a-f]{32}$/);
	});

	it('reads the size of the whole file from the response', () => {
		expect(fileSize(response(206, {'content-range': 'bytes 0-131071/1677876', 'content-length': '131072'}))).toBe(1_677_876);
		expect(fileSize(response(200, {'content-length': '5000'}))).toBe(5000);
		// A partial answer without a range does not say the size of the file.
		expect(fileSize(response(206, {'content-length': '131072'}))).toBeNull();
		expect(fileSize(response(206, {'content-range': 'bytes 0-99/*'}))).toBeNull();
		expect(fileSize(response(200, {}))).toBeNull();
	});
});
