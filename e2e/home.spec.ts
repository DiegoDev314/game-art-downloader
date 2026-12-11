import {expect, test} from './support/fixtures.ts';

test.describe('home page', () => {
	test('explains what to paste and lists the supported sites', async ({page}) => {
		await page.goto('/');
		await expect(page.getByRole('heading', {name: 'Get the official art of any game', level: 1})).toBeVisible();
		await expect(page.getByText(/Works with PlayStation Store, .* and Steam\./)).toBeVisible();
		await expect(page.getByRole('heading', {name: 'Your images will appear here'})).toBeVisible();
		await expect(page.getByRole('button', {name: 'Find images'})).toBeDisabled();
	});

	test('fills the search box with an example', async ({page}) => {
		await page.goto('/');
		await page.getByRole('button', {name: 'Try an example'}).click();
		await expect(page.getByLabel('Game page link')).toHaveValue(/^https:\/\//);
	});

	test('refuses an address that is not a link, without any request', async ({page, store}) => {
		await page.goto('/');
		await page.getByLabel('Game page link').fill('not a link');
		await page.getByRole('button', {name: 'Find images'}).click();
		await expect(page.getByText('That isn’t a valid web address.', {exact: false})).toBeVisible();
		expect(store.requests).toEqual([]);
	});

	test('refuses a site that is not supported, without any request', async ({page, store}) => {
		await page.goto('/');
		await page.getByLabel('Game page link').fill('https://example.com/games/1');
		await page.getByRole('button', {name: 'Find images'}).click();
		await expect(page.getByText('example.com isn’t supported.', {exact: false})).toBeVisible();
		expect(store.requests).toEqual([]);
	});
});
