import { describe, expect, it } from 'vitest';
import { resolveLocale } from './resolveLocale.ts';

const SUPPORTED = ['en-GB', 'en-US', 'es-ES', 'pt-BR', 'ru-RU', 'fr-FR', 'ja-JP'] as const;

describe('resolveLocale', () => {
  it.each([
    [['pt-BR'], 'pt-BR'],
    [['EN-us'], 'en-US'],
    [['es-MX', 'en-US'], 'en-US'],
    [['es-MX'], 'es-ES'],
    [['pt-PT'], 'pt-BR'],
    [['en-AU'], 'en-GB'],
    [['fr_CA'], 'fr-FR'],
    [['ja'], 'ja-JP'],
    [['de-DE', 'ru'], 'ru-RU'],
    [['de-DE'], 'en-GB'],
    [[], 'en-GB'],
  ] as const)('%j → %s', (preferred, expected) => {
    expect(resolveLocale(preferred, SUPPORTED, 'en-GB')).toBe(expected);
  });
});
