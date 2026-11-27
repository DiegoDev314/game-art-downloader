import {AppError} from '../domain/AppError.ts';
import type {ImageAsset} from '../domain/ImageAsset.ts';
import type {HttpClient} from '../ports/HttpClient.ts';
import {extensionFromMimeType, extensionFromSignature, extensionFromUrl} from '../utils/fileNames.ts';

/** An image downloaded in memory, together with the extension of its real format. */
export interface DownloadedImage {
	readonly asset: ImageAsset;
	readonly blob: Blob;
	/** Extension without the dot, derived from the response type (e.g. `png`). */
	readonly extension: string;
}

const DEFAULT_EXTENSION = 'jpg';

/** Bytes read to recognise the format of a file served with a generic type. */
const SIGNATURE_BYTES = 16;

/** Types that say nothing about the content: the file itself tells whether it is an image. */
const GENERIC_BINARY_TYPES: ReadonlySet<string> = new Set(['application/octet-stream', 'binary/octet-stream']);

/**
 * Downloads images and works out their real file type.
 * Shared by every download use case (Single Responsibility, no duplication).
 */
export class AssetDownloader {
	readonly #http: HttpClient;

	constructor({http}: { readonly http: HttpClient }) {
		this.#http = http;
	}

	/**
	 * @param asset - Image to download (its `downloadUrl` is used).
	 * @param signal - Cancels the download when aborted.
	 * @throws {AppError} `invalidContent` when the server does not answer with an image,
	 *   or any error raised by the {@link HttpClient}.
	 */
	async download(asset: ImageAsset, signal?: AbortSignal): Promise<DownloadedImage> {
		const blob = await this.#http.getBlob(asset.downloadUrl, {signal});
		const type = blob.type.split(';')[0]?.trim().toLowerCase() ?? '';
		if (GENERIC_BINARY_TYPES.has(type)) {
			// Some CDNs label pictures as generic binary data: the file signature tells the format.
			const extension = extensionFromSignature(new Uint8Array(await blob.slice(0, SIGNATURE_BYTES).arrayBuffer()));
			if (!extension) throw new AppError('invalidContent', `Expected an image but received ${blob.type}`);
			return {asset, blob, extension};
		}
		if (type !== '' && !type.startsWith('image/')) {
			throw new AppError('invalidContent', `Expected an image but received ${blob.type}`);
		}
		const extension = extensionFromMimeType(type) ?? extensionFromUrl(asset.downloadUrl) ?? DEFAULT_EXTENSION;
		return {asset, blob, extension};
	}
}
