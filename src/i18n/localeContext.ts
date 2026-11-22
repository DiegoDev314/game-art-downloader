import { createContext } from 'react';
import type { LocaleCode, LocaleDefinition } from './locales.ts';

/** Language state shared with the whole app by `I18nProvider`. */
export interface LocaleContextValue {
  /** Language chosen by the user (displayed as soon as its catalogue is loaded). */
  readonly locale: LocaleCode;
  /** Every language the user can choose from. */
  readonly locales: readonly LocaleDefinition[];
  /** Switches the interface language (the new catalogue is loaded first). */
  readonly setLocale: (locale: LocaleCode) => void;
  /** `true` while the catalogue of a newly chosen language is loading. */
  readonly isSwitching: boolean;
}

/** React context holding the {@link LocaleContextValue}. */
export const LocaleContext = createContext<LocaleContextValue | null>(null);
