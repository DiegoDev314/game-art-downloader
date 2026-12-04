/**
 * Test doubles shared by the unit tests. They implement the same ports as the real
 * adapters, which is what makes the use cases testable without a browser or a network.
 */
import {AppError} from '../core/domain/AppError.ts';
import type {ProviderResult} from '../core/domain/ExtractionResult.ts';
import type {DiscoveredImage, ImageAsset} from '../core/domain/ImageAsset.ts';
import type {ImageInspection} from '../core/domain/ImageInspection.ts';
import type {ArchiveWriter} from '../core/ports/ArchiveWriter.ts';
import type {FileSaver} from '../core/ports/FileSaver.ts';
import type {HttpClient, HttpProbe, HttpRequestOptions} from '../core/ports/HttpClient.ts';
import type {ExtractionContext, ImageProvider} from '../core/ports/ImageProvider.ts';
import type {ImageInspector} from '../core/ports/ImageInspector.ts';

/** A canned response: text, binary data, or an error to throw. */
export type FakeResponse = string | Blob | AppError;

/** {@link HttpClient} answering from a map of URL → response, and recording every request. */
export class FakeHttpClient implements HttpClient {
	readonly requests: string[] = [];
	readonly #responses: Map<string, FakeResponse>;

	constructor(responses: Record<string, FakeResponse> = {}) {
		this.#responses = new Map(Object.entries(responses));
	}

	async getText(url: string, options?: HttpRequestOptions): Promise<string> {
		const response = this.#respond(url, options);
		return typeof response === 'string' ? response : response.text();
	}

	async getBlob(url: string, options?: HttpRequestOptions): Promise<Blob> {
		const response = this.#respond(url, options);
		return typeof response === 'string' ? new Blob([response], {type: 'text/plain'}) : response;
	}

	/** Recorded as `HEAD <url>`: a URL exists when it has a response that is not an error. */
	async exists(url: string, options?: HttpRequestOptions): Promise<boolean> {
		return (await this.probe(url, options)).ok;
	}

	/** Recorded as `HEAD <url>`; the size is the length of a text response, or of a blob. */
	async probe(url: string, options?: HttpRequestOptions): Promise<HttpProbe> {
		this.requests.push(`HEAD ${url}`);
		if (options?.signal?.aborted) throw new AppError('aborted');
		const response = this.#responses.get(url);
		if (response === undefined || response instanceof AppError) return {ok: false, size: null};
		return {ok: true, size: typeof response === 'string' ? response.length : response.size};
	}

	#respond(url: string, options?: HttpRequestOptions): string | Blob {
		this.requests.push(url);
		if (options?.signal?.aborted) throw new AppError('aborted');
		const response = this.#responses.get(url);
		if (response === undefined) throw new AppError('httpStatus', `No fake response for ${url}`, {status: 404});
		if (response instanceof AppError) throw response;
		return response;
	}
}

/** {@link ArchiveWriter} that keeps the added files in memory for inspection. */
export class InMemoryArchiveWriter implements ArchiveWriter {
	readonly files = new Map<string, Uint8Array>();

	add(path: string, data: Uint8Array): void {
		if (this.files.has(path)) throw new Error(`Duplicate archive entry: ${path}`);
		this.files.set(path, data);
	}

	async finalize(): Promise<Blob> {
		return new Blob(['zip'], {type: 'application/zip'});
	}
}

/** {@link FileSaver} that records what would have been saved. */
export class RecordingFileSaver implements FileSaver {
	readonly saved: { file: Blob; fileName: string }[] = [];

	save(file: Blob, fileName: string): void {
		this.saved.push({file, fileName});
	}
}

/** {@link ImageProvider} with a configurable behaviour. */
export class FakeProvider implements ImageProvider {
	readonly id: string;
	readonly displayName: string;
	readonly pageHosts: readonly string[];
	readonly assetHosts: readonly string[] = ['cdn.example.com'];
	readonly #handles: (url: URL) => boolean;
	readonly #extract: (url: URL, context: ExtractionContext) => Promise<ProviderResult>;

	constructor(options: {
		id?: string;
		host?: string;
		handles?: (url: URL) => boolean;
		extract?: (url: URL, context: ExtractionContext) => Promise<ProviderResult>;
	} = {}) {
		this.id = options.id ?? 'fake';
		this.displayName = `Fake ${this.id}`;
		this.pageHosts = [options.host ?? 'games.example.com'];
		this.#handles = options.handles ?? ((url) => this.pageHosts.includes(url.hostname));
		this.#extract = options.extract ?? (async () => ({title: 'Fake game', images: []}));
	}

	exampleUrl(locale: string): string {
		return `https://${this.pageHosts[0]}/${locale}/example`;
	}

	canHandle(url: URL): boolean {
		return this.#handles(url);
	}

	extract(url: URL, context: ExtractionContext): Promise<ProviderResult> {
		return this.#extract(url, context);
	}
}

/** Builds a discovered image with sensible defaults. */
export function makeImage(overrides: Partial<DiscoveredImage> & Pick<DiscoveredImage, 'id'>): DiscoveredImage {
	return {
		category: 'screenshot',
		previewUrl: `${overrides.id}?preview`,
		largePreviewUrl: `${overrides.id}?large`,
		downloadUrl: overrides.id,
		sourceName: overrides.id.split('/').pop() ?? overrides.id,
		...overrides,
	};
}

/** Builds an image asset (a discovered image with a file stem). */
export function makeAsset(overrides: Partial<ImageAsset> & Pick<ImageAsset, 'id'>): ImageAsset {
	return {fileStem: 'screenshot-01', ...makeImage(overrides), ...overrides};
}

/** {@link ImageInspector} answering from a map of asset id → inspection (or an error to throw). */
export class FakeImageInspector implements ImageInspector {
	readonly inspected: string[] = [];
	readonly #inspections: Map<string, ImageInspection | Error>;

	constructor(inspections: Record<string, ImageInspection | Error> = {}) {
		this.#inspections = new Map(Object.entries(inspections));
	}

	async inspect(asset: ImageAsset, signal?: AbortSignal): Promise<ImageInspection> {
		this.inspected.push(asset.id);
		if (signal?.aborted) throw new AppError('aborted');
		const inspection = this.#inspections.get(asset.id) ?? {};
		if (inspection instanceof Error) throw inspection;
		return inspection;
	}
}
