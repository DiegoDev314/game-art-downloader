/** Options shared by every HTTP request. */
export interface HttpRequestOptions {
	/** Cancels the request when aborted. */
	readonly signal?: AbortSignal;
}

/**
 * Minimal HTTP abstraction used by the domain (Dependency Inversion Principle).
 *
 * Implementations decide *how* a URL is reached: directly, through a CORS proxy, from a cache…
 * They must reject with an `AppError` (`network`, `httpStatus` or `aborted`).
 */
export interface HttpClient {
	/**
	 * Downloads a resource as text, e.g. an HTML page.
	 * @param url - Absolute URL of the resource.
	 * @param options - Request options, such as an abort signal.
	 */
	getText(url: string, options?: HttpRequestOptions): Promise<string>;

	/**
	 * Downloads a resource as binary data, e.g. an image.
	 * @param url - Absolute URL of the resource.
	 * @param options - Request options, such as an abort signal.
	 */
	getBlob(url: string, options?: HttpRequestOptions): Promise<Blob>;

	/**
	 * Tells whether a resource exists, without downloading it (an HTTP `HEAD` request).
	 * Useful to choose between candidate URLs, e.g. an original file and a resized copy.
	 * @param url - Absolute URL of the resource.
	 * @param options - Request options, such as an abort signal.
	 * @returns `true` for a successful answer (2xx), `false` for an HTTP error such as 404.
	 *   Network failures and cancellations reject, as in the other methods.
	 */
	exists(url: string, options?: HttpRequestOptions): Promise<boolean>;
}
