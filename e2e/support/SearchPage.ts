import {expect, type Locator, type Page} from '@playwright/test';
import {STEAM_GAME_URL} from './steamStore.ts';

/** Time to find and analyse the 37 images of the game: the browser decodes each one. */
const ANALYSIS_TIMEOUT_MS = 60_000;

/** Selection summary of the Steam game of the fixtures with the default preferences. */
const DEFAULT_SUMMARY = '14 of 23 selected';

/**
 * Page object of the search: the search box of the start page, and the result of a search with
 * its gallery. The tests say what the user does through it; how to find each control lives here.
 * Every test gets one as the `searchPage` fixture (`fixtures.ts`).
 */
export class SearchPage {
	readonly page: Page;
	/** The box where the user pastes the link of a game page. */
	readonly linkInput: Locator;
	/** The button that starts the search. */
	readonly findButton: Locator;

	constructor(page: Page) {
		this.page = page;
		this.linkInput = page.getByLabel('Game page link');
		this.findButton = page.getByRole('button', {name: 'Find images'});
	}

	/** Opens the start page. */
	async open(): Promise<void> {
		await this.page.goto('/');
	}

	/** Opens the start page and searches a link, without waiting for the result. */
	async search(link: string): Promise<void> {
		await this.open();
		await this.linkInput.fill(link);
		await this.findButton.click();
	}

	/**
	 * Searches the Steam page of the fixtures and waits until its images are analysed.
	 * @param summary - Selection summary of the analysed result: other preferences change it.
	 */
	async searchSteamGame(summary?: string): Promise<void> {
		await this.search(STEAM_GAME_URL);
		await this.waitForResults(summary);
	}

	/** Waits until the result of a search is shown and its images are analysed. */
	async waitForResults(summary = DEFAULT_SUMMARY): Promise<void> {
		await expect(this.page.getByRole('heading', {name: 'Cyberpunk 2077', level: 2})).toBeVisible();
		await expect(this.page.getByText(summary)).toBeVisible({timeout: ANALYSIS_TIMEOUT_MS});
		await expect(this.page.getByText(/Checking resolutions/)).toBeHidden({timeout: ANALYSIS_TIMEOUT_MS});
	}

	/** A checkbox of the gallery, by its accessible name (for example `Game 14/14`). */
	checkbox(name: string): Locator {
		return this.page.getByRole('checkbox', {name});
	}

	/**
	 * Clicks a checkbox of the gallery like a user: through its label. The box itself is hidden
	 * under a drawn mark, so it cannot be clicked. The name of a group checkbox shows its count, so
	 * it changes: check the new state with the new name.
	 * @param checkbox - The checkbox, or its accessible name.
	 */
	async toggle(checkbox: Locator | string): Promise<void> {
		const box = typeof checkbox === 'string' ? this.checkbox(checkbox) : checkbox;
		await box.locator('xpath=ancestor::label[1]').click();
	}
}
