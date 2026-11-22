/** Builds an archive (for instance a ZIP file) in memory. */
export interface ArchiveWriter {
  /**
   * Adds a file to the archive.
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
