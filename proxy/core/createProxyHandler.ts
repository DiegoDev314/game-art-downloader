import {HostPolicy} from './HostPolicy.ts';

/**
 * Platform-agnostic CORS proxy, written against the standard Fetch API (`Request` → `Response`).
 *
 * The same handler runs inside the Vite dev/preview servers (see `adapters/vitePlugin.ts`) and
 * on any platform that speaks Fetch, such as Cloudflare Workers (see `adapters/cloudflareWorker.ts`).
 * Usage: `GET <proxy>?url=<encoded target URL>`.
 */

/** Options of {@link createProxyHandler}. */
export interface ProxyHandlerOptions {
	/** Host names the proxy may contact. Any other target is rejected with `403`. */
	readonly allowedHosts: readonly string[];
	/**
	 * Origins allowed to call the proxy from another site (CORS), or `'*'` for any.
	 * Same-origin calls (the local dev server) need nothing here. Defaults to none.
	 */
	readonly allowedOrigins?: readonly string[] | '*';
	/**
	 * Refuses with `403` every request whose `Origin` is missing or not in {@link allowedOrigins}.
	 * For a proxy on its own origin (the Cloudflare Worker): browsers always send `Origin` on a
	 * cross-origin `fetch`, so the application works and other sites cannot use the proxy. Off by
	 * default, because same-origin requests (the local proxy) carry no `Origin`.
	 */
	readonly rejectOtherOrigins?: boolean;
	/** Maximum redirects to follow; each hop is validated against the allow-list. Defaults to 5. */
	readonly maxRedirects?: number;
	/** Upstream timeout in milliseconds, body download included. Defaults to 60 seconds. */
	readonly timeoutMs?: number;
	/**
	 * Client for the upstream requests. Defaults to the global `fetch`. Tests inject a fake; the
	 * Vite adapter injects a Node client (see `adapters/nodeFetch.ts`).
	 */
	readonly fetchImpl?: UpstreamFetch;
}

/** What the proxy asks of an upstream request. The global `fetch` meets it. */
export interface UpstreamRequestInit {
	readonly method: string;
	readonly headers: Headers;
	/** Redirects are not followed: the proxy validates each hop itself. */
	readonly redirect: 'manual';
	readonly signal: AbortSignal;
}

/** Sends one upstream request; the response body is not decoded beyond what the server sent. */
export type UpstreamFetch = (url: URL, init: UpstreamRequestInit) => Promise<Response>;

/** A proxy request handler. */
export type ProxyHandler = (request: Request) => Promise<Response>;

/** Error codes returned in the JSON body of proxy errors. */
export type ProxyErrorCode =
	| 'method_not_allowed'
	| 'origin_not_allowed'
	| 'missing_url'
	| 'host_not_allowed'
	| 'redirect_not_allowed'
	| 'too_many_redirects'
	| 'upstream_timeout'
	| 'upstream_unreachable';

const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 60_000;
const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

/** Only simple ranges such as `bytes=0-131071` are forwarded. */
const SINGLE_BYTE_RANGE = /^bytes=\d+-\d*$/;

/**
 * Response headers worth relaying. Encoding and length are dropped: the body is never encoded
 * here (`fetch` decodes it; the Node client of `adapters/nodeFetch.ts` asks for no encoding,
 * and decodes what a server compresses anyway).
 */
const RELAYED_HEADERS: readonly string[] = ['cache-control', 'etag', 'last-modified', 'expires', 'accept-ranges', 'content-range'];

/** Browser-like identity: some sites reject requests that do not look like they come from a browser. */
const UPSTREAM_USER_AGENT =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

/**
 * Creates the proxy request handler.
 * @param options - Allow-lists and limits.
 */
