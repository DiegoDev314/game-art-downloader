import {expect, type Locator, type Page} from '@playwright/test';
import {STEAM_GAME_URL} from './steamStore.ts';

/**
 * Searches the Steam page of the fixtures and waits until its images are analysed.
 * @param summary - Selection summary of the analysed result: other preferences change it.
 */
export async function searchSteamGame(page: Page, summary?: string): Promise<void> {
	await page.goto('/');
	await page.getByLabel('Game page link').fill(STEAM_GAME_URL);
	await page.getByRole('button', {name: 'Find images'}).click();
	await waitForResults(page, summary);
}

/** Time to find and analyse the 37 images of the game: the browser decodes each one. */
const ANALYSIS_TIMEOUT_MS = 60_000;

/** Waits until the result of a search is shown and its images are analysed. */
export async function waitForResults(page: Page, summary = '14 of 23 selected'): Promise<void> {
	await expect(page.getByRole('heading', {name: 'Cyberpunk 2077', level: 2})).toBeVisible();
	await expect(page.getByText(summary)).toBeVisible({timeout: ANALYSIS_TIMEOUT_MS});
	await expect(page.getByText(/Checking resolutions/)).toBeHidden({timeout: ANALYSIS_TIMEOUT_MS});
}

/**
 * Clicks a checkbox of the gallery like a user: through its label. The box itself is hidden under
 * a drawn mark, so it cannot be clicked. The name of a group checkbox shows its count, so it
 * changes: check the new state with the new name.
 */
export async function toggle(checkbox: Locator): Promise<void> {
	await checkbox.locator('xpath=ancestor::label[1]').click();
}
