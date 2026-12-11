import {expect, test} from './support/fixtures.ts';
import {searchSteamGame} from './support/search.ts';

test.describe('theme', () => {
	test('switches to the dark theme and remembers it', async ({page}) => {
		await page.goto('/');
		await page.getByRole('button', {name: 'Switch to the dark theme'}).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect(page.getByRole('button', {name: 'Switch to the light theme'})).toBeVisible();

		await page.reload();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	});
});

test.describe('language', () => {
	test('translates the interface when another language is picked', async ({page}) => {
		await page.goto('/');
		await page.getByRole('combobox', {name: 'Language'}).selectOption({label: 'Español (España)'});
		await expect(page.getByRole('heading', {name: 'Consigue el arte oficial de cualquier juego'})).toBeVisible();
		await expect(page.getByRole('button', {name: 'Buscar imágenes'})).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('lang', 'es-ES');
	});

	test('takes the language of the address', async ({page}) => {
		await page.goto('/?lang=ja-JP');
		await expect(page.getByRole('heading', {name: 'ゲームの公式画像をまとめてダウンロード'})).toBeVisible();
	});
});

test.describe('preferences', () => {
	test('shows the duplicates when the user prefers it, and remembers it', async ({page}) => {
		await page.goto('/');
		await page.getByRole('button', {name: 'Preferences'}).click();
		const dialog = page.getByRole('dialog', {name: 'Preferences'});
		await dialog.getByRole('checkbox', {name: 'Show duplicates'}).check();
		await dialog.getByRole('button', {name: 'Done'}).click();
		await expect(dialog).toBeHidden();

		await searchSteamGame(page, '14 of 37 selected');
		await expect(page.getByText('14 duplicates shown')).toBeVisible();
	});

	test('forgets the preferences when the user does not want them remembered', async ({page}) => {
		await page.goto('/');
		await page.getByRole('button', {name: 'Preferences'}).click();
		const dialog = page.getByRole('dialog', {name: 'Preferences'});
		await dialog.getByRole('checkbox', {name: 'Show duplicates'}).check();
		await dialog.getByRole('checkbox', {name: 'Remember my preferences'}).uncheck();
		await dialog.getByRole('button', {name: 'Done'}).click();

		await page.reload();
		await page.getByRole('button', {name: 'Preferences'}).click();
		await expect(dialog.getByRole('checkbox', {name: 'Show duplicates'})).not.toBeChecked();
	});
});
