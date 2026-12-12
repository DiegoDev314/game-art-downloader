import {test as base, type Route} from '@playwright/test';
import {wavesPng} from './png.ts';
import {SearchPage} from './SearchPage.ts';
import {FAKE_PROXY_URL} from './proxyEndpoint.ts';
import {STEAM_API_ANSWERS, STEAM_LOGOS} from './steamStore.ts';

/** The application reads the proxy from another origin: the answers must allow it. */
const CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*'};

/** Hosts whose files are pictures. */
const IMAGE_HOSTS = /(^|\.)(steamstatic\.com|akamaihd\.net)$/;

/** Size of the files whose name gives none, by the start of the name. */
const SIZES_BY_PREFIX: ReadonlyArray<readonly [string, number, number]> = [
	['header', 460, 215],
	['library_capsule', 300, 450],
	['library_hero', 960, 310],
	['logo', 640, 360],
];

/** Pixel size of a picture of the store, from its file name. Kept small: the tests draw them. */
function imageSize(file: string): [number, number] {
	const scale = file.includes('_2x.') ? 2 : 1;
	const explicit = /(\d{2,4})x(\d{2,4})/.exec(file);
	const [, width, height] = explicit
		? [file, Number(explicit[1]), Number(explicit[2])]
		: SIZES_BY_PREFIX.find(([prefix]) => file.startsWith(prefix)) ?? [file, 800, 450];
	return [width * scale, height * scale];
}

const pictures = new Map<string, Buffer>();

/**
 * The picture of a URL. The sizes of the same art (`_2x`, `.600x338`…) are the same picture at
 * other resolutions, as on the store.
 */
function picture(url: URL): Buffer {
	const file = url.pathname.split('/').at(-1) ?? '';
	const [width, height] = imageSize(file);
	const seed = file.replace('_2x.', '.').replace(/\.\d+x\d+\./, '.');
	const key = `${width}x${height}:${seed}`;
	let png = pictures.get(key);
	if (!png) {
		png = wavesPng(width, height, seed);
		pictures.set(key, png);
	}
	return png;
}

/** A fake of the stores, behind the proxy of the tests. */
export interface MockStore {
	/** URLs that the application asked the proxy for, in order. */
	readonly requests: readonly string[];
	/** URLs that the fake does not know: it answered them with 404. */
	readonly unknown: readonly string[];
	/** Sets the answer of a URL: a text, or an HTTP error status. */
	answer(url: string, answer: string | {status: number}): void;
}

/**
 * Tests of the interface. Nothing leaves the browser: the application uses a proxy that does not
 * exist ({@link FAKE_PROXY_URL}), a fake of the stores answers its requests, and any other request
 * out of the application is aborted. The fake is automatic: every test has it, also the tests that
 * do not read it. `searchPage` is the page object of the search (`SearchPage.ts`).
 */
export const test = base.extend<{store: MockStore; searchPage: SearchPage}>({
	store: [async ({context, baseURL}, use) => {
		const answers = new Map<string, string | {status: number}>(Object.entries(STEAM_API_ANSWERS));
		const requests: string[] = [];
		const unknown: string[] = [];
		const appOrigin = new URL(baseURL!).origin;
		const proxy = new URL(FAKE_PROXY_URL);

		const fulfilTarget = async (route: Route, target: URL) => {
			const answer = answers.get(target.href);
			if (typeof answer === 'string') {
				await route.fulfill({status: 200, headers: CORS, contentType: 'application/json', body: answer});
			} else if (answer) {
				await route.fulfill({status: answer.status, headers: CORS, body: ''});
			} else if (IMAGE_HOSTS.test(target.hostname) && (!target.pathname.includes('/logo') || STEAM_LOGOS.has(target.href))) {
				await route.fulfill({status: 200, headers: CORS, contentType: 'image/png', body: picture(target)});
			} else {
				unknown.push(target.href);
				await route.fulfill({status: 404, headers: CORS, body: 'Not found'});
			}
		};

		await context.route('**/*', async (route) => {
			const url = new URL(route.request().url());
			if (url.origin === proxy.origin && route.request().method() === 'OPTIONS') {
				await route.fulfill({status: 204, headers: CORS});
			} else if (url.origin === proxy.origin && url.pathname === proxy.pathname) {
				const target = new URL(url.searchParams.get('url') ?? '');
				requests.push(target.href);
				await fulfilTarget(route, target);
			} else if (url.origin === appOrigin) {
				await route.fallback();
			} else if (IMAGE_HOSTS.test(url.hostname)) {
				await fulfilTarget(route, url);
			} else {
				await route.abort('blockedbyclient');
			}
		});

		await use({requests, unknown, answer: (url, answer) => void answers.set(url, answer)});
	}, {auto: true}],
	// `provide`, not `use`: the React rules of the linter take a call of `use` for the React hook.
	searchPage: async ({page}, provide) => {
		await provide(new SearchPage(page));
	},
});

export {expect} from '@playwright/test';
