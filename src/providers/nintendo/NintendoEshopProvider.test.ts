import {describe, expect, it} from 'vitest';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {AMERICAS_CDN, americasStorePage, ESHOP_CDN, eshopTitlePage, hash} from './__fixtures__/pages.ts';
import {NintendoEshopProvider} from './NintendoEshopProvider.ts';

const PAGE = 'https://ec.nintendo.com/AU/en/titles/70010000053337';

describe('NintendoEshopProvider', () => {
	const provider = new NintendoEshopProvider();

	it.each([PAGE, 'https://ec.nintendo.com/nz/en/titles/70010000053337/'])('handles title pages such as %s', (url) => {
		expect(provider.canHandle(new URL(url))).toBe(true);
	});

	it('does not handle other pages', () => {
		expect(provider.canHandle(new URL('https://ec.nintendo.com/AU/en/search?q=mario'))).toBe(false);
	});

	it('reads the hero banner, the screenshots and the add-ons of the title', async () => {
		const http = new FakeHttpClient({[PAGE]: eshopTitlePage()});
		const result = await provider.extract(new URL(PAGE), {http});

		expect(result.title).toBe('Xenoblade Chronicles 3');
		expect(result.languageSearch?.pageLocale).toBe('en-au');
		expect(result.images.map(({id, category, variant}) => `${category}/${variant ?? '-'} ${id.slice(ESHOP_CDN.length + 1, ESHOP_CDN.length + 2)}`)).toEqual([
			'cover/wide a',
			'screenshot/- b',
			'screenshot/- 2',
			'cover/wide d',
			'cover/wide c',
		]);
		expect(result.images.at(-1)?.addOn).toEqual({
			id: 'dlc:70050000074399',
			name: 'Xenoblade Chronicles 3 – Nintendo Switch 2 Edition Upgrade Pack',
			pageUrl: 'https://ec.nintendo.com/AU/en/titles/70050000074399',
		});
	});

	it('reads the store page that an address of another country redirects to', async () => {
		const page = 'https://ec.nintendo.com/US/en/titles/70010000053336';
		const http = new FakeHttpClient({[page]: americasStorePage()});
		const result = await provider.extract(new URL(page), {http});
		expect(result.title).toBe('Xenoblade Chronicles™ 3');
		expect(result.images[0]?.id).toBe(`${AMERICAS_CDN}/store/software/switch/70010000053336/${hash('1')}`);
	});
});
