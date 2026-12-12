import {expect, test} from './support/fixtures.ts';

test.describe('unexpected errors', () => {
	test('explains the error and offers a reload when the interface cannot start', async ({page}) => {
		// Without the catalogue of the default language, no text of the interface can be shown.
		await page.route('**/src/i18n/messages/**', (route) => route.abort());
		await page.goto('/');

		await expect(page.getByRole('alert')).toContainText('Something went wrong');
		const reload = page.getByRole('button', {name: 'Reload the page'});
		await expect(reload).toBeVisible();

		await page.unroute('**/src/i18n/messages/**');
		await reload.click();
		await expect(page.getByRole('heading', {name: 'Get the official art of any game'})).toBeVisible();
	});
});
