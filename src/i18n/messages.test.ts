import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';
import { APP_ERROR_CODES } from '../core/domain/AppError.ts';
import { IMAGE_CATEGORIES, IMAGE_VARIANTS } from '../core/domain/ImageAsset.ts';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './locales.ts';
import type { Messages } from './types.ts';

/** Every catalogue, loaded once. */
const catalogues = await Promise.all(
  SUPPORTED_LOCALES.map(async ({ code, load }) => ({ code, messages: await load() })),
);
const reference = catalogues.find(({ code }) => code === DEFAULT_LOCALE)?.messages as Messages;

/** Names of the arguments used by a parsed message, e.g. `count`, `fileName`. */
function argumentNames(elements: readonly MessageFormatElement[], names = new Set<string>()): Set<string> {
  for (const element of elements) {
    if ('value' in element && typeof element.value === 'string' && element.type !== TYPE.literal) {
      names.add(element.value);
    }
    if ('options' in element) {
      for (const option of Object.values(element.options)) argumentNames(option.value, names);
    }
    if (element.type === TYPE.tag) argumentNames(element.children, names);
  }
  return names;
}

/** Plural elements of a parsed message, with their option keys. */
function pluralOptions(elements: readonly MessageFormatElement[], found: string[][] = []): string[][] {
  for (const element of elements) {
    if (element.type === TYPE.plural) {
      found.push(Object.keys(element.options));
      for (const option of Object.values(element.options)) pluralOptions(option.value, found);
    }
  }
  return found;
}

/** Plural categories that whole numbers can take in a language (e.g. one/few/many in Russian). */
function integerPluralCategories(locale: string): Set<string> {
  const rules = new Intl.PluralRules(locale);
  return new Set(Array.from({ length: 201 }, (_, number) => rules.select(number)));
}

describe.each(catalogues)('$code catalogue', ({ code, messages }) => {
  it('translates exactly the reference keys', () => {
    expect(Object.keys(messages).toSorted()).toEqual(Object.keys(reference).toSorted());
  });

  it.each(Object.keys(reference) as (keyof Messages)[])('%s is valid ICU with the reference placeholders', (id) => {
    const text = messages[id];
    expect(text.trim()).not.toBe('');
    const elements = parse(text);
    expect([...argumentNames(elements)].toSorted()).toEqual([...argumentNames(parse(reference[id]))].toSorted());
  });

  it('uses the plural categories of the language', () => {
    const integers = integerPluralCategories(code);
    const valid = new Set(new Intl.PluralRules(code).resolvedOptions().pluralCategories);
    for (const text of Object.values(messages)) {
      for (const keys of pluralOptions(parse(text))) {
        expect(keys).toContain('other');
        const keywords = keys.filter((key) => !key.startsWith('='));
        for (const keyword of keywords) expect(valid, `"${keyword}" in ${code}: ${text}`).toContain(keyword);
        // Either only `other`, or every category whole numbers can take.
        if (keywords.some((keyword) => keyword !== 'other')) {
          for (const category of integers) if (category !== 'other') expect(keywords, text).toContain(category);
        }
      }
    }
  });
});

describe('catalogue coverage', () => {
  it('has a message for every error code, category and variant', () => {
    const ids = new Set(Object.keys(reference));
    for (const code of APP_ERROR_CODES) expect(ids).toContain(`error.${code}`);
    for (const category of IMAGE_CATEGORIES) {
      expect(ids).toContain(`category.${category}`);
      expect(ids).toContain(`kind.${category}`);
    }
    for (const variant of IMAGE_VARIANTS) expect(ids).toContain(`variant.${variant}`);
  });
});
