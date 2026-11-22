import { collectProxyHosts, imageProviders } from '../../src/providers/index.ts';
import { createProxyHandler, type ProxyHandler } from '../core/createProxyHandler.ts';

/**
 * Cloudflare Worker entry point (optional). Static hosts such as GitHub Pages cannot run
 * the local proxy, so deploy this Worker and point `VITE_PROXY_URL` at it:
 *
 *   npx wrangler deploy --config proxy/wrangler.toml
 *
 * The host allow-list comes from the registered providers, exactly like in development.
 */

/** Worker environment variables (see `proxy/wrangler.toml`). */
interface Env {
  /** Comma-separated origins allowed to use the proxy, e.g. `https://user.github.io`, or `*`. */
  readonly ALLOWED_ORIGINS?: string;
}

const allowedHosts = collectProxyHosts(imageProviders);
let cached: { readonly origins: string; readonly handler: ProxyHandler } | undefined;

/** Worker module: every request goes to the proxy handler, rebuilt only when the origins change. */
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const origins = env.ALLOWED_ORIGINS?.trim() || '*';
    if (cached?.origins !== origins) {
      const allowedOrigins = origins === '*' ? '*' : origins.split(',').map((origin) => origin.trim()).filter(Boolean);
      cached = { origins, handler: createProxyHandler({ allowedHosts, allowedOrigins }) };
    }
    return cached.handler(request);
  },
};
