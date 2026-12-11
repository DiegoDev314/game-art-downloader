import {readFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import {expect, test} from './support/fixtures.ts';
import {searchSteamGame, toggle} from './support/search.ts';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

test.describe('download', () => {
	test.beforeEach(async ({page}) => {
		await searchSteamGame(page);
	});

	test('puts the selected images and the list of links in one ZIP file', async ({page}) => {
		const download = page.waitForEvent('download');
		await page.getByRole('button', {name: 'Download ZIP'}).click();
		const file = await download;
		expect(file.suggestedFilename()).toMatch(/\.zip$/);

		const entries = unzipSync(await readFile(await file.path()));
		const names = Object.keys(entries).filter((name) => !name.endsWith('/'));
		const images = names.filter((name) => name !== 'sources.txt');
		expect(images).toHaveLength(14);
		for (const name of images) expect([...entries[name]!.subarray(0, 4)], name).toEqual(PNG_SIGNATURE);
		const sources = new TextDecoder().decode(entries['sources.txt']);
		expect(sources).toContain('https://shared.akamai.steamstatic.com/');
	});

	test('leaves out the list of links when the user does not want it', async ({page}) => {
		await page.getByRole('checkbox', {name: 'Include a list of links (sources.txt)'}).uncheck();
		const download = page.waitForEvent('download');
		await page.getByRole('button', {name: 'Download ZIP'}).click();
		const entries = unzipSync(await readFile(await (await download).path()));
		expect(Object.keys(entries)).not.toContain('sources.txt');
	});

	test('downloads one image on its own', async ({page}) => {
		const download = page.waitForEvent('download');
		await page.getByRole('button', {name: 'Download: Logo'}).click();
		const file = await download;
		expect(file.suggestedFilename()).toMatch(/\.png$/);
		expect([...(await readFile(await file.path())).subarray(0, 4)]).toEqual(PNG_SIGNATURE);
	});

	test('cannot download when nothing is selected', async ({page}) => {
		await toggle(page.getByRole('checkbox', {name: 'Game 14/14'}));
		await expect(page.getByRole('checkbox', {name: 'Game 0/14'})).not.toBeChecked();
		await expect(page.getByText('No images selected')).toBeVisible();
		await expect(page.getByRole('button', {name: 'Download ZIP'})).toBeDisabled();
	});
});
