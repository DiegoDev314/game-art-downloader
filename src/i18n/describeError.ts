import type { AppError } from '../core/domain/AppError.ts';
import type { TranslatableText } from './types.ts';

/**
 * User-facing description of an {@link AppError}.
 * Every error code has a matching `error.<code>` message (checked at compile time).
 */
export function describeError(error: AppError): TranslatableText {
  return {
    id: `error.${error.code}`,
    values: {
      host: error.details.host ?? '',
      status: error.details.status ?? '',
    },
  };
}
