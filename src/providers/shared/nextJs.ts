import {extractScriptElements} from './html.ts';

/**
 * Helpers to read the data that Next.js pages embed for their client code.
 *
 * - Pages of the "pages" router keep it in `<script id="__NEXT_DATA__" type="application/json">`.
 * - Pages of the "app" router stream it as React Server Components data, in calls such as
 *   `self.__next_f.push([1,"…"])`: the string literals joined together form the payload.
 */

/** A `self.__next_f.push([1,"…"])` call; group 1 is the JavaScript string literal. */
const FLIGHT_CHUNK_PATTERN = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;

/**
 * Reads the `__NEXT_DATA__` document of a page.
 * @param html - Full HTML document.
 * @returns The parsed document, or `null` when the page has none or it is not valid JSON.
 */
export function findNextData(html: string): unknown {
	const script = extractScriptElements(html).find(({attributes}) => attributes.id === '__NEXT_DATA__');
	if (!script) return null;
	try {
		return JSON.parse(script.content) as unknown;
	} catch {
		return null;
	}
}

/**
 * Joins the React Server Components payload that a page streams in `self.__next_f` calls.
 * @param html - Full HTML document.
 * @returns The payload text, empty when the page has none.
 */
export function decodeFlightData(html: string): string {
	let payload = '';
	for (const [, literal = '""'] of html.matchAll(FLIGHT_CHUNK_PATTERN)) {
		try {
			payload += JSON.parse(literal) as string;
		} catch {
			// A broken chunk: the rest of the payload may still be readable.
		}
	}
	return payload;
}

/**
 * Parses the JSON object or array that follows a key in a larger text, e.g. the value of
 * `"serverFragment":` inside a React Server Components payload.
 * @param text - Text that contains the key, such as a payload from {@link decodeFlightData}.
 * @param key - Property name, without quotes.
 * @returns The parsed value of the first occurrence that holds a valid object or array, or `undefined`.
 */
export function readJsonValueAfterKey(text: string, key: string): unknown {
	const marker = `"${key}":`;
	for (let index = text.indexOf(marker); index !== -1; index = text.indexOf(marker, index + marker.length)) {
		const value = readJsonValueAt(text, index + marker.length);
		if (value !== undefined) return value;
	}
	return undefined;
}

/**
 * Parses the JSON object or array that starts at a position of a text, stopping at its end.
 * @param text - Any text.
 * @param start - Position of the opening `{` or `[`.
 * @returns The parsed value, or `undefined` when no valid object or array starts there.
 */
export function readJsonValueAt(text: string, start: number): unknown {
	const opening = text[start];
	if (opening !== '{' && opening !== '[') return undefined;
	let depth = 0;
	let inString = false;
	for (let index = start; index < text.length; index += 1) {
		const char = text[index];
		if (inString) {
			if (char === '\\') index += 1;
			else if (char === '"') inString = false;
		} else if (char === '"') {
			inString = true;
		} else if (char === '{' || char === '[') {
			depth += 1;
		} else if (char === '}' || char === ']') {
			depth -= 1;
			if (depth === 0) {
				try {
					return JSON.parse(text.slice(start, index + 1)) as unknown;
				} catch {
					return undefined;
				}
			}
		}
	}
	return undefined;
}
