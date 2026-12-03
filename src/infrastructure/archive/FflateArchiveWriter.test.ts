import {unzipSync} from 'fflate';
import {describe, expect, it} from 'vitest';
import {FflateArchiveWriter} from './FflateArchiveWriter.ts';

describe('FflateArchiveWriter', () => {
	it('creates a ZIP file with folders and Unicode names', async () => {
		const writer = new FflateArchiveWriter();
		writer.add('covers/cover-01.png', new Uint8Array([1, 2, 3]));
		writer.add('ラグナロク.txt', new TextEncoder().encode('hola'));

		const zip = await writer.finalize();
		expect(zip.type).toBe('application/zip');

		const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
		expect(Object.keys(entries).toSorted()).toEqual(['covers/cover-01.png', 'ラグナロク.txt']);
		expect([...(entries['covers/cover-01.png'] ?? [])]).toEqual([1, 2, 3]);
	});

	it('writes each file when it is added, so its bytes can be dropped or reused', async () => {
		const writer = new FflateArchiveWriter();
		const data = new Uint8Array([1, 2, 3]);
		writer.add('a.bin', data);
		data.fill(9);
		writer.add('b.bin', data);

		const entries = unzipSync(new Uint8Array(await (await writer.finalize()).arrayBuffer()));
		expect([...(entries['a.bin'] ?? [])]).toEqual([1, 2, 3]);
		expect([...(entries['b.bin'] ?? [])]).toEqual([9, 9, 9]);
	});

	it('gives the same archive when finalised twice', async () => {
		const writer = new FflateArchiveWriter();
		writer.add('a.txt', new Uint8Array([1]));
		expect(await writer.finalize()).toBe(await writer.finalize());
	});

	it('rejects duplicate paths and reuse after finalising', async () => {
		const writer = new FflateArchiveWriter();
		writer.add('a.txt', new Uint8Array([1]));
		expect(() => writer.add('a.txt', new Uint8Array([2]))).toThrow(/Duplicate/);
		await writer.finalize();
		expect(() => writer.add('b.txt', new Uint8Array([3]))).toThrow(/finalized/);
	});
});
