import {AppError, isAbortError} from '../../core/domain/AppError.ts';
import type {HttpClient, HttpProbe, HttpRequestOptions} from '../../core/ports/HttpClient.ts';
import {hostOf} from '../../core/utils/url.ts';

/** Turns the URL of a remote resource into the URL that is actually requested. */
export type RequestUrlResolver = (targetUrl: string) => string;

/** Options of {@link FetchHttpClient}. */
export interface FetchHttpClientOptions {
	/** Rewrites target URLs, e.g. to go through a CORS proxy. Defaults to no rewriting. */
	readonly resolveUrl?: RequestUrlResolver;
	/** `fetch` implementation, injectable for tests. Defaults to the global one. */
	readonly fetchImpl?: typeof fetch;
}

/**
 * Builds a resolver that routes every request through a CORS proxy.
 * @param proxyEndpoint - Proxy URL; the target is appended as the `url` query parameter.
 * @example createProxyUrlResolver('/api/proxy')('https://a.com/b?c=1') // '/api/proxy?url=https%3A%2F%2Fa.com%2Fb%3Fc%3D1'
 */
export function createProxyUrlResolver(proxyEndpoint: string): RequestUrlResolver {
	const separator = proxyEndpoint.includes('?') ? '&' : '?';
	return (targetUrl) => `${proxyEndpoint}${separator}url=${encodeURIComponent(targetUrl)}`;
}

const identity: RequestUrlResolver = (url) => url;

/**
 * {@link HttpClient} built on the Fetch API (Adapter pattern).
 * Network failures, HTTP errors and cancellations are translated into {@link AppError}s.
 */
export class FetchHttpClient implements HttpClient {
	readonly #resolveUrl: RequestUrlResolver;
	readonly #fetch: typeof fetch;

	constructor({resolveUrl = identity, fetchImpl}: FetchHttpClientOptions = {}) {
		this.#resolveUrl = resolveUrl;
		// Native `fetch` must be called with the global object as `this`.
		this.#fetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
	}

	async getText(url: string, options?: HttpRequestOptions): Promise<string> {
		const response = await this.#request(url, options);
		return this.#readBody(url, () => response.text());
	}

	async getBlob(url: string, options?: HttpRequestOptions): Promise<Blob> {
		const response = await this.#request(url, options);
		return this.#readBody(url, () => response.blob());
	}

	async exists(url: string, options?: HttpRequestOptions): Promise<boolean> {
		return (await this.probe(url, options)).ok;
	}

	async probe(url: string, {signal}: HttpRequestOptions = {}): Promise<HttpProbe> {
		let response: Response;
		try {
			response = await this.#fetch(this.#resolveUrl(url), {method: 'HEAD', signal, credentials: 'omit'});
		} catch (error) {
			throw this.#toAppError(url, error);
		}
		await response.body?.cancel();
		const size = Number(response.headers.get('content-length') ?? Number.NaN);
		return {ok: response.ok, size: response.ok && Number.isSafeInteger(size) && size > 0 ? size : null};
	}

	async #request(url: string, {signal}: HttpRequestOptions = {}): Promise<Response> {
		let response: Response;
		try {
			response = await this.#fetch(this.#resolveUrl(url), {signal, credentials: 'omit'});
		} catch (error) {
			throw this.#toAppError(url, error);
		}
		if (!response.ok) {
			throw new AppError('httpStatus', `HTTP ${response.status} for ${url}`, {
				status: response.status,
				host: hostOf(url)
			});
		}
		return response;
	}

	async #readBody<T>(url: string, read: () => Promise<T>): Promise<T> {
		try {
			return await read();
		} catch (error) {
			throw this.#toAppError(url, error);
		}
	}

	#toAppError(url: string, error: unknown): AppError {
		if (isAbortError(error)) return new AppError('aborted', `Request aborted: ${url}`, {}, {cause: error});
		return new AppError('network', `Request failed: ${url}`, {host: hostOf(url)}, {cause: error});
	}
}
