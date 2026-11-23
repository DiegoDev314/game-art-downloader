/**
 * Identity of a file from its first bytes: two images published under different URLs are the
 * same file when they have the same size and start with the same bytes.
 */

/** Bytes of the start of a file that identify it, together with its size. */
export const IDENTITY_BYTES = 64 * 1024;

/**
 * Identity of a file: its size and a SHA-256 hash of its first {@link IDENTITY_BYTES} bytes.
 * @param bytes - The start of the file, or the whole file when it is smaller.
 * @param size - Size of the whole file in bytes, when the server says it.
 * @returns For example `1677876:5c9b2cb2…` (`?` instead of the size when it is not known), or
 *   `undefined` when this platform cannot compute hashes.
 */
export async function fileIdentity(bytes: Uint8Array, size: number | null): Promise<string | undefined> {
	if (typeof crypto === 'undefined' || !crypto.subtle) return undefined;
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice(0, IDENTITY_BYTES)));
	const hex = [...digest.subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
	return `${size ?? '?'}:${hex}`;
}

/**
 * Size of the whole file that a response belongs to: from `Content-Range` for a partial answer
 * (`bytes 0-131071/1677876`), else from `Content-Length` for a whole answer.
 * @returns The size in bytes, or `null` when the response does not say it.
 */
export function fileSize(response: Pick<Response, 'headers' | 'status'>): number | null {
	const range = /\/(\d+)\s*$/.exec(response.headers.get('content-range') ?? '')?.[1];
	const total = range ?? (response.status === 200 ? response.headers.get('content-length') : null);
	const size = total ? Number(total) : Number.NaN;
	return Number.isSafeInteger(size) && size > 0 ? size : null;
}
