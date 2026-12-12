import {expect, test} from '@playwright/test';
import {LOCAL_PROXY_PATH} from '../src/config/proxyPath.ts';

/**
 * API tests of the CORS proxy that the development server mounts (`proxy/adapters/vitePlugin.ts`).
 * They call it over HTTP with the `request` fixture of Playwright, without a browser. They only
 * check what the proxy refuses on its own, before any request to a site, so nothing leaves the
 * computer. Plain `test` from Playwright: the fake store of `fixtures.ts` drives a browser.
 */
test.describe('local proxy', () => {
	test('asks for the address to read', async ({request}) => {
		const response = await request.get(LOCAL_PROXY_PATH);

		expect(response.status()).toBe(400);
		expect(response.headers()['content-type']).toMatch(/^application\/json/);
		expect(await response.json()).toEqual({error: 'missing_url'});
	});

	test('refuses the sites that no provider reads, and look-alike hosts', async ({request, baseURL}) => {
		const lookAlike = 'https://store.steampowered.com.example.com/app/1091500/';
		for (const url of ['https://example.com/', lookAlike, `${baseURL}/`]) {
			const response = await request.get(LOCAL_PROXY_PATH, {params: {url}});

			expect(response.status(), url).toBe(403);
			expect(await response.json(), url).toEqual({error: 'host_not_allowed'});
		}
	});

	test('only reads: other methods are refused, and other sites get no CORS access', async ({request}) => {
		const response = await request.post(LOCAL_PROXY_PATH, {
			params: {url: 'https://store.steampowered.com/app/1091500/'},
			headers: {origin: 'https://other-site.example'},
		});

		expect(response.status()).toBe(405);
		expect(await response.json()).toEqual({error: 'method_not_allowed'});
		expect(response.headers()['access-control-allow-origin']).toBeUndefined();
	});
});
