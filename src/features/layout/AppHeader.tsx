import { useTranslation } from '../../i18n/useTranslation.ts';
import { AppMark } from '../../shared/ui/icons.tsx';
import styles from './AppHeader.module.css';
import { LanguageSelect } from './LanguageSelect.tsx';

/** Top bar with the product wordmark and the language picker. */
export function AppHeader() {
  const { t } = useTranslation();
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <a className={styles.brand} href={import.meta.env.BASE_URL}>
          <AppMark />
          <span className={styles.wordmark}>{t('app.name')}</span>
        </a>
        <LanguageSelect />
      </div>
    </header>
  );
}
