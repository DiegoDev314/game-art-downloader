import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  NotificationsContext,
  type Notification,
  type NotificationInput,
  type NotificationTone,
  type NotificationsContextValue,
} from './notificationsContext.ts';

/** How long each tone stays on screen, in milliseconds. Errors stay longer so they can be read. */
const DURATIONS: Readonly<Record<NotificationTone, number>> = { success: 5000, warning: 8000, error: 10000 };

/** At most this many notifications are kept; older ones are dropped. */
const MAX_VISIBLE = 4;

/** Keeps the list of notifications and their timers (Observer: the toaster renders them). */
export function NotificationsProvider({ children }: { readonly children: ReactNode }) {
  const [notifications, setNotifications] = useState<readonly Notification[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  }, []);

  const notify = useCallback(
    (input: NotificationInput) => {
      const id = nextId.current;
      nextId.current += 1;
      setNotifications((current) => [...current, { ...input, id }].slice(-MAX_VISIBLE));
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), DURATIONS[input.tone]),
      );
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const value = useMemo<NotificationsContextValue>(() => ({ notifications, notify, dismiss }), [notifications, notify, dismiss]);
  return <NotificationsContext value={value}>{children}</NotificationsContext>;
}
