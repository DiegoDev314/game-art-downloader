import {type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {type IntlConfig, IntlProvider} from 'react-intl';
import {LocaleContext, type LocaleContextValue} from './localeContext.ts';
import {DEFAULT_LOCALE, getLocaleDefinition, type LocaleCode, SUPPORTED_LOCALES} from './locales.ts';
import {detectInitialLocale, localePreference} from './localePreference.ts';
import type {Messages} from './types.ts';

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
 *
 * A catalogue that cannot be loaded is replaced by the default one. When a language switch fails
 * altogether, the language on screen stays. When not even the first catalogue can be loaded, the
 * provider throws the error while it renders, so the error boundary around it shows its page
 * instead of a blank one.
 */
export function I18nProvider({children, initialLocale, fallback = null}: I18nProviderProps) {
	const [locale, setLocaleState] = useState<LocaleCode>(() => initialLocale ?? detectInitialLocale());
	const [catalogue, setCatalogue] = useState<LoadedCatalogue | null>(null);
	const [failure, setFailure] = useState<{readonly error: unknown} | null>(null);
	// Language of the catalogue on screen, read when a switch fails.
	const shownLocale = useRef<LocaleCode | null>(null);

	useEffect(() => {
		let isCurrent = true;
		loadCatalogue(locale).then(
			(loaded) => {
				if (isCurrent) setCatalogue(loaded);
			},
			(error: unknown) => {
				if (!isCurrent) return;
				if (shownLocale.current) {
					console.error(`Could not switch to "${locale}".`, error);
					setLocaleState(shownLocale.current);
				} else {
					setFailure({error});
				}
			},
		);
		return () => {
			isCurrent = false;
		};
	}, [locale]);

	useEffect(() => {
		shownLocale.current = catalogue?.locale ?? null;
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

	if (!catalogue) {
		if (failure) throw failure.error;
		return fallback;
	}

	return (
		<LocaleContext value={contextValue}>
			<IntlProvider locale={catalogue.locale} defaultLocale={DEFAULT_LOCALE} messages={catalogue.messages}
			              onError={reportIntlError}>
				{children}
			</IntlProvider>
		</LocaleContext>
	);
}

/** Loads a catalogue, falling back to the default language if its chunk cannot be fetched. */
async function loadCatalogue(locale: LocaleCode): Promise<LoadedCatalogue> {
	try {
		return {locale, messages: await getLocaleDefinition(locale).load()};
	} catch (error) {
		if (locale === DEFAULT_LOCALE) throw error;
		console.error(`Could not load the "${locale}" catalogue; using ${DEFAULT_LOCALE}.`, error);
		return {locale: DEFAULT_LOCALE, messages: await getLocaleDefinition(DEFAULT_LOCALE).load()};
	}
}

/** Surfaces formatting problems during development without breaking the interface. */
const reportIntlError: NonNullable<IntlConfig['onError']> = (error) => {
	if (import.meta.env.DEV) console.error(error);
};
