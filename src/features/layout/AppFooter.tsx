import { useTranslation } from '../../i18n/useTranslation.ts';
import styles from './AppFooter.module.css';

/** Footer with the legal disclaimer. */
export function AppFooter() {
  const { t } = useTranslation();
  return (
    <footer className={styles.footer}>
      <p className={styles.inner}>{t('footer.disclaimer')}</p>
    </footer>
  );
}
