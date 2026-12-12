import {expect, test} from './support/fixtures.ts';
import {STEAM_GAME_ITEMS_URL, STEAM_GAME_URL} from './support/steamStore.ts';

test.describe('search', () => {
	test('shows the art of a game, sorted in sections, with its DLC', async ({page, store, searchPage}) => {
		await searchPage.searchSteamGame();

		await expect(page.getByText('Found on Steam')).toBeVisible();
		await expect(page.getByText('23 images')).toBeVisible();
		for (const section of ['Covers 8/8', 'Screenshots 3/3', 'Artwork 2/2', 'Logos 1/1']) {
			await expect(page.getByRole('region', {name: section})).toBeVisible();
		}
		// The DLC are found, but not selected until the user asks.
		await expect(page.getByRole('checkbox', {name: 'DLC 0/9'})).not.toBeChecked();
		await expect(page.getByRole('region', {name: 'Cyberpunk 2077: Phantom Liberty DLC 0/4'})).toBeVisible();
		expect(store.requests[0]).toBe(STEAM_GAME_ITEMS_URL);
	});

	test('nothing is searched in other stores or in the archive until the user asks', async ({page, store, searchPage}) => {
		await searchPage.searchSteamGame();
		await expect(page.getByRole('button', {name: 'Pick stores'})).toBeVisible();
		await expect(page.getByRole('button', {name: 'Search older art'})).toBeVisible();
		expect(store.requests.filter((url) => url.includes('web.archive.org'))).toEqual([]);
	});

	test('shows the searched page in the address bar, so a reload repeats the search', async ({page, searchPage}) => {
		await searchPage.searchSteamGame();
		await expect(page).toHaveURL((url) => url.searchParams.get('url') === STEAM_GAME_URL);
		await page.reload();
		await searchPage.waitForResults();
	});

	test('opens a shared link and searches its page at once', async ({page, searchPage}) => {
		await page.goto(`/?url=${encodeURIComponent(STEAM_GAME_URL)}`);
		await searchPage.waitForResults();
		await expect(searchPage.linkInput).toHaveValue(STEAM_GAME_URL);
	});

	test('copies a link to the result', async ({page, context, searchPage}) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await searchPage.searchSteamGame();
		await page.getByRole('button', {name: 'Share link'}).click();
		const copied = new URL(await page.evaluate(() => navigator.clipboard.readText()));
		expect(copied.searchParams.get('url')).toBe(STEAM_GAME_URL);
	});

	test('explains an error of the store', async ({page, store, searchPage}) => {
		store.answer(STEAM_GAME_ITEMS_URL, {status: 500});
		await searchPage.search(STEAM_GAME_URL);
		await expect(page.getByText('Couldn’t load the images')).toBeVisible();
		await expect(page.getByText('The site answered with error 500.', {exact: false})).toBeVisible();
	});
});
