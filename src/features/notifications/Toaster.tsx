import { useTranslation } from '../../i18n/useTranslation.ts';
import { classNames } from '../../shared/ui/classNames.ts';
import { IconClose } from '../../shared/ui/icons.tsx';
import styles from './Toaster.module.css';
import { useNotifications } from './useNotifications.ts';

/**
 * Renders the notifications in a polite live region. Texts are translated here, at render
 * time, so a notification already on screen follows a language change.
 */
export function Toaster() {
  const { notifications, dismiss } = useNotifications();
  const { t, translate } = useTranslation();

  return (
    <div className={styles.region} aria-live="polite">
      {notifications.map((notification) => (
        <div key={notification.id} className={classNames(styles.toast, styles[notification.tone])}>
          <div className={styles.text}>
            <p className={styles.message}>{translate(notification.message)}</p>
            {notification.detail && <p className={styles.detail}>{translate(notification.detail)}</p>}
          </div>
          <button type="button" className={styles.dismiss} aria-label={t('notify.dismiss')} onClick={() => dismiss(notification.id)}>
            <IconClose width={16} height={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
