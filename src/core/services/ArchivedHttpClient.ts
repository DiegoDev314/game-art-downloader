import type {HttpClient, HttpProbe, HttpRequestOptions} from '../ports/HttpClient.ts';
import {rawSnapshotUrl} from '../utils/archive.ts';

/**
 * {@link HttpClient} that reads web pages as the Wayback Machine archived them at a given time
 * (Decorator pattern). Providers stay unaware of the archive: they ask for the usual Store
 * pages, and get the snapshots closest to that time.
 *
 * Only pages (`getText`) are read from the archive. Binary files (`getBlob`, `exists`) keep their own URLs:
 * image CDNs give every version of a picture its own URL, so old art stays available there.
 */
export class ArchivedHttpClient implements HttpClient {
	readonly #inner: HttpClient;
	readonly #timestamp: string;

	/**
	 * @param inner - Client that performs the requests (through the proxy).
	 * @param timestamp - Capture time to read, `YYYYMMDDhhmmss` (possibly shorter).
	 */
	constructor(inner: HttpClient, timestamp: string) {
		this.#inner = inner;
		this.#timestamp = timestamp;
	}

	getText(url: string, options?: HttpRequestOptions): Promise<string> {
		return this.#inner.getText(rawSnapshotUrl(this.#timestamp, url), options);
	}

	getBlob(url: string, options?: HttpRequestOptions): Promise<Blob> {
		return this.#inner.getBlob(url, options);
	}

	/** Checks the live file, like {@link getBlob}: the files of the archived pages stay on their CDNs. */
	exists(url: string, options?: HttpRequestOptions): Promise<boolean> {
		return this.#inner.exists(url, options);
	}

	probe(url: string, options?: HttpRequestOptions): Promise<HttpProbe> {
		return this.#inner.probe(url, options);
	}
}
