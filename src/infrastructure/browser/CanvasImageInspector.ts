import {AppError, isAbortError} from '../../core/domain/AppError.ts';
import type {ImageAsset} from '../../core/domain/ImageAsset.ts';
import type {ImageDimensions, ImageInspection} from '../../core/domain/ImageInspection.ts';
import type {ImageInspector} from '../../core/ports/ImageInspector.ts';
import {DETAIL_SIZE, encodeDetail} from '../../core/utils/detail.ts';
import {differenceHash, FINGERPRINT_ROWS, FINGERPRINT_SAMPLE_WIDTH} from '../../core/utils/fingerprint.ts';
import {readImageDimensions} from '../../core/utils/imageHeader.ts';
import type {RequestUrlResolver} from '../http/FetchHttpClient.ts';
import {fileIdentity, fileSize, IDENTITY_BYTES} from './fileIdentity.ts';

/** Bytes requested to read the size of an original; enough for PNG, GIF, WebP and most JPEG files. */
const HEADER_RANGE_BYTES = 128 * 1024;
/** Stop reading when a server ignores the range and the header is still not found. */
const MAX_HEADER_BYTES = 1024 * 1024;

/** Options of {@link CanvasImageInspector}. */
export interface CanvasImageInspectorOptions {
	/** Rewrites target URLs, e.g. to go through the CORS proxy. */
	readonly resolveUrl: RequestUrlResolver;
	/** `fetch` implementation, injectable for tests. Defaults to the global one. */
	readonly fetchImpl?: typeof fetch;
}

/**
 * {@link ImageInspector} for browsers.
 *
 * - The resolution comes from the header of the original file, and its identity from its first
 *   64 KiB and its size: only these bytes are read (with an HTTP `Range` request), then the
 *   download is cancelled.
 * - The fingerprint and the detail thumbnail are computed from the small preview, drawn on a
 *   canvas. The preview is downloaded once for both. It goes through the proxy too, because a
 *   canvas cannot read the pixels of a cross-origin image.
 * - When the preview is the original itself (an archived file, for instance), the file is
 *   downloaded once for all the checks.
 */
export class CanvasImageInspector implements ImageInspector {
	readonly #resolveUrl: RequestUrlResolver;
	readonly #fetch: typeof fetch;

	constructor({resolveUrl, fetchImpl}: CanvasImageInspectorOptions) {
		this.#resolveUrl = resolveUrl;
		this.#fetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
	}

	async inspect(asset: ImageAsset, signal?: AbortSignal): Promise<ImageInspection> {
		if (asset.previewUrl === asset.downloadUrl) {
			const inspection = await orUndefined(this.#readWhole(asset.downloadUrl, signal));
			signal?.throwIfAborted();
			return inspection ?? {};
		}
		const [original, samples] = await Promise.all([
			orUndefined(this.#readOriginal(asset.downloadUrl, signal)),
			orUndefined(this.#samplePreview(asset.previewUrl, signal)),
		]);
		signal?.throwIfAborted();
		return {...original, ...samples};
	}

	/**
	 * Reads the start of the original file: enough for its size in pixels (the header) and for its
	 * identity (the first {@link IDENTITY_BYTES} bytes and the size of the file).
	 */
	async #readOriginal(url: string, signal?: AbortSignal): Promise<Pick<ImageInspection, 'dimensions' | 'contentHash'> | undefined> {
		const response = await this.#fetch(this.#resolveUrl(url), {
			signal,
			credentials: 'omit',
			headers: {range: `bytes=0-${HEADER_RANGE_BYTES - 1}`},
		});
		if (!response.ok || !response.body) {
			await response.body?.cancel();
			return undefined;
		}

		const reader = response.body.getReader();
		let bytes: Uint8Array = new Uint8Array(0);
		let dimensions: ImageDimensions | 'unknown' | 'incomplete' = 'incomplete';
		let isComplete = false;
		try {
			while (bytes.length < MAX_HEADER_BYTES) {
				const {done, value} = await reader.read();
				if (done) {
					isComplete = true;
					break;
				}
				bytes = concat(bytes, value);
				if (dimensions === 'incomplete') dimensions = readImageDimensions(bytes);
				if (dimensions !== 'incomplete' && bytes.length >= IDENTITY_BYTES) break;
			}
		} finally {
			// Stops the download: the rest of the file is not needed.
			reader.cancel().catch(() => undefined);
		}
		// Without the first bytes (a server that sends less), the file cannot be identified.
		const contentHash = isComplete || bytes.length >= IDENTITY_BYTES ? await fileIdentity(bytes, fileSize(response)) : undefined;
		return {
			...(typeof dimensions === 'object' ? {dimensions} : {}),
			...(contentHash ? {contentHash} : {}),
		};
	}

