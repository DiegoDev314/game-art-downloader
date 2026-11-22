import { AppError } from '../domain/AppError.ts';
import type { ImageAsset } from '../domain/ImageAsset.ts';
import type { ArchiveWriterFactory } from '../ports/ArchiveWriter.ts';
import type { FileNamingStrategy } from '../ports/FileNamingStrategy.ts';
import type { FileSaver } from '../ports/FileSaver.ts';
import { mapSettledWithConcurrency } from '../utils/concurrency.ts';
import type { AssetDownloader } from './AssetDownloader.ts';

/** Progress information emitted while exporting. */
export interface ExportProgress {
  /** `downloading` while images are fetched, `packing` while the ZIP file is built. */
  readonly phase: 'downloading' | 'packing';
  /** Number of images to export. */
  readonly total: number;
  /** Images downloaded successfully so far. */
  readonly completed: number;
  /** Images that could not be downloaded so far. */
  readonly failed: number;
  /** Bytes downloaded so far. */
  readonly bytes: number;
}

/** Options of a ZIP export. */
export interface ZipExportOptions {
  /** Game title, used to name the archive. */
  readonly title: string | null;
  /** Page the images come from, written at the top of the source list. */
  readonly sourcePageUrl?: string;
  /** Adds a {@link SOURCE_LIST_FILE_NAME} file with the original URL of every image. */
  readonly includeSourceList?: boolean;
  /** Maximum number of parallel downloads. Defaults to {@link DEFAULT_CONCURRENCY}. */
  readonly concurrency?: number;
  /** Cancels the export when aborted. */
  readonly signal?: AbortSignal;
  /** Called every time the progress changes. */
  readonly onProgress?: (progress: ExportProgress) => void;
}

/** An image that could not be included in the archive. */
export interface ExportFailure {
  readonly asset: ImageAsset;
  readonly error: AppError;
}

/** Summary of a finished export. */
export interface ExportReport {
  /** Name of the saved ZIP file. */
  readonly fileName: string;
  /** Number of images included in the archive. */
  readonly savedCount: number;
  /** Images that were skipped because they could not be downloaded. */
  readonly failures: readonly ExportFailure[];
  /** Total size of the downloaded images, in bytes. */
  readonly bytes: number;
}

/** Collaborators of {@link ZipExportService}. */
export interface ZipExportDependencies {
  readonly downloader: AssetDownloader;
  readonly naming: FileNamingStrategy;
  readonly createArchive: ArchiveWriterFactory;
  readonly saver: FileSaver;
}

/** Name of the optional file listing where every image comes from. */
export const SOURCE_LIST_FILE_NAME = 'sources.txt';

/** Parallel downloads used when none is specified: fast, yet polite with the CDNs. */
export const DEFAULT_CONCURRENCY = 4;

/** A successfully downloaded image, ready to be packed. */
interface PackableImage {
  readonly data: Uint8Array;
  readonly extension: string;
}

/**
 * Use case: "download the selected images as a single ZIP file".
 *
 * Images are fetched in parallel (bounded), packed in display order and handed to the
 * {@link FileSaver}. An image that fails is reported instead of aborting the whole export.
 */
export class ZipExportService {
  readonly #downloader: AssetDownloader;
  readonly #naming: FileNamingStrategy;
  readonly #createArchive: ArchiveWriterFactory;
  readonly #saver: FileSaver;

  constructor({ downloader, naming, createArchive, saver }: ZipExportDependencies) {
    this.#downloader = downloader;
    this.#naming = naming;
    this.#createArchive = createArchive;
    this.#saver = saver;
  }

  /**
   * @param assets - Images to export, in the order they should appear.
   * @param options - Export options.
   * @returns A summary of what was saved and what was skipped.
   * @throws {AppError} `exportFailed` when no image could be downloaded, or `aborted`.
   */
  async export(assets: readonly ImageAsset[], options: ZipExportOptions): Promise<ExportReport> {
    const { signal, onProgress } = options;
    const progress = { total: assets.length, completed: 0, failed: 0, bytes: 0 };
    const report = (phase: ExportProgress['phase']): void => onProgress?.({ phase, ...progress });

    report('downloading');
    const results = await mapSettledWithConcurrency(
      assets,
      options.concurrency ?? DEFAULT_CONCURRENCY,
      async (asset): Promise<PackableImage> => {
        try {
          const image = await this.#downloader.download(asset, signal);
          const data = new Uint8Array(await image.blob.arrayBuffer());
          progress.completed += 1;
          progress.bytes += data.byteLength;
          report('downloading');
          return { data, extension: image.extension };
        } catch (error) {
          if (!signal?.aborted) {
            progress.failed += 1;
            report('downloading');
          }
          throw error;
        }
      },
      signal,
    );

    signal?.throwIfAborted();
    report('packing');

    const archive = this.#createArchive();
    const failures: ExportFailure[] = [];
    const sourceLines: string[] = [];
    results.forEach((result, index) => {
      const asset = assets[index];
      if (result.status === 'rejected') {
        failures.push({ asset, error: AppError.from(result.reason) });
        return;
      }
      const path = this.#naming.archivePath(asset, result.value.extension);
      archive.add(path, result.value.data);
      sourceLines.push(`${path}\t${asset.downloadUrl}`);
    });

    if (sourceLines.length === 0) {
      throw new AppError('exportFailed', 'None of the selected images could be downloaded');
    }
    if (options.includeSourceList) {
      archive.add(SOURCE_LIST_FILE_NAME, new TextEncoder().encode(buildSourceList(options, sourceLines)));
    }

    const zip = await archive.finalize();
    signal?.throwIfAborted();
    const fileName = this.#naming.archiveFileName(options.title);
    this.#saver.save(zip, fileName);
    return { fileName, savedCount: sourceLines.length, failures, bytes: progress.bytes };
  }
}

/** Plain-text list of `path<TAB>url` lines with a short header. */
function buildSourceList(options: ZipExportOptions, lines: readonly string[]): string {
  const header = [
    options.title ? `# ${options.title}` : undefined,
    options.sourcePageUrl ? `# Page: ${options.sourcePageUrl}` : undefined,
    `# Generated by Game Art Downloader on ${new Date().toISOString()}`,
    '# file\tsource URL',
  ].filter((line): line is string => line !== undefined);
  return `${[...header, ...lines].join('\n')}\n`;
}
