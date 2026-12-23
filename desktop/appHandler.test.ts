import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll, beforeAll, describe, expect, it, vi} from 'vitest';
import type {ProxyHandler} from '../proxy/core/createProxyHandler.ts';
import {APP_ORIGIN, contentSecurityPolicy, createAppHandler, isAppUrl, isExternalPage} from './appHandler.ts';

let folder: string;
let root: string;

beforeAll(async () => {
	folder = await mkdtemp(join(tmpdir(), 'desktop-handler-'));
	root = join(folder, 'dist');
	await mkdir(join(root, 'assets'), {recursive: true});
	await writeFile(join(root, 'index.html'), '<script>\nstart()\n</script>');
	await writeFile(join(root, 'assets', 'app.js'), 'app');
	await writeFile(join(root, 'notes.txt'), 'not served');
	await writeFile(join(folder, 'secret.js'), 'outside');
});
afterAll(() => rm(folder, {recursive: true}));

const setup = () => {
	const proxy = vi.fn<ProxyHandler>(async () => new Response('proxied'));
	return {proxy, handler: createAppHandler({root, proxy, acceptLanguage: 'es-ES,en'})};
};

describe('createAppHandler', () => {
	it('serves the interface with its types, and a policy on the page', async () => {
		const {handler} = setup();
		const page = await handler(new Request(`${APP_ORIGIN}/?lang=es-ES`));
		expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8');
		expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
		const script = await handler(new Request(`${APP_ORIGIN}/assets/app.js`));
		expect(script.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
		expect(await script.text()).toBe('app');
	});

	it.each(['/missing.js', '/assets', '/notes.txt', '/..%2Fsecret.js', '/..%5Csecret.js', '/%00.js', '/%E0%A4%A'])('answers 404 for %s', async (path) => {
		const {handler, proxy} = setup();
		expect((await handler(new Request(`${APP_ORIGIN}${path}`))).status).toBe(404);
		expect(proxy).not.toHaveBeenCalled();
	});

	it('refuses other hosts and methods', async () => {
		const {handler} = setup();
		expect((await handler(new Request('app://other/'))).status).toBe(404);
		expect((await handler(new Request(`${APP_ORIGIN}/`, {method: 'POST'}))).status).toBe(405);
	});

	it('sends the proxy requests to the proxy, with a language and their range', async () => {
		const {handler, proxy} = setup();
		const address = `${APP_ORIGIN}/api/proxy?url=https%3A%2F%2Fa.example%2F`;
		expect(await (await handler(new Request(address, {headers: {range: 'bytes=0-9'}}))).text()).toBe('proxied');
		await handler(new Request(address, {headers: {'accept-language': 'ja-JP'}}));
		const [first, second] = proxy.mock.calls.map(([request]) => request);
		expect(first?.url).toBe(address);
		expect(first?.headers.get('range')).toBe('bytes=0-9');
		expect(first?.headers.get('accept-language')).toBe('es-ES,en');
		expect(second?.headers.get('accept-language')).toBe('ja-JP');
	});
});

describe('contentSecurityPolicy', () => {
	it('allows an inline script by the hash that the browser computes, whatever the line ends', () => {
		const policy = contentSecurityPolicy('<script>\nstart()\n</script>');
		expect(policy).toMatch(/script-src 'self' 'sha256-[\w+/]{43}='/);
		expect(contentSecurityPolicy('<script>\r\nstart()\r\n</script>')).toBe(policy);
		expect(contentSecurityPolicy('<script type="module" src="/a.js"></script>')).toContain("script-src 'self';");
	});
});

describe('addresses', () => {
	it('keeps the window in the application and opens only web pages outside', () => {
		expect(isAppUrl(`${APP_ORIGIN}/?url=x`)).toBe(true);
		expect(isAppUrl(`${APP_ORIGIN}.example/`)).toBe(false);
		expect(isAppUrl('https://store.steampowered.com/')).toBe(false);
		expect(isExternalPage('https://store.steampowered.com/app/1')).toBe(true);
		for (const address of ['file:///C:/Windows/notepad.exe', 'ms-settings:', 'http://a.example/', 'nothing']) {
			expect(isExternalPage(address)).toBe(false);
		}
	});
});
