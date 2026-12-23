import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {extname, join, normalize, sep} from 'node:path';
import type {ProxyHandler} from '../proxy/core/createProxyHandler.ts';
import {LOCAL_PROXY_PATH} from '../src/config/proxyPath.ts';

/** Scheme of the desktop application. No port is opened: only its own window can use it. */
export const APP_SCHEME = 'app';
/** Origin of the interface. Preferences and the inspection cache belong to it: never change it. */
export const APP_ORIGIN = `${APP_SCHEME}://game-art-downloader`;

/** Types of the files that the Vite build writes. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
};

/** Options of {@link createAppHandler}. */
export interface AppHandlerOptions {
	/** Folder of the built interface (`dist/`). */
	readonly root: string;
	/** Answers the requests to `/api/proxy`. */
	readonly proxy: ProxyHandler;
	/** `Accept-Language` for the proxied requests that carry none. */
	readonly acceptLanguage: string;
}

/**
 * Answers every request of the desktop window: the CORS proxy at `/api/proxy`, as in the Vite
 * servers, and the files of the built interface for the rest.
 */
export function createAppHandler({root, proxy, acceptLanguage}: AppHandlerOptions): (request: Request) => Promise<Response> {
	return async (request) => {
		const url = new URL(request.url);
		if (`${url.protocol}//${url.host}` !== APP_ORIGIN) return new Response(null, {status: 404});
		if (url.pathname === LOCAL_PROXY_PATH) return proxy(withLanguage(request, acceptLanguage));
		if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, {status: 405});
		return serveFile(root, url.pathname);
	};
}

/** Tells whether an address belongs to the interface itself. */
export function isAppUrl(address: string): boolean {
	return address === APP_ORIGIN || address.startsWith(`${APP_ORIGIN}/`);
}

/** Tells whether an address may be opened in the browser of the user: web pages only. */
export function isExternalPage(address: string): boolean {
	return URL.canParse(address) && new URL(address).protocol === 'https:';
}

function withLanguage(request: Request, acceptLanguage: string): Request {
	if (request.headers.has('accept-language')) return request;
	const headers = new Headers(request.headers);
	headers.set('accept-language', acceptLanguage);
	return new Request(request, {headers});
}

async function serveFile(root: string, pathname: string): Promise<Response> {
	const path = resolveFile(root, pathname);
	const contentType = path && CONTENT_TYPES[extname(path)];
	if (!path || !contentType) return new Response(null, {status: 404});
	let content: Buffer<ArrayBuffer>;
	try {
		content = await readFile(path);
	} catch {
		return new Response(null, {status: 404});
	}
	const headers = new Headers({'content-type': contentType, 'x-content-type-options': 'nosniff'});
	if (contentType.startsWith('text/html')) headers.set('content-security-policy', contentSecurityPolicy(content.toString('utf8')));
	return new Response(content, {headers});
}

/** File of a path of the interface, or `null` when the path leaves the folder. */
function resolveFile(root: string, pathname: string): string | null {
	let decoded: string;
	try {
		decoded = decodeURIComponent(pathname);
	} catch {
		return null;
	}
	if (decoded.includes('\0')) return null;
	const folder = normalize(root + sep);
	const path = join(folder, decoded === '/' ? 'index.html' : decoded);
	return path.startsWith(folder) ? path : null;
}

/**
 * Policy of the page: scripts only from the application (the inline script of `index.html` is
 * allowed by its hash), data only from the proxy, and pictures from the image servers.
 */
export function contentSecurityPolicy(html: string): string {
	const inlineScripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), ([, code = '']) =>
		// The HTML parser turns CRLF into LF before the browser computes the hash.
		`'sha256-${createHash('sha256').update(code.replaceAll('\r\n', '\n')).digest('base64')}'`);
	return [
		"default-src 'none'",
		["script-src 'self'", ...inlineScripts].join(' '),
		"style-src 'self' 'unsafe-inline'",
		// Vite writes the smallest font files into the CSS.
		"font-src 'self' data:",
		"img-src 'self' https: blob: data:",
		"connect-src 'self'",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'",
	].join('; ');
}
