import { DEFAULT_LOCALE, SUPPORTED_LOCALE_CODES, type LocaleCode, isSupportedLocale } from './locales.ts';
import { resolveLocale } from './resolveLocale.ts';

const STORAGE_KEY = 'game-art-downloader.locale';
const URL_PARAMETER = 'lang';

/**
 * Remembers the language chosen by the user. Storage can be unavailable (private mode,
 * blocked cookies…), so every access is guarded and failures are ignored.
 */
export const localePreference = {
  /** The stored language, if any and still supported. */
  load(): LocaleCode | null {
    try {
      const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
      return stored && isSupportedLocale(stored) ? stored : null;
    } catch {
      return null;
    }
  },

  /** Stores the language chosen by the user. */
  save(locale: LocaleCode): void {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, locale);
    } catch {
      // Storage unavailable: the choice simply won't be remembered.
    }
  },
};

/**
 * Language to start with, by priority: `?lang=` in the URL (handy to share a link in a given
 * language), the stored choice, the browser languages and finally {@link DEFAULT_LOCALE}.
 */
export function detectInitialLocale(): LocaleCode {
  const fromUrl = new URLSearchParams(globalThis.location?.search ?? '').get(URL_PARAMETER);
  const preferences = [fromUrl, localePreference.load(), ...(globalThis.navigator?.languages ?? [])].filter(
    (tag): tag is string => typeof tag === 'string' && tag !== '',
  );
  return resolveLocale(preferences, SUPPORTED_LOCALE_CODES, DEFAULT_LOCALE);
}
