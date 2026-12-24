import {describe, expect, it, vi} from 'vitest';
import {desktopTexts} from './texts.ts';
import {findUpdate, isNewerVersion} from './updates.ts';

const github = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, {status}));

describe('isNewerVersion', () => {
	it.each([
		['1.0.1', '1.0.0', true],
		['1.10.0', '1.9.9', true],
		['1.0.0', '1.0.0', false],
		['1.9.9', '2.0.0', false],
		['2.0.0-beta.1', '1.0.0', false],
	])('compares %s with %s', (candidate, current, expected) => {
		expect(isNewerVersion(candidate, current)).toBe(expected);
	});
});

describe('findUpdate', () => {
	it('gives the page of a newer release', async () => {
		expect(await findUpdate('1.0.0', github({tag_name: 'v1.1.0'}))).toEqual({
			version: '1.1.0',
			page: 'https://github.com/DiegoDev314/game-art-downloader/releases/tag/v1.1.0',
		});
	});

	it('stays silent without a newer release or when GitHub does not answer', async () => {
		expect(await findUpdate('1.1.0', github({tag_name: 'v1.1.0'}))).toBeNull();
		expect(await findUpdate('1.0.0', github({message: 'Not Found'}, 404))).toBeNull();
		expect(await findUpdate('1.0.0', github(null))).toBeNull();
		expect(await findUpdate('1.0.0', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')))).toBeNull();
	});
});

describe('desktopTexts', () => {
	it('follows the language of the interface, then the system, then English', () => {
		expect(desktopTexts(['es-ES', 'fr-FR']).paste).toBe('Pegar');
		expect(desktopTexts(['', 'fr-CA']).paste).toBe('Coller');
		expect(desktopTexts(['ko-KR']).paste).toBe('Paste');
	});
});
