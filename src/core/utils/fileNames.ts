import { stripQueryAndHash } from './url.ts';

const MIME_EXTENSIONS: Readonly<Partial<Record<string, string>>> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
};

const KNOWN_EXTENSIONS: ReadonlySet<string> = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp']);

/** Characters that are invalid in file names on Windows, macOS or Linux, plus control characters. */
// eslint-disable-next-line no-control-regex -- control characters are exactly what we want to strip.
const RESERVED_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;

/** Device names reserved by Windows, which cannot be used as file names. */
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/**
 * File extension matching a MIME type.
 * @param mimeType - Value of a `Content-Type` header or `Blob.type`, parameters allowed.
 * @returns The extension without the dot, or `undefined` when the type is unknown.
 */
export function extensionFromMimeType(mimeType: string): string | undefined {
  const essence = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  return MIME_EXTENSIONS[essence];
}

/**
 * Image extension found at the end of a URL path, ignoring the query string.
 * @example extensionFromUrl('https://a.com/b.JPEG?w=10') // 'jpg'
 */
export function extensionFromUrl(url: string): string | undefined {
  const match = /\.([a-z\d]+)$/i.exec(stripQueryAndHash(url));
  const extension = match?.[1]?.toLowerCase();
  if (!extension || !KNOWN_EXTENSIONS.has(extension)) return undefined;
  return extension === 'jpeg' ? 'jpg' : extension;
}

/**
 * Makes a string safe to use as a file or folder name on every major operating system,
 * while keeping Unicode letters (accents, Cyrillic, Japanese…).
 * @param name - Free text, such as a game title.
 * @param maxLength - Maximum number of characters of the result.
 * @returns A safe name, possibly empty when nothing usable remains.
 */
export function sanitizeFileName(name: string, maxLength = 120): string {
  const cleaned = name
    .normalize('NFC')
    .replace(RESERVED_CHARACTERS, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  const truncated = Array.from(cleaned).slice(0, maxLength).join('').trim();
  return WINDOWS_RESERVED_NAMES.test(truncated) ? `${truncated}_` : truncated;
}
