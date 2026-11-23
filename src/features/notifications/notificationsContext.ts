import {createContext} from 'react';
import type {TranslatableText} from '../../i18n/types.ts';

/** Visual tone of a notification. */
export type NotificationTone = 'success' | 'warning' | 'error';

/** What a feature asks to show. Texts are translated at render time. */
export interface NotificationInput {
	readonly tone: NotificationTone;
	readonly message: TranslatableText;
	/** Optional second line, e.g. the reason of a failure. */
	readonly detail?: TranslatableText;
}

/** A notification on screen. */
export interface Notification extends NotificationInput {
	readonly id: number;
	/** `true` while it fades out, just before it is removed. */
	readonly isLeaving?: boolean;
}

/** API shared by `NotificationsProvider`. */
export interface NotificationsContextValue {
	readonly notifications: readonly Notification[];
	/** Shows a notification; it dismisses itself after a while. */
	readonly notify: (notification: NotificationInput) => void;
	/** Removes a notification immediately. */
	readonly dismiss: (id: number) => void;
}

/** React context holding the {@link NotificationsContextValue}. */
export const NotificationsContext = createContext<NotificationsContextValue | null>(null);
