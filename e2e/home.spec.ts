import {expect, test} from './support/fixtures.ts';

test.describe('home page', () => {
	test('explains what to paste and lists the supported sites', async ({page, searchPage}) => {
		await searchPage.open();
		await expect(page.getByRole('heading', {name: 'Get the official art of any game', level: 1})).toBeVisible();
		await expect(page.getByText(/Works with PlayStation Store, .* and Steam\./)).toBeVisible();
		await expect(page.getByRole('heading', {name: 'Your images will appear here'})).toBeVisible();
		await expect(searchPage.findButton).toBeDisabled();
	});

	test('fills the search box with an example', async ({page, searchPage}) => {
		await searchPage.open();
		await page.getByRole('button', {name: 'Try an example'}).click();
		await expect(searchPage.linkInput).toHaveValue(/^https:\/\//);
	});

	test('refuses an address that is not a link, without any request', async ({page, store, searchPage}) => {
		await searchPage.search('not a link');
		await expect(page.getByText('That isn’t a valid web address.', {exact: false})).toBeVisible();
		expect(store.requests).toEqual([]);
	});

	test('refuses a site that is not supported, without any request', async ({page, store, searchPage}) => {
		await searchPage.search('https://example.com/games/1');
		await expect(page.getByText('example.com isn’t supported.', {exact: false})).toBeVisible();
		expect(store.requests).toEqual([]);
	});
});
