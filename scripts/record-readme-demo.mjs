// Records the frames of the demo of the README with Playwright.
//
// Start the app first (npm run dev), then run:
//   node scripts/record-readme-demo.mjs
//   py scripts/frames-to-webp.py           (needs Python 3 with Pillow)
// The first command searches three pages of Persona 3 Reload (PlayStation Store, Steam and
// Nintendo.com) and saves the frames that Chrome paints, with their times, to
// `test-results/demo-frames`; the second one turns them into `docs/images/demo.webp`. Like the
// screenshots, the demo reads the real stores through the proxy of `npm run dev`.
// The installed Chrome is used; set PW_CHANNEL to another channel and APP_URL to another address.
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from '@playwright/test';

const APP = process.env.APP_URL ?? 'http://localhost:5173/';
const CHANNEL = process.env.PW_CHANNEL ?? 'chrome';
/** Pages of the demo, with the name of the site that the result names. */
const PAGES = [
	{url: 'https://store.playstation.com/en-us/concept/10001555', site: 'PlayStation Store'},
	{url: 'https://store.steampowered.com/app/2161700/Persona_3_Reload/', site: 'Steam'},
	{url: 'https://www.nintendo.com/us/store/products/persona-3-reload-switch-2/', site: 'Nintendo.com'},
];
const out = join(import.meta.dirname, '..', 'test-results', 'demo-frames');
rmSync(out, {recursive: true, force: true});
mkdirSync(out, {recursive: true});

const browser = await chromium.launch(CHANNEL === 'chromium' ? {} : {channel: CHANNEL});
const context = await browser.newContext({
	viewport: {width: 1280, height: 800},
	colorScheme: 'dark',
	locale: 'en-US',
});
// The screencast does not paint the pointer: draw one that follows the mouse.
await context.addInitScript(() => {
	addEventListener('DOMContentLoaded', () => {
		const pointer = document.createElement('div');
		pointer.style.cssText = 'position:fixed;z-index:2147483647;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;'
			+ 'border-radius:50%;background:rgb(255 255 255 / 0.85);box-shadow:0 0 0 2px rgb(0 0 0 / 0.5);pointer-events:none;'
			+ 'transition:transform 120ms;';
		document.body.append(pointer);
		addEventListener('mousemove', ({clientX, clientY}) => {
			pointer.style.left = `${clientX}px`;
			pointer.style.top = `${clientY}px`;
		}, true);
		addEventListener('mousedown', () => (pointer.style.transform = 'scale(0.7)'), true);
		addEventListener('mouseup', () => (pointer.style.transform = ''), true);
	});
});
const page = await context.newPage();
page.setDefaultTimeout(120_000);

const frames = [];
/** Times when the demo waits for the stores: the animation shortens them. */
const waits = [];
const devTools = await context.newCDPSession(page);
devTools.on('Page.screencastFrame', ({data, metadata, sessionId}) => {
	const name = `${String(frames.length).padStart(5, '0')}.jpg`;
	writeFileSync(join(out, name), Buffer.from(data, 'base64'));
	frames.push({name, time: metadata.timestamp});
	devTools.send('Page.screencastFrameAck', {sessionId}).catch(() => {});
});

const main = page.locator('main');
const box = page.getByRole('textbox', {name: 'Game page link'});

let pointer = {x: 0, y: 0};

/** Moves the pointer in a smooth curve, one step per frame (about 60 a second). */
async function moveTo(x, y, milliseconds = 450) {
	const from = pointer;
	const steps = Math.max(1, Math.round(milliseconds / 16));
	for (let step = 1; step <= steps; step += 1) {
		const progress = 1 - (1 - step / steps) ** 3;
		await page.mouse.move(from.x + (x - from.x) * progress, from.y + (y - from.y) * progress);
		await page.waitForTimeout(16);
	}
	pointer = {x, y};
}

/** Moves the pointer to the centre of an element and clicks it. */
async function click(locator) {
	const bounds = await locator.boundingBox();
	await moveTo(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
	await page.waitForTimeout(150);
	await locator.click();
}

/** Scrolls the page smoothly, animated on every frame that the browser paints. */
async function scroll(pixels, milliseconds) {
	await page.evaluate(([distance, duration]) => new Promise((done) => {
		const start = window.scrollY;
		const began = performance.now();
		const step = (now) => {
			const progress = Math.min(1, (now - began) / duration);
			// Ease in and out (cubic).
			const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
			window.scrollTo({top: start + distance * eased, behavior: 'instant'});
			if (progress < 1) requestAnimationFrame(step);
			else done();
		};
		requestAnimationFrame(step);
	}), [pixels, milliseconds]);
}

/** Searches a page, waits for its analysis and scrolls through the result. */
async function search({url, site}, scrollBy) {
	await scroll(-(await page.evaluate(() => window.scrollY)), 600);
	await click(box);
	await box.fill('');
	await page.waitForTimeout(300);
	await box.fill(url); // Pasted.
	await page.waitForTimeout(600);
	await click(page.getByRole('button', {name: 'Find images'}));
	const start = Date.now() / 1000;
	await moveTo(1000, 330, 300);
	await main.getByText(`Found on ${site}`).waitFor();
	await page.waitForFunction(() => document.querySelectorAll('main li img').length > 6);
	await page.waitForTimeout(1000);
	await page.getByText(/Checking resolutions|Looking for/).first().waitFor({state: 'hidden', timeout: 180_000});
	waits.push({start, end: Date.now() / 1000});
	await page.waitForTimeout(800);
	await moveTo(640, 500, 350);
	await scroll(scrollBy, 1500);
	await page.waitForTimeout(1500);
}

try {
	await page.goto(`${APP}?lang=en-US`);
	await box.waitFor();
	await page.mouse.move(900, 120);
	pointer = {x: 900, y: 120};
	await devTools.send('Page.startScreencast', {format: 'jpeg', quality: 92, everyNthFrame: 1});
	await page.waitForTimeout(800);
	await search(PAGES[0], 1300);
	await search(PAGES[1], 1100);
	await search(PAGES[2], 1000);
	await devTools.send('Page.stopScreencast');
	const end = Date.now() / 1000;
	writeFileSync(join(out, 'frames.json'), JSON.stringify({frames, waits, end}, null, '\t'));
	console.log(`saved ${frames.length} frames in ${out}`);
} finally {
	await browser.close();
}
