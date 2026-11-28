/**
 * Small readers for JSON data of unknown shape, as sites embed it in their pages.
 * They return `undefined` instead of throwing, so a missing field only drops what depends on it.
 */

/** The value as a plain object, or `undefined` for arrays, primitives and `null`. */
export function asRecord(value: unknown): Record<string, unknown> | undefined {
	return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

/** The value as an array, or an empty array when it is not one. */
export function asArray(value: unknown): readonly unknown[] {
	return Array.isArray(value) ? value : [];
}

/** The value as a trimmed, non-empty string, or `undefined`. */
export function asText(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** An identifier written as a string or as a number (e.g. `70010000053337`), as a string. */
export function asIdentifier(value: unknown): string | undefined {
	if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
	return asText(value);
}

/**
 * Reads a nested property, e.g. `readPath(data, 'props', 'pageProps')`.
 * @returns The value, or `undefined` when a step is missing or not an object.
 */
export function readPath(value: unknown, ...keys: readonly string[]): unknown {
	let current = value;
	for (const key of keys) {
		current = asRecord(current)?.[key];
		if (current === undefined) return undefined;
	}
	return current;
}
