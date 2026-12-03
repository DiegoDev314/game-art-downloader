/** Builds an archive (for instance a ZIP file), one file after another. */
export interface ArchiveWriter {
	/**
	 * Adds a file to the archive. The writer is done with `data` when the call returns, so the
	 * caller can drop it: an export never needs to hold every file in memory at once.
	 * @param path - Path inside the archive; use `/` to create folders.
	 * @param data - File contents.
	 * @throws {Error} When the path is already used.
	 */
	add(path: string, data: Uint8Array): void;

	/** Produces the archive. The writer must not be reused afterwards. */
	finalize(): Promise<Blob>;
}

/** Creates a fresh {@link ArchiveWriter} for every export. */
export type ArchiveWriterFactory = () => ArchiveWriter;