	/** Downloads a file that is both the original and the preview, and runs every check on it. */
	async #readWhole(url: string, signal?: AbortSignal): Promise<ImageInspection | undefined> {
		const response = await this.#fetch(this.#resolveUrl(url), {signal, credentials: 'omit'});
		if (!response.ok) {
			await response.body?.cancel();
			return undefined;
		}
		const blob = await response.blob();
		const start = new Uint8Array(await blob.slice(0, MAX_HEADER_BYTES).arrayBuffer());
		const dimensions = readImageDimensions(start);
		const [contentHash, samples] = await Promise.all([
			fileIdentity(start, blob.size),
			orUndefined(drawSamples(blob)),
		]);
		return {
			...(typeof dimensions === 'object' ? {dimensions} : {}),
			...(contentHash ? {contentHash} : {}),
			...samples,
		};
	}

	/** Downloads the preview once and draws it twice: for the fingerprint and for the detail thumbnail. */
	async #samplePreview(url: string, signal?: AbortSignal): Promise<Pick<ImageInspection, 'fingerprint' | 'detail'> | undefined> {
		const response = await this.#fetch(this.#resolveUrl(url), {signal, credentials: 'omit'});
		if (!response.ok) {
			await response.body?.cancel();
			return undefined;
		}
		return drawSamples(await response.blob());
	}
}

/** Fingerprint and detail thumbnail of a picture. */
async function drawSamples(blob: Blob): Promise<Pick<ImageInspection, 'fingerprint' | 'detail'>> {
	const [fingerprint, detail] = await Promise.all([
		drawSample(blob, FINGERPRINT_SAMPLE_WIDTH, FINGERPRINT_ROWS, differenceHash),
		drawSample(blob, DETAIL_SIZE, DETAIL_SIZE, encodeDetail),
	]);
	return {...(fingerprint ? {fingerprint} : {}), ...(detail ? {detail} : {})};
}

/**
 * Draws a picture at a given size and reads its pixels.
 * @param blob - The picture file.
 * @param width - Width of the sample.
 * @param height - Height of the sample; the picture is stretched to it.
 * @param read - Turns the RGBA pixels into the stored value.
 */
async function drawSample(blob: Blob, width: number, height: number, read: (rgba: Uint8ClampedArray) => string): Promise<string | undefined> {
	const bitmap = await createImageBitmap(blob, {resizeWidth: width, resizeHeight: height, resizeQuality: 'high'});
	try {
		const context = createCanvasContext(width, height);
		if (!context) return undefined;
		context.drawImage(bitmap, 0, 0, width, height);
		return read(context.getImageData(0, 0, width, height).data);
	} finally {
		bitmap.close();
	}
}

/** Runs one check; a failure only drops that check, but a cancellation stops the inspection. */
async function orUndefined<T>(check: Promise<T | undefined>): Promise<T | undefined> {
	try {
		return await check;
	} catch (error) {
		if (isAbortError(error)) throw new AppError('aborted', 'Inspection aborted', {}, {cause: error});
		return undefined;
	}
}

/** 2D context of an off-screen canvas, with a DOM canvas as a fallback for older browsers. */
function createCanvasContext(width: number, height: number): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null {
	if (typeof OffscreenCanvas !== 'undefined') {
		return new OffscreenCanvas(width, height).getContext('2d', {willReadFrequently: true});
	}
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	return canvas.getContext('2d', {willReadFrequently: true});
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
	const result = new Uint8Array(a.length + b.length);
	result.set(a);
	result.set(b, a.length);
	return result;
}
