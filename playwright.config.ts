import {defineConfig, devices} from '@playwright/test';
import {FAKE_PROXY_URL} from './e2e/support/proxyEndpoint.ts';

/** Port of the development server of the tests: not 5173, so it can run next to `npm run dev`. */
const PORT = 5174;
const CI = Boolean(process.env.CI);

/**
 * End-to-end tests of the interface (folder `e2e/`). They start a development server whose
 * application uses a proxy that does not exist, and answer its requests with a fake of the stores
 * (`e2e/support/fixtures.ts`): they never reach a real store. The unit tests are run by Vitest (`vitest.config.ts`).
 *
 * Set PW_CHANNEL=chrome to use the installed Chrome instead of the Chromium of Playwright.
 */
export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	// Each search draws and decodes dozens of pictures: a few workers keep the tests steady.
	workers: CI ? 2 : 4,
	timeout: 120_000,
	forbidOnly: CI,
	retries: CI ? 2 : 0,
	reporter: CI ? [['github'], ['html', {open: 'never'}]] : [['list'], ['html', {open: 'never'}]],
	use: {
		baseURL: `http://localhost:${PORT}`,
		locale: 'en-GB',
		colorScheme: 'light',
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
	},
	projects: [
		{
			name: 'chromium',
			use: {...devices['Desktop Chrome'], ...(process.env.PW_CHANNEL ? {channel: process.env.PW_CHANNEL} : {})},
		},
	],
	webServer: {
		command: `npm run dev -- --port ${PORT} --strictPort`,
		url: `http://localhost:${PORT}`,
		env: {VITE_PROXY_URL: FAKE_PROXY_URL},
		// Never an open `npm run dev`: its application would use the real proxy.
		reuseExistingServer: false,
		timeout: 60_000,
	},
});
