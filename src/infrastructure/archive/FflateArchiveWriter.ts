import {Zip, ZipPassThrough} from 'fflate';
import type {ArchiveWriter} from '../../core/ports/ArchiveWriter.ts';

/**
 * {@link ArchiveWriter} that creates ZIP files with `fflate` (Adapter pattern).
 *
 * Files are *stored* (no compression): images are already compressed, so deflating them
 * would only waste time. The archive is streamed: each file is written as soon as it is added,
 * and every piece of output becomes a `Blob` at once. The caller can then drop the bytes of the
 * file, and the browser can keep large blobs on disk, so an export of many images needs about
 * the size of one image in memory instead of twice the size of the whole archive.
 */
export class FflateArchiveWriter implements ArchiveWriter {
	readonly #paths = new Set<string>();
	readonly #parts: Blob[] = [];
	readonly #zip: Zip;
	readonly #done: Promise<Blob>;
	#finalized = false;

	constructor() {
		let resolve!: (archive: Blob) => void;
		let reject!: (error: Error) => void;
		this.#done = new Promise<Blob>((onDone, onError) => {
			resolve = onDone;
			reject = onError;
		});
		// Avoids an unhandled rejection when the archive fails before `finalize` is called.
		this.#done.catch(() => undefined);
		this.#zip = new Zip((error, chunk, final) => {
			if (error) {
				reject(error);
				return;
			}
			this.#parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]));
			if (final) resolve(new Blob(this.#parts, {type: 'application/zip'}));
		});
	}

	add(path: string, data: Uint8Array): void {
		if (this.#finalized) throw new Error('The archive has already been finalized');
		if (this.#paths.has(path)) throw new Error(`Duplicate archive entry: ${path}`);
		this.#paths.add(path);
		const file = new ZipPassThrough(path);
		this.#zip.add(file);
		file.push(data, true);
	}

	finalize(): Promise<Blob> {
		if (!this.#finalized) {
			this.#finalized = true;
			this.#zip.end();
		}
		return this.#done;
	}
}
