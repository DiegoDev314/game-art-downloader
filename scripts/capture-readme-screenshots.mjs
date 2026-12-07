// Takes the screenshots of the README with headless Chrome, driven through the DevTools protocol.
//
// Start the app first (npm run dev), then run:  node scripts/capture-readme-screenshots.mjs [scene…]
// Scenes: home, results, preview, languages-picker, languages-results, duplicates, older-art
// (default: all). The screenshots go to docs/images: a 1440 × 900 window drawn at 1.25 × its size
// (1800 × 1125 pixels), in the dark theme and in American English. The older-art scene reads the
// Internet Archive, which is slow: it can take several minutes.
// Set CHROME to the path of Chrome or Chromium when it is not in the usual place.
import {spawn} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const CHROME = process.env.CHROME ?? {
	win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
	darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
}[process.platform] ?? 'google-chrome';
const APP = process.env.APP_URL ?? 'http://localhost:5173/';
const PAGE = 'https://store.playstation.com/en-us/concept/10000657'; // HELLDIVERS 2
const PORT = 9333;
/** Pixels per CSS pixel: the layout of a 1440 × 900 window, with sharper text and pictures. */
const SCALE = 1.25;
const out = join(import.meta.dirname, '..', 'docs', 'images');
const only = new Set(process.argv.slice(2));
const profile = mkdtempSync(join(tmpdir(), 'readme-screenshots-'));
mkdirSync(out, {recursive: true});

const chrome = spawn(CHROME, [
	'--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1440,900',
	'--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--lang=en-US', 'about:blank',
], {stdio: 'ignore'});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connect() {
	for (let attempt = 0; attempt < 50; attempt++) {
		try {
			const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
			const page = targets.find((target) => target.type === 'page');
			if (page) return page.webSocketDebuggerUrl;
		} catch {
			// Chrome is still starting.
		}
		await sleep(200);
	}
	throw new Error('Chrome did not start');
}

const socket = new WebSocket(await connect());
await new Promise((resolve) => socket.addEventListener('open', resolve, {once: true}));
let nextId = 1;
const pending = new Map();
socket.addEventListener('message', ({data}) => {
	const message = JSON.parse(data);
	if (message.id && pending.has(message.id)) {
		const {resolve, reject} = pending.get(message.id);
		pending.delete(message.id);
		if (message.error) reject(new Error(message.error.message));
		else resolve(message.result);
	}
});
const send = (method, params = {}) =>
	new Promise((resolve, reject) => {
		const id = nextId++;
		pending.set(id, {resolve, reject});
		socket.send(JSON.stringify({id, method, params}));
	});

/** Runs code in the page and returns its value. */
async function run(expression) {
	const {result, exceptionDetails} = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
	if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
	return result.value;
}

/** Waits until a condition, evaluated in the page, is true. */
async function waitFor(condition, label, timeout = 240_000) {
	const start = Date.now();
	while (Date.now() - start < timeout) {
		if (await run(`Boolean(${condition})`)) return;
		await sleep(500);
	}
	throw new Error(`Timed out: ${label}`);
}

async function capture(name) {
	await sleep(1200); // Animations and lazy images settle.
	const {data} = await send('Page.captureScreenshot', {format: 'webp', quality: 88});
	writeFileSync(join(out, `${name}.webp`), Buffer.from(data, 'base64'));
	console.log('saved', name);
}

const wanted = (scene) => only.size === 0 || only.has(scene);

// Page helpers, defined in the page once it is loaded.
const HELPERS = `
	window.__byText = (selector, text) => [...document.querySelectorAll(selector)].find((element) => element.textContent.trim() === text);
	window.__scrollTo = (element, offset) => window.scrollTo({top: element.getBoundingClientRect().top + window.scrollY - offset, behavior: 'instant'});
	window.__section = (title) => [...document.querySelectorAll('main section')].find((section) => section.querySelector('h3')?.textContent.startsWith(title));
	window.__idle = () => !document.body.textContent.includes('Checking resolutions') && !document.body.textContent.includes('Looking for');
	true`;

