import type {IncomingMessage, ServerResponse} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import type {ReadableStream as NodeReadableStream} from 'node:stream/web';
import type {Plugin} from 'vite';
import {createProxyHandler, type ProxyHandler, type ProxyHandlerOptions} from '../core/createProxyHandler.ts';
import {createNodeFetch} from './nodeFetch.ts';

/** Options of {@link corsProxyPlugin}. */
export interface CorsProxyPluginOptions extends Omit<ProxyHandlerOptions, 'fetchImpl'> {
	/** Path where the proxy is mounted, e.g. `/api/proxy`. */
	readonly path: string;
}

type NextFunction = (error?: unknown) => void;

/**
 * Vite plugin that mounts the CORS proxy on the dev server (`npm run dev`) and on the
 * preview server (`npm run preview`), so the app works locally without any extra process.
 * It adapts Node's `IncomingMessage`/`ServerResponse` to the Fetch-based proxy handler.
 */
export function corsProxyPlugin({path, ...handlerOptions}: CorsProxyPluginOptions): Plugin {
	// Node's own client, not the global `fetch`: see `nodeFetch.ts` for why.
	const handler = createProxyHandler({...handlerOptions, fetchImpl: createNodeFetch()});
	const middleware = (request: IncomingMessage, response: ServerResponse, next: NextFunction): void => {
		handleNodeRequest(handler, request, response).catch((error: unknown) => {
			// The browser went away (e.g. it only needed the first bytes of an image): nothing to report.
			if (response.destroyed) return;
			if (response.headersSent) response.destroy();
			else next(error);
		});
	};

	return {
		name: 'game-art-downloader:cors-proxy',
		configureServer(server) {
			server.middlewares.use(path, middleware);
		},
		configurePreviewServer(server) {
			server.middlewares.use(path, middleware);
		},
	};
}

/** Runs the Fetch handler for a Node request and streams the response back. */
async function handleNodeRequest(handler: ProxyHandler, request: IncomingMessage, response: ServerResponse): Promise<void> {
	// Abort the upstream request when the browser goes away (e.g. the user cancels an export).
	const controller = new AbortController();
	response.on('close', () => {
		if (!response.writableFinished) controller.abort();
	});

	// Connect strips the mount path from `request.url`: only the query string matters here.
	const fetchRequest = new Request(new URL(request.url ?? '/', 'http://localhost'), {
		method: request.method,
		headers: toFetchHeaders(request),
		signal: controller.signal,
	});
	const fetchResponse = await handler(fetchRequest);
	if (response.destroyed) {
		await fetchResponse.body?.cancel();
		return;
	}

	response.statusCode = fetchResponse.status;
	fetchResponse.headers.forEach((value, name) => response.setHeader(name, value));
	if (!fetchResponse.body) {
		response.end();
		return;
	}
	await pipeline(Readable.fromWeb(fetchResponse.body as NodeReadableStream<Uint8Array>), response);
}

/** Copies the request headers the proxy cares about. */
function toFetchHeaders(request: IncomingMessage): Headers {
	const headers = new Headers();
	for (const name of ['accept', 'accept-language', 'origin', 'range']) {
		const value = request.headers[name];
		if (typeof value === 'string') headers.set(name, value);
	}
	return headers;
}
