import type { MessageId } from './types.ts';

/**
 * Registers the catalogue keys with react-intl, so `formatMessage({ id })` and
 * `<FormattedMessage id>` only accept existing message ids (checked at compile time).
 */
declare global {
  namespace FormatjsIntl {
    interface Message {
      ids: MessageId;
    }
  }
}
