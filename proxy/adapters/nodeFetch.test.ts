import {EventEmitter} from 'node:events';
import type {IncomingMessage} from 'node:http';
import {Agent, type request as httpsRequest, type RequestOptions} from 'node:https';
import {PassThrough} from 'node:stream';
import {gzipSync} from 'node:zlib';
import {describe, expect, it} from 'vitest';
import {createProxyHandler, type UpstreamRequestInit} from '../core/createProxyHandler.ts';
import {createNodeFetch} from './nodeFetch.ts';

/** What the fake server does with a request. */
type Behaviour = (request: FakeRequest) => void;

/** Stands for `http.ClientRequest`: the client only listens to it and ends it. */
class FakeRequest extends EventEmitter {
	readonly url: URL;
	readonly options: RequestOptions;
	readonly #behaviour: Behaviour;

	constructor(url: URL, options: RequestOptions, behaviour: Behaviour) {
		super();
		this.url = url;
		this.options = options;
		this.#behaviour = behaviour;
	}

	end(): void {
		queueMicrotask(() => this.#behaviour(this));
	}
}

/** A response of the fake server, as a readable stream with a status and headers. */
function message(status: number, headers: Record<string, string | string[]>): IncomingMessage & PassThrough {
	return Object.assign(new PassThrough(), {statusCode: status, statusMessage: 'Status', headers}) as unknown as IncomingMessage & PassThrough;
}

function setup(behaviour: Behaviour) {
	const requests: FakeRequest[] = [];
	const requestImpl = ((url: URL, options: RequestOptions) => {
		const request = new FakeRequest(url, options, behaviour);
		requests.push(request);
		return request;
	}) as unknown as typeof httpsRequest;
	const agent = new Agent();
	return {requests, agent, fetch: createNodeFetch({agent, requestImpl})};
}

const init = (overrides: Partial<UpstreamRequestInit> = {}): UpstreamRequestInit => ({
	method: 'GET',
	headers: new Headers({'user-agent': 'Test', range: 'bytes=0-9'}),
	redirect: 'manual',
	signal: new AbortController().signal,
	...overrides,
});

const URL_A = new URL('https://image.api.playstation.com/a.png');

describe('createNodeFetch', () => {
	it('sends the request without compression and streams the response', async () => {
		const {requests, agent, fetch} = setup((request) => {
			const response = message(206, {'content-type': 'image/png', 'set-cookie': ['a=1', 'b=2']});
			request.emit('response', response);
			response.write('chunk 1 ');
			response.end('chunk 2');
		});
		const signal = new AbortController().signal;
		const response = await fetch(URL_A, init({signal}));

		expect(response.status).toBe(206);
		expect(response.headers.get('content-type')).toBe('image/png');
		expect(response.headers.get('set-cookie')).toBe('a=1, b=2');
		expect(await response.text()).toBe('chunk 1 chunk 2');
		const [sent] = requests;
		expect(sent?.url).toBe(URL_A);
		expect(sent?.options).toMatchObject({
			method: 'GET',
			agent,
			signal,
			headers: {'user-agent': 'Test', range: 'bytes=0-9', 'accept-encoding': 'identity'},
		});
	});

	it('gives no body to HEAD requests and to statuses without one', async () => {
		const {fetch} = setup((request) => request.emit('response', message(request.options.method === 'HEAD' ? 200 : 304, {etag: 'x'})));
		const head = await fetch(URL_A, init({method: 'HEAD'}));
		expect(head.status).toBe(200);
		expect(head.body).toBeNull();
		const notModified = await fetch(URL_A, init());
		expect(notModified.status).toBe(304);
		expect(notModified.headers.get('etag')).toBe('x');
	});

	it('decodes a body that the server compressed although it was asked for none (the Wayback Machine)', async () => {
		const html = '<html>archived page</html>';
		const {fetch} = setup((request) => {
			const response = message(200, {'content-type': 'text/html', 'content-encoding': 'gzip', 'content-length': '40'});
			request.emit('response', response);
			response.end(gzipSync(html));
		});
		const response = await fetch(URL_A, init());
		expect(response.headers.get('content-encoding')).toBeNull();
		expect(response.headers.get('content-length')).toBeNull();
		expect(await response.text()).toBe(html);

		// A broken compressed body is an error of that body.
		const broken = setup((request) => {
			const corrupt = message(200, {'content-encoding': 'gzip'});
			request.emit('response', corrupt);
			corrupt.end('not gzip');
		});
		await expect((await broken.fetch(URL_A, init())).text()).rejects.toThrow();
	});

	it('does not follow redirects: the proxy checks each hop', async () => {
		const {requests, fetch} = setup((request) => request.emit('response', message(302, {location: 'https://elsewhere.example/'})));
		const response = await fetch(URL_A, init());
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe('https://elsewhere.example/');
		expect(requests).toHaveLength(1);
	});

	it('rejects when the request fails or is cancelled', async () => {
		const refused = Object.assign(new Error('connect ECONNREFUSED'), {code: 'ECONNREFUSED'});
		const failing = setup((request) => request.emit('error', refused));
		await expect(failing.fetch(URL_A, init())).rejects.toBe(refused);

		const controller = new AbortController();
		const cancelled = setup((request) => {
			controller.abort(new DOMException('Stopped', 'AbortError'));
			request.emit('error', new Error('socket hang up'));
		});
		await expect(cancelled.fetch(URL_A, init({signal: controller.signal}))).rejects.toMatchObject({name: 'AbortError'});

		const before = new AbortController();
		before.abort(new DOMException('Stopped', 'AbortError'));
		const never = setup(() => undefined);
		await expect(never.fetch(URL_A, init({signal: before.signal}))).rejects.toMatchObject({name: 'AbortError'});
		expect(never.requests).toEqual([]);
	});

	it('turns a connection closed in the middle of the body into an error of that body only', async () => {
		const {fetch} = setup((request) => {
			const response = message(200, {'content-type': 'image/jpeg'});
			request.emit('response', response);
			response.write('first bytes');
			setTimeout(() => response.destroy(Object.assign(new Error('other side closed'), {code: 'UND_ERR_SOCKET'})), 5);
		});
		const response = await fetch(URL_A, init());
		await expect(response.text()).rejects.toThrow('other side closed');
	});

	it('only speaks HTTPS', async () => {
		const {requests, fetch} = setup(() => undefined);
		const insecure = new URL(URL_A);
		insecure.protocol = 'http:';
		await expect(fetch(insecure, init())).rejects.toThrow(TypeError);
		expect(requests).toEqual([]);
	});

	it('serves the proxy: the body reaches the browser as the server sent it', async () => {
		const {fetch} = setup((request) => {
			const response = message(200, {'content-type': 'image/png', 'cache-control': 'max-age=60'});
			request.emit('response', response);
			response.end('PNG');
		});
		const handler = createProxyHandler({allowedHosts: ['image.api.playstation.com'], fetchImpl: fetch});
		const response = await handler(new Request(`http://localhost/api/proxy?url=${encodeURIComponent(URL_A.href)}`));
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('image/png');
		expect(response.headers.get('cache-control')).toBe('max-age=60');
		expect(await response.text()).toBe('PNG');
	});
});
