import { useContext } from 'react';
import { NotificationsContext, type NotificationsContextValue } from './notificationsContext.ts';

/**
 * Shows and dismisses notifications.
 * @throws {Error} When used outside `NotificationsProvider`.
 */
export function useNotifications(): NotificationsContextValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error('useNotifications must be used inside <NotificationsProvider>');
  return value;
}
