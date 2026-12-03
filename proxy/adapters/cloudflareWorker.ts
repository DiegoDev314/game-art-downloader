import {collectProxyHosts, imageProviders} from '../../src/providers/index.ts';
import {createProxyHandler, type ProxyHandler} from '../core/createProxyHandler.ts';

/**
 * Cloudflare Worker entry point (optional). Static hosts such as GitHub Pages cannot run
 * the local proxy, so deploy this Worker and point `VITE_PROXY_URL` at it:
 *
 *   npx wrangler deploy --config proxy/wrangler.toml
 *
 * The host allow-list comes from the registered providers, exactly like in development. Unlike
 * the local proxy, the Worker has an origin of its own, so it refuses the requests of any site
 * that `ALLOWED_ORIGINS` does not name, and it tells Workers Caching how long each response may
 * be kept at the edge (see {@link edgeCacheControl}).
 */

/** Worker environment variables (see `proxy/wrangler.toml`). */
interface Env {
	/**
	 * Comma-separated origins allowed to use the proxy, e.g. `https://user.github.io`, or `*` for
	 * any site. Without it, every request is refused.
	 */
	readonly ALLOWED_ORIGINS?: string;
}

/** How long the edge keeps a page or a JSON answer: stores change their pages and prices. */
export const EDGE_TTL_TEXT_SECONDS = 10 * 60;
/** How long the edge keeps an image: the CDNs publish a new file under a new address. */
export const EDGE_TTL_IMAGE_SECONDS = 24 * 60 * 60;

/**
 * Edge caching rule of a proxied response, for the `Cloudflare-CDN-Cache-Control` header. That
 * header only steers the Cloudflare cache: the browser still gets the `Cache-Control` of the site.
 *
 * Only complete, successful `GET` answers are kept. Errors (a 403 of a store that limits the
 * requests, for instance), partial ranges and `HEAD` answers are never kept, so the next request
 * reaches the site again.
 * @param request - Request of the browser.
 * @param response - Response of the proxy handler.
 * @returns The value of `Cloudflare-CDN-Cache-Control`.
 */
export function edgeCacheControl(request: Request, response: Response): string {
	if (request.method !== 'GET' || request.headers.has('range') || response.status !== 200) return 'no-store';
	const isText = (response.headers.get('content-type') ?? '').startsWith('text/');
	return `public, max-age=${isText ? EDGE_TTL_TEXT_SECONDS : EDGE_TTL_IMAGE_SECONDS}`;
}

/**
 * Adds the edge caching rule to a response. Pages can depend on the language of the browser, so
 * text answers also vary on `Accept-Language`; every answer already varies on `Origin`.
 */
function withEdgeCaching(request: Request, response: Response): Response {
	const cached = new Response(response.body, response);
	cached.headers.set('cloudflare-cdn-cache-control', edgeCacheControl(request, response));
	if ((cached.headers.get('content-type') ?? '').startsWith('text/')) cached.headers.append('vary', 'Accept-Language');
	return cached;
}

const allowedHosts = collectProxyHosts(imageProviders);
let cached: { readonly origins: string; readonly handler: ProxyHandler } | undefined;

/** Parses `ALLOWED_ORIGINS`: `*`, or a list of origins (empty when the variable is not set). */
export function parseAllowedOrigins(value: string | undefined): readonly string[] | '*' {
	const origins = value?.trim() ?? '';
	return origins === '*' ? '*' : origins.split(',').map((origin) => origin.trim()).filter(Boolean);
}

/** Worker module: every request goes to the proxy handler, rebuilt only when the origins change. */
export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const origins = env.ALLOWED_ORIGINS?.trim() ?? '';
		if (cached?.origins !== origins) {
			cached = {
				origins,
				handler: createProxyHandler({allowedHosts, allowedOrigins: parseAllowedOrigins(origins), rejectOtherOrigins: true}),
			};
		}
		return withEdgeCaching(request, await cached.handler(request));
	},
};
