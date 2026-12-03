import {afterEach, describe, expect, it, vi} from 'vitest';
import worker, {EDGE_TTL_IMAGE_SECONDS, EDGE_TTL_TEXT_SECONDS, edgeCacheControl, parseAllowedOrigins} from './cloudflareWorker.ts';

const PAGE = 'https://store.playstation.com/es-es/concept/228748';
const proxyRequest = (init: RequestInit = {}) =>
	new Request(`https://proxy.example.workers.dev/?url=${encodeURIComponent(PAGE)}`, init);
const answer = (status: number, contentType: string) => new Response('x', {status, headers: {'content-type': contentType}});

describe('edgeCacheControl', () => {
	it('keeps pages for minutes and images for a day', () => {
		expect(edgeCacheControl(proxyRequest(), answer(200, 'text/plain; charset=utf-8'))).toBe(`public, max-age=${EDGE_TTL_TEXT_SECONDS}`);
		expect(edgeCacheControl(proxyRequest(), answer(200, 'image/jpeg'))).toBe(`public, max-age=${EDGE_TTL_IMAGE_SECONDS}`);
		expect(edgeCacheControl(proxyRequest(), answer(200, 'application/octet-stream'))).toBe(`public, max-age=${EDGE_TTL_IMAGE_SECONDS}`);
	});

	it('never keeps errors, partial answers or HEAD answers', () => {
		// A store that limits the requests must be asked again, not answered from the cache.
		expect(edgeCacheControl(proxyRequest(), answer(403, 'text/plain'))).toBe('no-store');
		expect(edgeCacheControl(proxyRequest(), answer(404, 'text/plain'))).toBe('no-store');
		expect(edgeCacheControl(proxyRequest({headers: {range: 'bytes=0-1023'}}), answer(206, 'image/png'))).toBe('no-store');
		expect(edgeCacheControl(proxyRequest({method: 'HEAD'}), answer(200, 'image/png'))).toBe('no-store');
	});
});

describe('parseAllowedOrigins', () => {
	it('reads a wildcard, a list, or nothing', () => {
		expect(parseAllowedOrigins('*')).toBe('*');
		expect(parseAllowedOrigins(' https://a.github.io , https://b.example.com,')).toEqual(['https://a.github.io', 'https://b.example.com']);
		expect(parseAllowedOrigins(undefined)).toEqual([]);
		expect(parseAllowedOrigins('  ')).toEqual([]);
	});
});

describe('Worker', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('refuses every request when no origin is configured', async () => {
		const fetchImpl = vi.fn<typeof fetch>();
		vi.stubGlobal('fetch', fetchImpl);
		const response = await worker.fetch(proxyRequest({headers: {origin: 'https://user.github.io'}}), {});
		expect(response.status).toBe(403);
		expect(response.headers.get('cloudflare-cdn-cache-control')).toBe('no-store');
		expect(fetchImpl).not.toHaveBeenCalled();
	});

	it('serves the configured origin and marks the answer for the edge cache', async () => {
		vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('<html></html>', {headers: {'content-type': 'text/html'}})));
		const env = {ALLOWED_ORIGINS: 'https://user.github.io'};
		const response = await worker.fetch(proxyRequest({headers: {origin: 'https://user.github.io'}}), env);
		expect(response.status).toBe(200);
		expect(response.headers.get('access-control-allow-origin')).toBe('https://user.github.io');
		expect(response.headers.get('cloudflare-cdn-cache-control')).toBe(`public, max-age=${EDGE_TTL_TEXT_SECONDS}`);
		expect(response.headers.get('vary')).toMatch(/Origin.*Accept-Language/);

		expect((await worker.fetch(proxyRequest({headers: {origin: 'https://other.example.com'}}), env)).status).toBe(403);
	});
});
