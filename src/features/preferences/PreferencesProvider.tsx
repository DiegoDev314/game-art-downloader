import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_PREFERENCES, preferencesStore, type UserPreferences } from './preferences.ts';
import { PreferencesContext, type PreferencesContextValue } from './preferencesContext.ts';

/** Props of {@link PreferencesProvider}. */
export interface PreferencesProviderProps {
  readonly children: ReactNode;
  /** Forces the initial preferences (tests, previews). Read from storage when omitted. */
  readonly initialPreferences?: UserPreferences;
}

/** Provides the user preferences and saves every change (when the user wants them remembered). */
export function PreferencesProvider({ children, initialPreferences }: PreferencesProviderProps) {
  const [preferences, setPreferences] = useState<UserPreferences>(() => initialPreferences ?? preferencesStore.load());

  // Saves changes, not the preferences read at start-up (they are already stored, or defaults).
  const initial = useRef(preferences);
  useEffect(() => {
    if (preferences !== initial.current) preferencesStore.save(preferences);
  }, [preferences]);

  const updatePreferences = useCallback((changes: Partial<UserPreferences>) => {
    setPreferences((current) => ({ ...current, ...changes }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences((current) => ({ ...DEFAULT_PREFERENCES, remember: current.remember }));
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({ preferences, updatePreferences, resetPreferences }),
    [preferences, updatePreferences, resetPreferences],
  );
  return <PreferencesContext value={value}>{children}</PreferencesContext>;
}
