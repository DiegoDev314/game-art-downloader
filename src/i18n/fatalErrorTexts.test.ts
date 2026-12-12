import {describe, expect, it} from 'vitest';
import {fatalErrorTexts} from './fatalErrorTexts.ts';
import {SUPPORTED_LOCALE_CODES} from './locales.ts';

describe('fatalErrorTexts', () => {
	it('has every text in every language of the interface', () => {
		for (const code of SUPPORTED_LOCALE_CODES) {
			const texts = fatalErrorTexts([code]);
			expect(Object.values(texts).every((text) => text.trim() !== '')).toBe(true);
		}
	});

	it('takes the first language it has, then the same language of another country', () => {
		expect(fatalErrorTexts(['', 'ko-KR', 'de-AT']).reload).toBe('Seite neu laden');
		expect(fatalErrorTexts(['es-ES', 'en-US']).title).toBe('Algo ha fallado');
	});

	it('falls back to British English', () => {
		expect(fatalErrorTexts([]).title).toBe('Something went wrong');
		expect(fatalErrorTexts(['ko-KR']).title).toBe('Something went wrong');
	});
});
