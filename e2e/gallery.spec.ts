import {expect, test} from './support/fixtures.ts';
import {searchSteamGame, toggle} from './support/search.ts';

test.describe('gallery', () => {
	test.beforeEach(async ({page}) => {
		await searchSteamGame(page);
	});

	test('selects the images of the ZIP one by one, by section or with the DLC', async ({page}) => {
		const logo = page.getByRole('checkbox', {name: 'Include Logo in the ZIP'});
		await toggle(logo);
		await expect(logo).not.toBeChecked();
		await expect(page.getByText('13 of 23 selected')).toBeVisible();

		await toggle(page.getByRole('checkbox', {name: 'Select all the images of Screenshots'}));
		await expect(page.getByText('10 of 23 selected')).toBeVisible();
		await expect(page.getByRole('checkbox', {name: 'Game 10/14'})).toBeVisible();

		await toggle(page.getByRole('checkbox', {name: 'DLC 0/9'}));
		await expect(page.getByRole('checkbox', {name: 'DLC 9/9'})).toBeChecked();
		await expect(page.getByText('19 of 23 selected')).toBeVisible();
	});

	test('hides the copies of the same picture, and shows them on demand', async ({page}) => {
		await expect(page.getByText('14 duplicates hidden')).toBeVisible();
		await page.getByRole('button', {name: 'Show', exact: true}).click();
		await expect(page.getByText('14 duplicates shown')).toBeVisible();
		await page.getByRole('button', {name: 'Hide', exact: true}).click();
		await expect(page.getByText('14 duplicates hidden')).toBeVisible();
	});

	test('sorts the images of each section', async ({page}) => {
		const covers = page.getByRole('region', {name: 'Covers 8/8'}).getByRole('listitem');
		await page.getByRole('combobox', {name: 'Sort by'}).selectOption({label: 'Resolution (largest first)'});
		await expect(covers.first()).toContainText('1600 × 900');
		await expect(covers.last()).toContainText('462 × 174');
	});

	test('jumps to a section from the index', async ({page}) => {
		const index = page.getByRole('navigation', {name: 'Sections of the result'});
		await index.getByRole('button', {name: 'Cyberpunk 2077 REDmod 0/1'}).click();
		await expect(page.getByRole('region', {name: 'Cyberpunk 2077 REDmod DLC 0/1'})).toBeInViewport();
	});

	test('folds and unfolds a section', async ({page}) => {
		const screenshots = page.getByRole('region', {name: 'Screenshots 3/3'});
		await screenshots.getByRole('button', {name: 'Screenshots'}).click();
		await expect(screenshots.getByRole('button', {name: 'Screenshots'})).toHaveAttribute('aria-expanded', 'false');
		await expect(screenshots.getByRole('listitem')).toHaveCount(0);
		await screenshots.getByRole('button', {name: 'Screenshots'}).click();
		await expect(screenshots.getByRole('listitem')).toHaveCount(3);
	});
});

test.describe('preview', () => {
	test.beforeEach(async ({page}) => {
		await searchSteamGame(page);
		await page.getByRole('button', {name: 'Enlarge: Screenshot 1'}).first().click();
	});

	test('moves between the images and closes', async ({page}) => {
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		const position = dialog.getByText(/^\d+ of \d+$/);
		const first = await position.textContent();
		await dialog.getByRole('button', {name: 'Next'}).click();
		await expect(position).not.toHaveText(first!);
		await dialog.getByRole('button', {name: 'Previous'}).click();
		await expect(position).toHaveText(first!);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});

	test('zooms in and fits the image again', async ({page}) => {
		const dialog = page.getByRole('dialog');
		const fit = dialog.getByRole('button', {name: 'Fit to window'});
		await expect(dialog.getByRole('group', {name: 'Zoom: 100%'})).toBeVisible();
		await expect(fit).toBeDisabled();
		await dialog.getByRole('button', {name: 'Zoom in'}).click();
		await expect(dialog.getByRole('group', {name: 'Zoom: 100%'})).toBeHidden();
		await fit.click();
		await expect(dialog.getByRole('group', {name: 'Zoom: 100%'})).toBeVisible();
		await expect(fit).toBeDisabled();
	});

	test('takes the image out of the ZIP', async ({page}) => {
		await page.getByRole('dialog').getByRole('checkbox', {name: 'Include in ZIP'}).uncheck();
		await page.keyboard.press('Escape');
		await expect(page.getByText('13 of 23 selected')).toBeVisible();
	});
});
