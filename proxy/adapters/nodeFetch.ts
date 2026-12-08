import type {IncomingMessage} from 'node:http';
import {Agent, request as httpsRequest} from 'node:https';
import {Readable, type Transform} from 'node:stream';
import {createBrotliDecompress, createGunzip, createInflate} from 'node:zlib';
import type {UpstreamFetch, UpstreamRequestInit} from '../core/createProxyHandler.ts';

/**
 * Upstream client of the proxy for Node (the Vite dev and preview servers), on `node:https`.
 *
 * The global `fetch` of Node 26 (undici) uses HTTP/2 with the PlayStation servers. When such a
 * server closes a connection while a cancelled stream is still open, undici emits an `error`
 * event that nothing listens to (`UND_ERR_SOCKET: other side closed`), and Node stops the whole
 * dev server. This client speaks HTTP/1.1 only, where every failure reaches the request or the
 * response stream of its own request, and so the caller.
 *
 * It covers what the proxy needs: GET and HEAD over HTTPS, without following redirects. It asks
 * for no encoding (`accept-encoding: identity`), and decodes a body that a server compressed
 * anyway (the Wayback Machine does), as `fetch` would.
 */

/** Statuses whose response never has a body. */
const NULL_BODY_STATUSES: ReadonlySet<number> = new Set([101, 103, 204, 205, 304]);

/** Options of {@link createNodeFetch}. */
export interface NodeFetchOptions {
	/** Connection pool. Defaults to one that keeps connections open, at most 16 per host. */
	readonly agent?: Agent;
	/** Sends the request; injectable for tests. Defaults to `https.request`. */
	readonly requestImpl?: typeof httpsRequest;
}

/**
 * Creates the upstream client.
 * @param options - Connection pool and request function.
 */
export function createNodeFetch({
	agent = new Agent({keepAlive: true, maxSockets: 16}),
	requestImpl = httpsRequest,
}: NodeFetchOptions = {}): UpstreamFetch {
	return (url, init) => sendRequest(url, init, agent, requestImpl);
}

function sendRequest(url: URL, {method, headers, signal}: UpstreamRequestInit, agent: Agent, requestImpl: typeof httpsRequest): Promise<Response> {
	return new Promise((resolve, reject) => {
		if (url.protocol !== 'https:') {
			reject(new TypeError(`Only HTTPS is supported: ${url.href}`));
			return;
		}
		if (signal.aborted) {
			reject(signal.reason);
			return;
		}
		// `identity`: the body is relayed as the server sends it, so it must not be compressed.
		const upstream = requestImpl(url, {method, headers: {...Object.fromEntries(headers), 'accept-encoding': 'identity'}, agent, signal});
		upstream.on('error', (error) => reject(signal.aborted ? signal.reason : error));
		upstream.on('response', (message) => {
			try {
				resolve(toResponse(message, method));
			} catch (error) {
				message.on('error', () => undefined);
				message.destroy();
				reject(error);
			}
		});
		upstream.end();
	});
}

/** Wraps a Node response in a Fetch `Response`; its body streams the Node response. */
function toResponse(message: IncomingMessage, method: string): Response {
	const status = message.statusCode ?? 502;
	const headers = new Headers();
	for (const [name, value] of Object.entries(message.headers)) {
		if (value === undefined) continue;
		for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
	}
	if (method === 'HEAD' || NULL_BODY_STATUSES.has(status)) {
		// Nothing reads this stream: its errors are expected and have nowhere to go.
		message.on('error', () => undefined);
		message.resume();
		return new Response(null, {status, statusText: message.statusMessage, headers});
	}
	// A failure in the middle of the body (the server closes the connection) errors this stream,
	// which the proxy relays to the browser: it never escapes as an unhandled event.
	const body = Readable.toWeb(decoded(message, headers)) as ReadableStream<Uint8Array>;
	return new Response(body, {status, statusText: message.statusMessage, headers});
}

/** Decoders of the encodings that a server may send although it was asked for none. */
const DECODERS: Readonly<Record<string, () => Transform>> = {
	'gzip': () => createGunzip(),
	'x-gzip': () => createGunzip(),
	'deflate': () => createInflate(),
	'br': () => createBrotliDecompress(),
};

/**
 * The body of a response, decoded when the server compressed it anyway: the Wayback Machine sends
 * its raw captures (`id_`) as it recorded them, gzip included, whatever the request asks. The
 * proxy drops the encoding header, so a body left encoded would reach the browser as bytes that
 * it cannot read. The headers then lose the encoding and the length, which no longer apply.
 */
function decoded(message: IncomingMessage, headers: Headers): Readable {
	const encoding = headers.get('content-encoding')?.trim().toLowerCase();
	const decoder = encoding ? DECODERS[encoding]?.() : undefined;
	if (!decoder) return message;
	headers.delete('content-encoding');
	headers.delete('content-length');
	// A failure of the server reaches the decoded stream, and so the caller.
	message.on('error', (error) => decoder.destroy(error));
	return message.pipe(decoder);
}
