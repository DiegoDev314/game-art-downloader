import { useContext } from 'react';
import { LocaleContext, type LocaleContextValue } from './localeContext.ts';

/**
 * Current language and the means to change it.
 * @throws {Error} When used outside `I18nProvider`.
 */
export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside <I18nProvider>');
  return value;
}
