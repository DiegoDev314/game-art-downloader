import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { IntlProvider, type IntlConfig } from 'react-intl';
import { LocaleContext, type LocaleContextValue } from './localeContext.ts';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, getLocaleDefinition, type LocaleCode } from './locales.ts';
import { detectInitialLocale, localePreference } from './localePreference.ts';
import type { Messages } from './types.ts';

/** Props of {@link I18nProvider}. */
export interface I18nProviderProps {
  readonly children: ReactNode;
  /** Forces the initial language (tests, previews). Detected automatically when omitted. */
  readonly initialLocale?: LocaleCode;
  /** Rendered while the first catalogue loads. */
  readonly fallback?: ReactNode;
}

/** A catalogue together with the language it belongs to. */
interface LoadedCatalogue {
  readonly locale: LocaleCode;
  readonly messages: Messages;
}

/**
 * Provides translations (react-intl) and language switching to the app.
 *
 * Catalogues are loaded lazily. When the language changes, the current catalogue stays
 * on screen until the new one is ready, so the interface never flashes untranslated keys.
 */
export function I18nProvider({ children, initialLocale, fallback = null }: I18nProviderProps) {
  const [locale, setLocaleState] = useState<LocaleCode>(() => initialLocale ?? detectInitialLocale());
  const [catalogue, setCatalogue] = useState<LoadedCatalogue | null>(null);

  useEffect(() => {
    let isCurrent = true;
    loadCatalogue(locale).then((loaded) => {
      if (isCurrent) setCatalogue(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, [locale]);

  useEffect(() => {
    if (catalogue) document.documentElement.lang = catalogue.locale;
  }, [catalogue]);

  const setLocale = useCallback((next: LocaleCode) => {
    localePreference.save(next);
    setLocaleState(next);
  }, []);

  const contextValue = useMemo<LocaleContextValue>(
    () => ({
      locale,
      locales: SUPPORTED_LOCALES,
      setLocale,
      isSwitching: catalogue?.locale !== locale,
    }),
    [catalogue, locale, setLocale],
  );

  if (!catalogue) return fallback;

  return (
    <LocaleContext value={contextValue}>
      <IntlProvider locale={catalogue.locale} defaultLocale={DEFAULT_LOCALE} messages={catalogue.messages} onError={reportIntlError}>
        {children}
      </IntlProvider>
    </LocaleContext>
  );
}

/** Loads a catalogue, falling back to the default language if its chunk cannot be fetched. */
async function loadCatalogue(locale: LocaleCode): Promise<LoadedCatalogue> {
  try {
    return { locale, messages: await getLocaleDefinition(locale).load() };
  } catch (error) {
    if (locale === DEFAULT_LOCALE) throw error;
    console.error(`Could not load the "${locale}" catalogue; using ${DEFAULT_LOCALE}.`, error);
    return { locale: DEFAULT_LOCALE, messages: await getLocaleDefinition(DEFAULT_LOCALE).load() };
  }
}

/** Surfaces formatting problems during development without breaking the interface. */
const reportIntlError: NonNullable<IntlConfig['onError']> = (error) => {
  if (import.meta.env.DEV) console.error(error);
};
