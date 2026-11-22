import { createContext, useContext } from 'react';
import type { UserPreferences } from './preferences.ts';

/** Preferences shared with the whole app by `PreferencesProvider`. */
export interface PreferencesContextValue {
  readonly preferences: UserPreferences;
  /** Changes some preferences; they are saved at once when the user wants them remembered. */
  readonly updatePreferences: (changes: Partial<UserPreferences>) => void;
  /** Goes back to the default preferences. */
  readonly resetPreferences: () => void;
}

/** React context holding the {@link PreferencesContextValue}. */
export const PreferencesContext = createContext<PreferencesContextValue | null>(null);

/**
 * Current preferences and the means to change them.
 * @throws {Error} When used outside `PreferencesProvider`.
 */
export function usePreferences(): PreferencesContextValue {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences must be used inside <PreferencesProvider>');
  return value;
}
