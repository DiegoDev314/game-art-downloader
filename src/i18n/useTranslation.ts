import { useCallback } from 'react';
import { useIntl, type IntlShape } from 'react-intl';
import type { MessageId, MessageValues, TranslatableText } from './types.ts';

/** Translation helpers returned by {@link useTranslation}. */
export interface Translation {
  /**
   * Translates a message of the active catalogue.
   * @param id - Message id; only existing ids compile.
   * @param values - Values for the message placeholders.
   */
  readonly t: (id: MessageId, values?: MessageValues) => string;
  /** Translates a {@link TranslatableText} created elsewhere (e.g. a notification). */
  readonly translate: (text: TranslatableText) => string;
  /** Underlying react-intl object, for number, list or date formatting. */
  readonly intl: IntlShape;
}

/** Typed access to the active translations. */
export function useTranslation(): Translation {
  const intl = useIntl();
  const t = useCallback((id: MessageId, values?: MessageValues) => intl.formatMessage({ id }, values), [intl]);
  const translate = useCallback((text: TranslatableText) => t(text.id, text.values), [t]);
  return { t, translate, intl };
}
