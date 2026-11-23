/** Machine-readable error codes. The UI maps each one to a translated message (`error.<code>`). */
export const APP_ERROR_CODES = [
	'invalidUrl',
	'unsupportedSite',
	'unsupportedPage',
	'network',
	'httpStatus',
	'invalidContent',
	'noImages',
	'exportFailed',
	'aborted',
	'unknown',
] as const;

/** One of {@link APP_ERROR_CODES}. */
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

/** Extra data used to build a helpful message for the user. */
export interface AppErrorDetails {
	/** HTTP status returned by the remote server or by the proxy. */
	readonly status?: number;
	/** Host name involved in the failure. */
	readonly host?: string;
}

/**
 * Error type shared by the whole application.
 *
 * Domain and infrastructure code throw it with an {@link AppErrorCode}; the presentation
 * layer translates that code. This keeps user-facing text (and its languages) out of the domain.
 */
export class AppError extends Error {
	/** Machine-readable reason of the failure. */
	readonly code: AppErrorCode;
	/** Data used to build the user-facing message. */
	readonly details: AppErrorDetails;

	/**
	 * @param code - Machine-readable reason of the failure.
	 * @param message - Developer-facing description; it is never shown to users.
	 * @param details - Data used to build the user-facing message.
	 * @param options - Standard error options, such as the original `cause`.
	 */
	constructor(code: AppErrorCode, message: string = code, details: AppErrorDetails = {}, options?: ErrorOptions) {
		super(message, options);
		this.name = 'AppError';
		this.code = code;
		this.details = details;
	}

	/**
	 * Normalises any thrown value into an {@link AppError}.
	 * @param error - Value caught in a `catch` block.
	 * @returns The same instance when it already is an `AppError`, otherwise a wrapped one.
	 */
	static from(error: unknown): AppError {
		if (error instanceof AppError) return error;
		if (isAbortError(error)) return new AppError('aborted', 'Operation aborted', {}, {cause: error});
		const message = error instanceof Error ? error.message : String(error);
		return new AppError('unknown', message, {}, {cause: error});
	}
}

/**
 * Tells whether a value represents a cancelled operation (see `AbortController.abort()`).
 * @param error - Value caught in a `catch` block.
 */
export function isAbortError(error: unknown): boolean {
	if (error instanceof AppError) return error.code === 'aborted';
	return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}

/** HTTP statuses with which a site refuses a client: forbidden, or too many requests. */
const BLOCKING_STATUSES: ReadonlySet<number> = new Set([403, 429]);

/**
 * Tells whether a site refused a request because of its source (for example a bot protection
 * that blocks an address after too many requests). Going on would only make it worse.
 * @param error - Value caught in a `catch` block.
 */
export function isBlockedError(error: unknown): boolean {
	return error instanceof AppError && error.code === 'httpStatus' && BLOCKING_STATUSES.has(error.details.status ?? 0);
}