try {
	await send('Page.enable');
	await send('Runtime.enable');
	await send('Emulation.setDeviceMetricsOverride', {width: 1440, height: 900, deviceScaleFactor: SCALE, mobile: false});
	await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-color-scheme', value: 'dark'}, {name: 'prefers-reduced-motion', value: 'reduce'}]});

	// 1. Home page.
	await send('Page.navigate', {url: `${APP}?lang=en-US`});
	await waitFor(`document.querySelector('header select')`, 'home');
	await run(HELPERS);
	if (wanted('home')) await capture('home');

	// Scenes 2 to 6 follow one another from one result; the older art starts from a new one.
	if (['results', 'preview', 'languages-picker', 'languages-results', 'duplicates'].some(wanted)) {
		// 2. Results of the Store page, once every image is analysed.
		await send('Page.navigate', {url: `${APP}?lang=en-US&url=${encodeURIComponent(PAGE)}`});
		await waitFor(`document.querySelector('main h2') && document.querySelectorAll('main li img').length > 10`, 'results');
		await run(HELPERS);
		await waitFor(`window.__idle() && document.body.textContent.includes('duplicate')`, 'analysis');
		await run(`window.__scrollTo(document.querySelector('main h2'), 28)`);
		if (wanted('results')) await capture('results');

		// 3. Preview of the first cover.
		if (wanted('preview')) {
			await run(`document.querySelector('button[aria-label^="Enlarge: Widescreen cover 1"]').click()`);
			await waitFor(`document.querySelector('dialog[open] img')?.complete`, 'preview');
			await sleep(1500);
			await capture('preview');
			await run(`document.querySelector('dialog[open] button[aria-label="Close"]').click()`);
			await sleep(600);
		}

		// 4. Store picker with four stores picked.
		await run(`window.__byText('button', 'Pick stores').click()`);
		await sleep(600);
		await run(`['DE-DE', 'JA-JP', 'KO-KR', 'ZH-HANS-HK'].forEach((code) => [...document.querySelectorAll('label')].find((label) => label.textContent.includes(code)).querySelector('input').click())`);
		await run(`window.__scrollTo(document.querySelector('main h2'), 28)`);
		if (wanted('languages-picker')) await capture('languages-picker');

		// 5. Art of the other stores, with the badge of a cover found in several stores unfolded.
		await run(`[...document.querySelectorAll('button')].find((button) => /^Search 4 stores/.test(button.textContent.trim())).click()`);
		await waitFor(`document.body.textContent.match(/new images? found|No new art|stopped answering/)`, 'language search', 400_000);
		await waitFor(`window.__idle()`, 'analysis of the new images', 400_000);
		await sleep(1500);
		await run(`window.__byText('button', 'Hide stores')?.click()`);
		await sleep(800);
		const badge = await run(`(() => {
			const tiles = [...window.__section('Covers').querySelectorAll('li')];
			const tile = tiles.find((li) => /\\+\\d/.test(li.textContent) && li.querySelector('img'));
			if (!tile) {
				// No cover was found in several stores: show the covers of the other stores, with their translated logos.
				const regional = tiles.find((li) => li.textContent.includes('DE-DE'));
				if (regional) window.__scrollTo(regional, 60);
				return null;
			}
			window.__scrollTo(tile, 330);
			const head = [...tile.querySelectorAll('span')].find((span) => /\\+\\d/.test(span.textContent) && span.querySelector('svg'));
			const box = (head ?? tile).getBoundingClientRect();
			return {x: box.left + box.width / 2, y: box.top + box.height / 2};
		})()`);
		if (badge) {
			await sleep(800);
			await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: badge.x, y: badge.y});
		}
		if (wanted('languages-results')) await capture('languages-results');
		await send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 5, y: 5});

		// 6. The copies, shown on request.
		await run(`[...document.querySelectorAll('button')].find((button) => /^Show(Hide)?$/.test(button.textContent.trim())).click()`);
		await sleep(1500);
		await run(`(() => {
			const copy = [...window.__section('Covers').querySelectorAll('li')].find((li) => li.textContent.includes('Duplicate'));
			window.__scrollTo(copy, 230);
		})()`);
		if (wanted('duplicates')) await capture('duplicates');
	}

	// 7. Older art of the store of the link, grouped by date. A new result without other stores, so
	// only the archived copies of one page are read.
	if (wanted('older-art')) {
		await send('Page.navigate', {url: `${APP}?lang=en-US&url=${encodeURIComponent(PAGE)}`});
		await waitFor(`document.querySelector('main h2') && document.querySelectorAll('main li img').length > 10`, 'results again');
		await run(HELPERS);
		await waitFor(`window.__idle()`, 'analysis');
		await run(`window.__byText('button', 'Search older art').click()`);
		await waitFor(
			`/older images? found|No older art found|stopped answering/.test(document.body.textContent) && window.__idle()`,
			'older art',
			1_200_000,
		);
		// The toolbar select of the groups; React reads the value through the native setter.
		await run(`(() => {
			const select = [...document.querySelectorAll('main select')].find((element) => [...element.options].some(({value}) => value === 'language'));
			Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'date');
			select.dispatchEvent(new Event('change', {bubbles: true}));
		})()`);
		await sleep(1500);
		// The first group of older covers, below the art shown now.
		await run(`(() => {
			const headings = [...window.__section('Covers').querySelectorAll('h4')];
			window.__scrollTo(headings.find((heading) => !heading.textContent.startsWith('Current art')) ?? headings[0], 28);
		})()`);
		await capture('older-art');
	}
} finally {
	socket.close();
	chrome.kill();
	await sleep(500);
	rmSync(profile, {recursive: true, force: true});
}
