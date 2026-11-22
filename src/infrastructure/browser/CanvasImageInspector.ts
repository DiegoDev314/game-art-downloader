import { AppError, isAbortError } from '../../core/domain/AppError.ts';
import type { ImageAsset } from '../../core/domain/ImageAsset.ts';
import type { ImageDimensions, ImageInspection } from '../../core/domain/ImageInspection.ts';
import type { ImageInspector } from '../../core/ports/ImageInspector.ts';
import { FINGERPRINT_ROWS, FINGERPRINT_SAMPLE_WIDTH, differenceHash } from '../../core/utils/fingerprint.ts';
import { readImageDimensions } from '../../core/utils/imageHeader.ts';
import type { RequestUrlResolver } from '../http/FetchHttpClient.ts';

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
 * - The resolution comes from the header of the original file: only its first bytes are read
 *   (with an HTTP `Range` request) and the download is cancelled as soon as the size is known.
 * - The fingerprint is computed from the small preview, drawn on a canvas. The preview goes
 *   through the proxy too, because a canvas cannot read the pixels of a cross-origin image.
 */
export class CanvasImageInspector implements ImageInspector {
  readonly #resolveUrl: RequestUrlResolver;
  readonly #fetch: typeof fetch;

  constructor({ resolveUrl, fetchImpl }: CanvasImageInspectorOptions) {
    this.#resolveUrl = resolveUrl;
    this.#fetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  async inspect(asset: ImageAsset, signal?: AbortSignal): Promise<ImageInspection> {
    const [dimensions, fingerprint] = await Promise.all([
      orUndefined(this.#readDimensions(asset.downloadUrl, signal)),
      orUndefined(this.#fingerprint(asset.previewUrl, signal)),
    ]);
    signal?.throwIfAborted();
    return { ...(dimensions ? { dimensions } : {}), ...(fingerprint ? { fingerprint } : {}) };
  }

  async #readDimensions(url: string, signal?: AbortSignal): Promise<ImageDimensions | undefined> {
    const response = await this.#fetch(this.#resolveUrl(url), {
      signal,
      credentials: 'omit',
      headers: { range: `bytes=0-${HEADER_RANGE_BYTES - 1}` },
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return undefined;
    }

    const reader = response.body.getReader();
    let bytes: Uint8Array = new Uint8Array(0);
    try {
      while (bytes.length < MAX_HEADER_BYTES) {
        const { done, value } = await reader.read();
        if (done) return undefined;
        bytes = concat(bytes, value);
        const result = readImageDimensions(bytes);
        if (result === 'unknown') return undefined;
        if (result !== 'incomplete') return result;
      }
      return undefined;
    } finally {
      // Stops the download: the rest of the file is not needed.
      reader.cancel().catch(() => undefined);
    }
  }

  async #fingerprint(url: string, signal?: AbortSignal): Promise<string | undefined> {
    const response = await this.#fetch(this.#resolveUrl(url), { signal, credentials: 'omit' });
    if (!response.ok) {
      await response.body?.cancel();
      return undefined;
    }
    const bitmap = await createImageBitmap(await response.blob(), {
      resizeWidth: FINGERPRINT_SAMPLE_WIDTH,
      resizeHeight: FINGERPRINT_ROWS,
      resizeQuality: 'high',
    });
    try {
      const context = createCanvasContext(FINGERPRINT_SAMPLE_WIDTH, FINGERPRINT_ROWS);
      if (!context) return undefined;
      context.drawImage(bitmap, 0, 0, FINGERPRINT_SAMPLE_WIDTH, FINGERPRINT_ROWS);
      return differenceHash(context.getImageData(0, 0, FINGERPRINT_SAMPLE_WIDTH, FINGERPRINT_ROWS).data);
    } finally {
      bitmap.close();
    }
  }
}

/** Runs one check; a failure only drops that check, but a cancellation stops the inspection. */
async function orUndefined<T>(check: Promise<T | undefined>): Promise<T | undefined> {
  try {
    return await check;
  } catch (error) {
    if (isAbortError(error)) throw new AppError('aborted', 'Inspection aborted', {}, { cause: error });
    return undefined;
  }
}

/** 2D context of an off-screen canvas, with a DOM canvas as a fallback for older browsers. */
function createCanvasContext(width: number, height: number): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const result = new Uint8Array(a.length + b.length);
  result.set(a);
  result.set(b, a.length);
  return result;
}
