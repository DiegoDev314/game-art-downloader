import { AppError } from '../domain/AppError.ts';

const PROTOCOL_PATTERN = /^[a-z][a-z\d+.-]*:\/\//i;

/**
 * Parses what the user typed or pasted into an `https:` URL.
 *
 * Addresses without protocol (`store.playstation.com/...`) are accepted and `http:` is upgraded.
 * @param input - Raw text from the search box.
 * @throws {AppError} `invalidUrl` when the input is not a web address.
 */
export function parseUserUrl(input: string): URL {
  const trimmed = input.trim();
  if (trimmed === '') throw new AppError('invalidUrl', 'Empty URL');

  const candidate = PROTOCOL_PATTERN.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch (error) {
    throw new AppError('invalidUrl', `Malformed URL: ${trimmed}`, {}, { cause: error });
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new AppError('invalidUrl', `Unsupported protocol: ${url.protocol}`);
  }
  if (!url.hostname.includes('.')) {
    throw new AppError('invalidUrl', `Not a public host name: ${url.hostname}`);
  }
  url.protocol = 'https:';
  return url;
}

/**
 * Removes the query string and the fragment from a URL.
 * @example stripQueryAndHash('https://a.com/b.png?w=10#x') // 'https://a.com/b.png'
 */
export function stripQueryAndHash(url: string): string {
  const index = url.search(/[?#]/);
  return index === -1 ? url : url.slice(0, index);
}

/**
 * Host name of a URL, or `undefined` when it cannot be parsed.
 * @param url - Absolute URL.
 */
export function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

/**
 * Last path segment of a URL without its extension.
 * @example fileNameWithoutExtension('https://a.com/x/photo.final.jpg?w=1') // 'photo.final'
 */
export function fileNameWithoutExtension(url: string): string {
  const path = stripQueryAndHash(url);
  const segment = path.slice(path.lastIndexOf('/') + 1);
  const dot = segment.lastIndexOf('.');
  return dot > 0 ? segment.slice(0, dot) : segment;
}
