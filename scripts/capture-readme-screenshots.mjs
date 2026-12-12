// Takes the screenshots of the README with Playwright.
//
// Start the app first (npm run dev), then run:  node scripts/capture-readme-screenshots.mjs [scene…]
// Scenes: home, results, preview, languages-picker, languages-results, duplicates, older-art
// (default: all). The screenshots go to docs/images: a 1440 × 900 window drawn at 1.25 × its size
// (1800 × 1125 pixels), in the dark theme and in American English. Unlike the end-to-end tests,
// the scenes read the real stores through the proxy of `npm run dev`; the older-art scene reads the
// Internet Archive, which is slow: it can take several minutes.
// The installed Chrome is used; set PW_CHANNEL to another channel (or to "chromium" for the
// browser of Playwright) and APP_URL to another address of the app.
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from '@playwright/test';

const APP = process.env.APP_URL ?? 'http://localhost:5173/';
const CHANNEL = process.env.PW_CHANNEL ?? 'chrome';
const PAGE = 'https://store.playstation.com/en-us/concept/10000657'; // HELLDIVERS 2
/** Pixels per CSS pixel: the layout of a 1440 × 900 window, with sharper text and pictures. */
const SCALE = 1.25;
const out = join(import.meta.dirname, '..', 'docs', 'images');
const only = new Set(process.argv.slice(2));
const wanted = (scene) => only.size === 0 || only.has(scene);
mkdirSync(out, {recursive: true});

const browser = await chromium.launch(CHANNEL === 'chromium' ? {} : {channel: CHANNEL});
const context = await browser.newContext({
	viewport: {width: 1440, height: 900},
	deviceScaleFactor: SCALE,
	colorScheme: 'dark',
	reducedMotion: 'reduce',
	locale: 'en-US',
});
const page = await context.newPage();
page.setDefaultTimeout(240_000);
// Playwright takes PNG or JPEG screenshots; the README uses WebP, which the DevTools protocol gives.
const devTools = await context.newCDPSession(page);

const main = page.locator('main');
const section = (title) => main.locator('section').filter({has: page.locator('h3', {hasText: new RegExp(`^${title}`)})}).first();

/** Waits until no image is being analysed and no other store is being read. */
async function idle(timeout = 400_000) {
	await page.getByText(/Checking resolutions|Looking for/).first().waitFor({state: 'hidden', timeout});
}

/** Scrolls so that the top of an element is `offset` pixels below the top of the window. */
async function scrollTo(locator, offset) {
	await locator.evaluate((element, gap) => {
		window.scrollTo({top: element.getBoundingClientRect().top + window.scrollY - gap, behavior: 'instant'});
	}, offset);
}

/** Opens the result of the page of the README, once every image is analysed. */
async function openResult() {
	await page.goto(`${APP}?lang=en-US&url=${encodeURIComponent(PAGE)}`);
	await main.getByRole('heading', {level: 2}).waitFor();
	await page.waitForFunction(() => document.querySelectorAll('main li img').length > 10);
	await idle();
	await page.getByText(/duplicates? (hidden|shown)/).first().waitFor();
}

async function capture(name) {
	await page.waitForTimeout(1200); // Lazy images settle.
	const {data} = await devTools.send('Page.captureScreenshot', {format: 'webp', quality: 88});
	writeFileSync(join(out, `${name}.webp`), Buffer.from(data, 'base64'));
	console.log('saved', name);
}

try {
	// 1. Home page.
	await page.goto(`${APP}?lang=en-US`);
	await page.getByRole('combobox', {name: 'Language'}).waitFor();
	if (wanted('home')) await capture('home');

	// Scenes 2 to 6 follow one another from one result; the older art starts from a new one.
	if (['results', 'preview', 'languages-picker', 'languages-results', 'duplicates'].some(wanted)) {
		// 2. Results of the Store page.
		await openResult();
		await scrollTo(main.getByRole('heading', {level: 2}), 28);
		if (wanted('results')) await capture('results');

		// 3. Preview of the first cover.
		if (wanted('preview')) {
			await page.getByRole('button', {name: /^Enlarge: Widescreen cover 1/}).first().click();
			const dialog = page.getByRole('dialog');
			await dialog.locator('img').first().evaluate((image) => image.complete || new Promise((resolve) => image.addEventListener('load', resolve, {once: true})));
			await page.waitForTimeout(1500);
			await capture('preview');
			await dialog.getByRole('button', {name: 'Close'}).click();
			await dialog.waitFor({state: 'hidden'});
		}

		// 4. Store picker with four stores picked.
		await page.getByRole('button', {name: 'Pick stores'}).click();
		for (const code of ['DE-DE', 'JA-JP', 'KO-KR', 'ZH-HANS-HK']) {
			await main.locator('label', {hasText: code}).locator('input').check();
		}
		await scrollTo(main.getByRole('heading', {level: 2}), 28);
		if (wanted('languages-picker')) await capture('languages-picker');

		// 5. Art of the other stores, with the badge of a cover found in several stores unfolded.
		await page.getByRole('button', {name: /^Search 4 stores/}).click();
		await page.getByText(/new images? found|No new art|stopped answering/).first().waitFor({timeout: 400_000});
		await idle();
		await page.waitForTimeout(1500);
		const hide = page.getByRole('button', {name: 'Hide stores'});
		if (await hide.isVisible()) await hide.click();
		await page.waitForTimeout(800);
		const covers = section('Covers').locator('li');
		const shared = covers.filter({hasText: /\+\d/}).filter({has: page.locator('img')}).first();
		if (await shared.count()) {
			await scrollTo(shared, 330);
			await shared.locator('span', {hasText: /\+\d/}).filter({has: page.locator('svg')}).first().hover();
		} else {
			// No cover was found in several stores: show the covers of the other stores, with their translated logos.
			const regional = covers.filter({hasText: 'DE-DE'}).first();
			if (await regional.count()) await scrollTo(regional, 60);
		}
		if (wanted('languages-results')) await capture('languages-results');
		await page.mouse.move(5, 5);

		// 6. The copies, shown on request.
		await page.getByRole('button', {name: 'Show', exact: true}).click();
		await page.waitForTimeout(1500);
		await scrollTo(covers.filter({hasText: 'Duplicate'}).first(), 230);
		if (wanted('duplicates')) await capture('duplicates');
	}

	// 7. Older art of the store of the link, grouped by date. A new result without other stores, so
	// only the archived copies of one page are read.
	if (wanted('older-art')) {
		await openResult();
		await page.getByRole('button', {name: 'Search older art'}).click();
		await page.getByText(/older images? found|No older art found|stopped answering/).first().waitFor({timeout: 1_200_000});
		await idle(1_200_000);
		await page.getByRole('combobox', {name: 'Group by'}).selectOption('date');
		await page.waitForTimeout(1500);
		// The first group of older covers, below the art shown now.
		const headings = section('Covers').locator('h4');
		const older = headings.filter({hasNotText: /^Current art/}).first();
		await scrollTo((await older.count()) ? older : headings.first(), 28);
		await capture('older-art');
	}
} finally {
	await browser.close();
}
