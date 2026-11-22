import { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation.ts';
import { Button } from '../../shared/ui/Button.tsx';
import { AppMark, IconSettings } from '../../shared/ui/icons.tsx';
import { PreferencesDialog } from '../preferences/PreferencesDialog.tsx';
import styles from './AppHeader.module.css';
import { LanguageSelect } from './LanguageSelect.tsx';

/** Top bar with the product wordmark, the preferences and the language picker. */
export function AppHeader() {
  const { t } = useTranslation();
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <a className={styles.brand} href={import.meta.env.BASE_URL}>
          <AppMark />
          <span className={styles.wordmark}>{t('app.name')}</span>
        </a>
        <div className={styles.tools}>
          <Button
            variant="ghost"
            icon={<IconSettings />}
            aria-label={t('preferences.open')}
            title={t('preferences.open')}
            aria-haspopup="dialog"
            onClick={() => setIsPreferencesOpen(true)}
          />
          <LanguageSelect />
        </div>
      </div>
      <PreferencesDialog isOpen={isPreferencesOpen} onClose={() => setIsPreferencesOpen(false)} />
    </header>
  );
}
