import type enGB from './messages/en-GB.ts';

/** Identifier of a translatable message. The British English catalogue is the reference. */
export type MessageId = keyof typeof enGB;

/** A complete catalogue: every locale translates every message. */
export type Messages = Readonly<Record<MessageId, string>>;

/** Values interpolated into a message. Numbers are formatted for the active locale. */
export type MessageValues = Readonly<Record<string, string | number>>;

/**
 * A message that is translated when rendered rather than when created, so it follows
 * language changes (e.g. a notification that is already on screen).
 */
export interface TranslatableText {
  readonly id: MessageId;
  readonly values?: MessageValues;
}
