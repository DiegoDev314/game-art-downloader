import { zip, type Zippable } from 'fflate';
import type { ArchiveWriter } from '../../core/ports/ArchiveWriter.ts';

/**
 * {@link ArchiveWriter} that creates ZIP files with `fflate` (Adapter pattern).
 *
 * Files are *stored* (no compression): images are already compressed, so deflating them
 * would only waste time. `fflate` runs the work off the main thread when it can.
 */
export class FflateArchiveWriter implements ArchiveWriter {
  readonly #files: Zippable = {};
  #finalized = false;

  add(path: string, data: Uint8Array): void {
    if (this.#finalized) throw new Error('The archive has already been finalized');
    if (Object.hasOwn(this.#files, path)) throw new Error(`Duplicate archive entry: ${path}`);
    this.#files[path] = data;
  }

  finalize(): Promise<Blob> {
    this.#finalized = true;
    return new Promise((resolve, reject) => {
      zip(this.#files, { level: 0 }, (error, archive) => {
        if (error) reject(error);
        else resolve(new Blob([archive as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
      });
    });
  }
}
