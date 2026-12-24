# CORS proxy

The stores send no CORS headers, so the browser cannot read their pages, their APIs or the pixels
of their pictures. The application sends every request that reads data (pages, APIs, image analysis, downloads) to a
small proxy, which fetches the address from an allowed host and returns it with CORS headers. The
gallery previews are plain `<img>` elements and load straight from the image servers.

## Contents

1. [Interface](#1-interface)
2. [Components](#2-components)
3. [Security rules](#3-security-rules)
4. [The local proxy](#4-the-local-proxy)
5. [The Cloudflare Worker](#5-the-cloudflare-worker)

---

## 1. Interface

```text
GET | HEAD | OPTIONS  <proxy address>?url=<encoded target address>
```

The application builds these addresses with `createProxyUrlResolver`
(`src/infrastructure/http/FetchHttpClient.ts`). The proxy address is `VITE_PROXY_URL`, or
`/api/proxy` without it (`src/config/appConfig.ts`).

Errors are JSON, for example `{"error": "host_not_allowed"}`:

| Status | Code                   | Cause                                                        |
|--------|------------------------|--------------------------------------------------------------|
| 400    | `missing_url`          | No `url` parameter.                                          |
| 403    | `host_not_allowed`     | The target fails the host policy.                            |
| 403    | `redirect_not_allowed` | A redirect leads out of the allowed hosts.                   |
| 403    | `origin_not_allowed`   | Worker only: the calling site is not in `ALLOWED_ORIGINS`.   |
| 405    | `method_not_allowed`   | Not `GET`, `HEAD` or `OPTIONS`.                              |
| 502    | `upstream_unreachable` | No connection to the site.                                   |
| 504    | `upstream_timeout`     | No complete answer within 60 seconds.                        |
| 508    | `too_many_redirects`   | More than 5 redirects.                                       |

Any other status is the status of the site itself.

## 2. Components

`createProxyHandler` (`proxy/core/createProxyHandler.ts`) works on the standard `Request` and
`Response` objects, so one handler runs in Node.js and in Cloudflare Workers.

| File                                 | Function                                                       |
|--------------------------------------|----------------------------------------------------------------|
| `proxy/core/createProxyHandler.ts`   | The handler: methods, CORS, redirects, headers, timeout.       |
| `proxy/core/HostPolicy.ts`           | Which target addresses may be fetched.                         |
| `proxy/adapters/vitePlugin.ts`       | Mounts the handler on the Vite development and preview servers. |
| `proxy/adapters/nodeFetch.ts`        | Upstream HTTP/1.1 client of the Vite plugin, on `node:https`.  |
| `proxy/adapters/cloudflareWorker.ts` | Entry point of the Worker, with the origin check and the edge cache. |
| `desktop/appHandler.ts`              | Mounts the handler in the [desktop application](desktop.md), with the same client as the Vite plugin. |
| `proxy/wrangler.toml`                | Configuration of the Worker.                                   |

The allowed hosts are the `pageHosts` and `assetHosts` of the registered providers
(`collectProxyHosts` in `src/providers/index.ts`). `vite.config.ts` and the Worker import that
list, so a new provider is reachable without touching the proxy.

## 3. Security rules

They keep the proxy from becoming an open gateway to other sites or to a private network, and
from running content of a store on its own origin. Do not relax them.

- **Targets** (`HostPolicy`): only `https:`, no user name or password in the address, port 443 or
  none, and an exact host of the allow-list (no wildcards).
- **Internet Archive**: `web.archive.org` is accepted only for a snapshot of an allowed host
  (`web/<timestamp>/<address>`), and for a CDX query (`/cdx/search/cdx?url=…`) or a sparkline
  (`/__wb/sparkline?url=…`) about one path of an allowed host: one `url` parameter, no wildcard,
  no `matchType=domain` or `host` (`archiveQueriedHost`, `src/core/utils/archive.ts`).
- **Redirects** are followed by the proxy itself, at most 5, and each one passes the same policy.
- **Request headers**: only a fixed browser `user-agent`, `accept`, `accept-language` and a single
  `range` (`bytes=<start>-[<end>]`) go upstream. Never cookies or authorization.
- **Response types**: raster images and `application/octet-stream` keep their type. Everything
  else (HTML, JSON, SVG) is returned as `text/plain; charset=utf-8`, with
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
  Returning HTML with its real type would let a page run scripts on the origin of the proxy.
- **Relayed headers**: `cache-control`, `etag`, `last-modified`, `expires`, `accept-ranges` and
  `content-range`. Encoding and length are not relayed.
- **CORS**: cross-origin callers get CORS headers only when their origin is in `allowedOrigins`.
- **Time**: 60 seconds per request, body included; the upstream request stops when the browser
  closes the connection.

Report a breach of these rules as described in the [security policy](../SECURITY.md).

## 4. The local proxy

`npm run dev` and `npm run preview` mount the proxy at `/api/proxy` (`corsProxyPlugin`), so the
application works locally without another process. Requests come from the same origin and carry
no `Origin` header, so the local proxy does not check it; Vite listens on `localhost` only by
default.

The plugin uses its own upstream client (`createNodeFetch`, `proxy/adapters/nodeFetch.ts`) instead
of the global `fetch` of Node.js. That `fetch` (undici) speaks HTTP/2 with the PlayStation servers,
and a server that closes a connection with a cancelled stream (after a `Range` request) raised an
unhandled error that stopped the development server
([KI-6](known-issues.md#ki-6-the-development-proxy-stopped-on-an-http2-error)). The client speaks
HTTP/1.1, so every failure reaches its own request; it follows no redirects and asks for
`accept-encoding: identity`. The Wayback Machine sends its raw captures gzipped anyway, so the
client decodes gzip, deflate and Brotli bodies itself and drops the encoding and length headers.

## 5. The Cloudflare Worker

A static host (GitHub Pages) cannot run the local proxy, so the repository includes a Worker
(`proxy/adapters/cloudflareWorker.ts`). It differs from the local proxy in two ways:

- **Origin check.** It refuses (`403 origin_not_allowed`) every request whose `Origin` is missing
  or not listed in `ALLOWED_ORIGINS` (comma-separated). Without a value it refuses everything;
  `*` opens it to any site. Browsers always send `Origin` on a cross-origin `fetch`, so the
  application works and other sites cannot use the Worker from a browser. This is not
  authentication: a client outside a browser can send any `Origin`
  ([KI-28](known-issues.md#ki-28-the-worker-trusts-the-origin-header)).
- **Edge cache.** `proxy/wrangler.toml` turns Workers Caching on, and `edgeCacheControl` sets
  `Cloudflare-CDN-Cache-Control` on each answer: successful pages and JSON for 10 minutes, pictures
  for a day, and never errors, partial ranges or `HEAD` answers. A cached answer is served without
  asking the store again, which also lowers the risk of a block. The browser still gets the
  `Cache-Control` of the site. Answers vary on `Origin`, and text answers also on `Accept-Language`
  ([KI-27](known-issues.md#ki-27-the-edge-cache-of-the-worker-may-ignore-vary)).

Deploy it as described in [Publish on GitHub Pages](development.md#62-publish-on-github-pages).
