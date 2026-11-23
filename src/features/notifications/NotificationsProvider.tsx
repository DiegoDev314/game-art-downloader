import {type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
	type Notification,
	type NotificationInput,
	NotificationsContext,
	type NotificationsContextValue,
	type NotificationTone,
} from './notificationsContext.ts';

/** How long each tone stays on screen, in milliseconds. Errors stay longer so they can be read. */
const DURATIONS: Readonly<Record<NotificationTone, number>> = {success: 5000, warning: 8000, error: 10000};

/** At most this many notifications are kept; older ones are dropped. */
const MAX_VISIBLE = 4;

/** Time a dismissed notification takes to fade out: the `--motion-base` duration of `tokens.css`. */
const LEAVE_MS = 240;

/** Keeps the list of notifications and their timers (Observer: the toaster renders them). */
export function NotificationsProvider({children}: { readonly children: ReactNode }) {
	const [notifications, setNotifications] = useState<readonly Notification[]>([]);
	const nextId = useRef(1);
	const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

	// A dismissed notification first fades out (`isLeaving`), then it is removed.
	const dismiss = useCallback((id: number) => {
		clearTimeout(timers.current.get(id));
		setNotifications((current) => current.map((notification) => (notification.id === id ? {...notification, isLeaving: true} : notification)));
		timers.current.set(
			id,
			setTimeout(() => {
				timers.current.delete(id);
				setNotifications((current) => current.filter((notification) => notification.id !== id));
			}, LEAVE_MS),
		);
	}, []);

	const notify = useCallback(
		(input: NotificationInput) => {
			const id = nextId.current;
			nextId.current += 1;
			setNotifications((current) => [...current, {...input, id}].slice(-MAX_VISIBLE));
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

	const value = useMemo<NotificationsContextValue>(() => ({
		notifications,
		notify,
		dismiss
	}), [notifications, notify, dismiss]);
	return <NotificationsContext value={value}>{children}</NotificationsContext>;
}
