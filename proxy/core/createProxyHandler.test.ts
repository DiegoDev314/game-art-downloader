import {describe, expect, it, vi} from 'vitest';
import {createProxyHandler, type ProxyHandlerOptions} from './createProxyHandler.ts';

const ALLOWED = ['store.playstation.com', 'image.api.playstation.com'];
const proxyUrl = (target: string) => `http://localhost/api/proxy?url=${encodeURIComponent(target)}`;
const cdx = (url: string, extra = '') => `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}&output=json${extra}`;

const ok = () => vi.fn<typeof fetch>(async () => new Response('ok'));
const request = (origin: string, method = 'GET') =>
	new Request(proxyUrl('https://store.playstation.com/'), {method, headers: {origin}});

function setup(fetchImpl: typeof fetch, options: Partial<ProxyHandlerOptions> = {}) {
	return createProxyHandler({allowedHosts: ALLOWED, fetchImpl, ...options});
}

describe('createProxyHandler', () => {
	it('requires a target URL', async () => {
		const response = await setup(vi.fn())(new Request('http://localhost/api/proxy'));
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({error: 'missing_url'});
	});

	// noinspection HttpUrlsUsage
	it.each([
		'https://evil.example.com/',
		'http://store.playstation.com/',
		'https://user:pass@store.playstation.com/',
		'https://store.playstation.com:8443/',
		'https://127.0.0.1/',
		'not a url',
	])('refuses %s', async (target) => {
		const fetchImpl = vi.fn<typeof fetch>();
		const response = await setup(fetchImpl)(new Request(proxyUrl(target)));
		expect(response.status).toBe(403);
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it('accepts Wayback Machine snapshots of allowed sites only', async () => {
		const fetchImpl = ok();
		const snapshot = 'https://web.archive.org/web/20230121145624id_/https://store.playstation.com/es-es/concept/228748';
		expect((await setup(fetchImpl)(new Request(proxyUrl(snapshot)))).status).toBe(200);
		expect(fetchImpl).toHaveBeenCalledTimes(1);

		for (const refused of [
			'https://web.archive.org/web/2023id_/https://evil.example.com/',
			'https://web.archive.org/',
			'https://web.archive.org/save/https://store.playstation.com/',
		]) {
			expect((await setup(fetchImpl)(new Request(proxyUrl(refused)))).status).toBe(403);
		}
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it('accepts lists of captures of one path of an allowed site only', async () => {
		const fetchImpl = ok();
		expect((await setup(fetchImpl)(new Request(proxyUrl(cdx('store.playstation.com/es-es/concept/228748', '&matchType=prefix'))))).status).toBe(200);
		expect(fetchImpl).toHaveBeenCalledTimes(1);

		for (const refused of [
			cdx('evil.example.com/a.jpg'),
			cdx('store.playstation.com'),
			cdx('*.playstation.com/a'),
			cdx('store.playstation.com/es-es/', '&matchType=domain'),
			cdx('store.playstation.com/es-es/', '&matchType=exact&matchType=domain'),
			cdx('store.playstation.com/es-es/', `&url=${encodeURIComponent('evil.example.com/a.jpg')}`),
			'https://web.archive.org/cdx/search/cdx?output=json',
		]) {
			expect((await setup(fetchImpl)(new Request(proxyUrl(refused)))).status).toBe(403);
		}
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it('only accepts GET, HEAD and OPTIONS', async () => {
		const response = await setup(vi.fn())(new Request(proxyUrl('https://store.playstation.com/'), {method: 'POST'}));
		expect(response.status).toBe(405);
	});

	it('forwards simple byte ranges and relays partial responses', async () => {
		const fetchImpl = vi.fn<typeof fetch>(
			async () => new Response('part', {
				status: 206,
				headers: {'content-type': 'image/png', 'content-range': 'bytes 0-3/100'}
			}),
		);
		const response = await setup(fetchImpl)(
			new Request(proxyUrl('https://image.api.playstation.com/a.png'), {headers: {range: 'bytes=0-3'}}),
		);
		expect(new Headers(fetchImpl.mock.calls[0]?.[1]?.headers).get('range')).toBe('bytes=0-3');
		expect(response.status).toBe(206);
		expect(response.headers.get('content-range')).toBe('bytes 0-3/100');
	});

	it('ignores multi-part or malformed ranges', async () => {
		const fetchImpl = ok();
		await setup(fetchImpl)(new Request(proxyUrl('https://image.api.playstation.com/a.png'), {headers: {range: 'bytes=0-3,10-20'}}));
		expect(new Headers(fetchImpl.mock.calls[0]?.[1]?.headers).has('range')).toBe(false);
	});

	it('relays images with safe headers only', async () => {
		const fetchImpl = vi.fn<typeof fetch>(
			async () =>
				new Response(new Uint8Array([1, 2]), {
					headers: {
						'content-type': 'image/png',
						'content-encoding': 'gzip',
						'cache-control': 'max-age=60',
						'set-cookie': 'a=b'
					},
				}),
		);
		const response = await setup(fetchImpl)(new Request(proxyUrl('https://image.api.playstation.com/a.png')));

		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('image/png');
		expect(response.headers.get('cache-control')).toBe('max-age=60');
		expect(response.headers.get('content-encoding')).toBeNull();
		expect(response.headers.get('set-cookie')).toBeNull();
		expect(response.headers.get('x-content-type-options')).toBe('nosniff');
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
	});

	it('serves pages as plain text so they never run on the proxy origin', async () => {
		// language=TEXT
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response('<script>alert(1)</script>', {headers: {'content-type': 'text/html'}}));
		const response = await setup(fetchImpl)(new Request(proxyUrl('https://store.playstation.com/en-gb/concept/1')));
		expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(response.headers.get('content-security-policy')).toContain('sandbox');
	});

	it('keeps the generic binary type, which some image CDNs use for pictures', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([0xff, 0xd8]), {headers: {'content-type': 'application/octet-stream'}}));
		const response = await setup(fetchImpl)(new Request(proxyUrl('https://image.api.playstation.com/a.jpg')));
		expect(response.headers.get('content-type')).toBe('application/octet-stream');
		expect(response.headers.get('x-content-type-options')).toBe('nosniff');
	});

	it('sends a browser-like identity and forwards language preferences', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response('ok'));
		await setup(fetchImpl)(new Request(proxyUrl('https://store.playstation.com/'), {headers: {'accept-language': 'es-ES'}}));
		const init = fetchImpl.mock.calls[0]?.[1];
		const headers = new Headers(init?.headers);
		expect(headers.get('user-agent')).toContain('Mozilla/5.0');
		expect(headers.get('accept-language')).toBe('es-ES');
		expect(init?.redirect).toBe('manual');
	});

	it('follows redirects that stay on allowed hosts', async () => {
		const fetchImpl = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response(null, {status: 301, headers: {location: '/en-gb/concept/1'}}))
			.mockResolvedValueOnce(new Response('page'));
		const response = await setup(fetchImpl)(new Request(proxyUrl('https://store.playstation.com/concept/1')));
		expect(await response.text()).toBe('page');
		expect(String(fetchImpl.mock.calls[1]?.[0])).toBe('https://store.playstation.com/en-gb/concept/1');
	});

	it('refuses redirects to other hosts', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, {
			status: 302,
			headers: {location: 'https://evil.example.com/'}
		}));
		const response = await setup(fetchImpl)(new Request(proxyUrl('https://store.playstation.com/')));
		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({error: 'redirect_not_allowed'});
	});

	it('stops after too many redirects', async () => {
		const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, {
			status: 302,
			headers: {location: '/loop'}
		}));
		const response = await setup(fetchImpl, {maxRedirects: 2})(new Request(proxyUrl('https://store.playstation.com/')));
		expect(response.status).toBe(508);
		expect(fetchImpl).toHaveBeenCalledTimes(3);
	});

	it('reports unreachable upstreams and timeouts', async () => {
		const failing = vi.fn<typeof fetch>(async () => {
			throw new TypeError('fetch failed');
		});
		expect((await setup(failing)(new Request(proxyUrl('https://store.playstation.com/')))).status).toBe(502);

		const hanging = vi.fn<typeof fetch>(
			(_input, init) =>
				new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
		);
		const response = await setup(hanging, {timeoutMs: 20})(new Request(proxyUrl('https://store.playstation.com/')));
		expect(response.status).toBe(504);
	});

	describe('CORS', () => {
		it('allows configured origins only', async () => {
			const handler = setup(ok(), {allowedOrigins: ['https://user.github.io']});
			expect((await handler(request('https://user.github.io'))).headers.get('access-control-allow-origin')).toBe('https://user.github.io');
			expect((await handler(request('https://other.example.com'))).headers.get('access-control-allow-origin')).toBeNull();
		});

		it('supports a wildcard and answers preflight requests', async () => {
			const response = await setup(ok(), {allowedOrigins: '*'})(request('https://anywhere.example.com', 'OPTIONS'));
			expect(response.status).toBe(204);
			expect(response.headers.get('access-control-allow-origin')).toBe('*');
			expect(response.headers.get('access-control-allow-methods')).toContain('GET');
		});

		it('serves other origins by default, so the same-origin local proxy keeps working', async () => {
			const fetchImpl = ok();
			const handler = setup(fetchImpl, {allowedOrigins: ['https://user.github.io']});
			expect((await handler(request('https://other.example.com'))).status).toBe(200);
			expect((await handler(new Request(proxyUrl('https://store.playstation.com/')))).status).toBe(200);
		});

		it('refuses other origins, and requests without one, when asked to', async () => {
			const fetchImpl = ok();
			const handler = setup(fetchImpl, {allowedOrigins: ['https://user.github.io'], rejectOtherOrigins: true});
			expect((await handler(request('https://user.github.io'))).status).toBe(200);
			for (const response of [
				await handler(request('https://other.example.com')),
				await handler(request('https://other.example.com', 'OPTIONS')),
				await handler(new Request(proxyUrl('https://store.playstation.com/'))),
			]) {
				expect(response.status).toBe(403);
				expect(await response.json()).toEqual({error: 'origin_not_allowed'});
			}
			expect(fetchImpl).toHaveBeenCalledTimes(1);
		});

		it('refuses everything when asked to and no origin is configured', async () => {
			const handler = setup(ok(), {rejectOtherOrigins: true});
			expect((await handler(request('https://user.github.io'))).status).toBe(403);
		});
	});
});