export function createProxyHandler(options: ProxyHandlerOptions): ProxyHandler {
	const policy = new HostPolicy(options.allowedHosts);
	const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
	const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

	return async (request) => {
		const cors = corsHeaders(request, options.allowedOrigins);
		if (options.rejectOtherOrigins && !isAllowedOrigin(request, options.allowedOrigins)) return errorResponse(403, 'origin_not_allowed', cors);
		if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
		if (request.method !== 'GET' && request.method !== 'HEAD') return errorResponse(405, 'method_not_allowed', cors);

		const target = new URL(request.url).searchParams.get('url');
		if (!target) return errorResponse(400, 'missing_url', cors);
		const targetUrl = policy.parse(target);
		if (!targetUrl) return errorResponse(403, 'host_not_allowed', cors);

		const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
		try {
			let url = targetUrl;
			for (let redirects = 0; ; redirects += 1) {
				const upstream = await fetchImpl(url, {
					method: request.method,
					headers: upstreamHeaders(request),
					redirect: 'manual',
					signal,
				});
				if (!REDIRECT_STATUSES.has(upstream.status)) return relay(upstream, request.method, cors);

				await upstream.body?.cancel();
				if (redirects >= maxRedirects) return errorResponse(508, 'too_many_redirects', cors);
				const next = policy.parse(upstream.headers.get('location') ?? '', url);
				if (!next) return errorResponse(403, 'redirect_not_allowed', cors);
				url = next;
			}
		} catch (error) {
			if (isNamedError(error, 'TimeoutError')) return errorResponse(504, 'upstream_timeout', cors);
			return errorResponse(502, 'upstream_unreachable', cors);
		}
	};
}

/**
 * Headers sent upstream: a browser-like identity, the client's language and format preferences,
 * and a byte range when the client only needs the start of a file (e.g. to read an image size).
 */
function upstreamHeaders(request: Request): Headers {
	const headers = new Headers({'user-agent': UPSTREAM_USER_AGENT});
	headers.set('accept', request.headers.get('accept') ?? '*/*');
	const language = request.headers.get('accept-language');
	if (language) headers.set('accept-language', language);
	const range = request.headers.get('range');
	if (range && SINGLE_BYTE_RANGE.test(range)) headers.set('range', range);
	return headers;
}

/**
 * Generic binary types. Some image CDNs (for example the Nintendo eShop one) label pictures with
 * them; a browser never renders such a response, it only downloads it.
 */
const GENERIC_BINARY_TYPE = /^(?:application|binary)\/octet-stream\s*(?:;|$)/i;

/**
 * Relays an upstream response. Images and generic binary files keep their type; anything else is
 * served as plain text so that a proxied HTML page can never run scripts on the proxy's origin.
 */
function relay(upstream: Response, method: string, cors: Headers): Response {
	const headers = new Headers(cors);
	for (const name of RELAYED_HEADERS) {
		const value = upstream.headers.get(name);
		if (value) headers.set(name, value);
	}
	const contentType = upstream.headers.get('content-type') ?? '';
	const isRasterImage = /^image\//i.test(contentType) && !/svg/i.test(contentType);
	const keepsType = isRasterImage || GENERIC_BINARY_TYPE.test(contentType);
	headers.set('content-type', keepsType ? contentType : 'text/plain; charset=utf-8');
	headers.set('x-content-type-options', 'nosniff');
	headers.set('content-security-policy', "default-src 'none'; sandbox");
	return new Response(method === 'HEAD' ? null : upstream.body, {status: upstream.status, headers});
}

/** Whether the request comes from an allowed origin. A request without `Origin` does not. */
function isAllowedOrigin(request: Request, allowedOrigins: readonly string[] | '*' = []): boolean {
	const origin = request.headers.get('origin');
	return origin !== null && (allowedOrigins === '*' || allowedOrigins.includes(origin));
}

/** CORS headers for the calling origin, when it is allowed. */
function corsHeaders(request: Request, allowedOrigins: readonly string[] | '*' = []): Headers {
	const headers = new Headers({vary: 'Origin'});
	if (!isAllowedOrigin(request, allowedOrigins)) return headers;
	headers.set('access-control-allow-origin', allowedOrigins === '*' ? '*' : request.headers.get('origin') ?? '');
	headers.set('access-control-allow-methods', 'GET, HEAD, OPTIONS');
	headers.set('access-control-allow-headers', 'range');
	headers.set('access-control-expose-headers', 'content-range, accept-ranges');
	headers.set('access-control-max-age', '86400');
	return headers;
}

/** JSON error response, e.g. `{ "error": "host_not_allowed" }`, keeping the CORS headers. */
function errorResponse(status: number, code: ProxyErrorCode, cors: Headers): Response {
	const headers = new Headers(cors);
	headers.set('content-type', 'application/json; charset=utf-8');
	return new Response(JSON.stringify({error: code}), {status, headers});
}

/** Tells whether a thrown value has the given `name` (e.g. `TimeoutError`). */
function isNamedError(error: unknown, name: string): boolean {
	return typeof error === 'object' && error !== null && 'name' in error && error.name === name;
}
