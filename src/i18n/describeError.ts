import {type AppError, isBlockedError} from '../core/domain/AppError.ts';
import type {TranslatableText} from './types.ts';

/**
 * User-facing description of an {@link AppError}.
 * Every error code has a matching `error.<code>` message (checked at compile time). A refusal of
 * the site (HTTP 403 or 429) gets a message of its own: waiting helps, checking the link does not.
 */
export function describeError(error: AppError): TranslatableText {
	return {
		id: isBlockedError(error) ? 'error.blocked' : `error.${error.code}`,
		values: {
			host: error.details.host ?? '',
			status: error.details.status ?? '',
		},
	};
}
