/**
 * Picks the best supported locale for a list of preferred language tags.
 *
 * An exact match wins (`pt-BR` → `pt-BR`); otherwise the first supported locale of the same
 * language is used (`es-MX` → `es-ES`, `en-AU` → the first English locale listed).
 *
 * @param preferred - Language tags by decreasing preference, e.g. `navigator.languages`.
 * @param supported - Supported tags; their order breaks ties between regional variants.
 * @param fallback - Returned when nothing matches.
 */
export function resolveLocale<T extends string>(preferred: readonly string[], supported: readonly T[], fallback: T): T {
  const normalizedSupported = supported.map((tag) => tag.toLowerCase());

  for (const tag of preferred) {
    const index = normalizedSupported.indexOf(tag.toLowerCase());
    if (index !== -1) return supported[index];
  }
  for (const tag of preferred) {
    const language = languageOf(tag);
    const index = normalizedSupported.findIndex((candidate) => languageOf(candidate) === language);
    if (index !== -1) return supported[index];
  }
  return fallback;
}

/** Primary language subtag of a BCP 47 tag, e.g. `pt` for `pt-BR` (accepts `_` too). */
function languageOf(tag: string): string {
  return tag.toLowerCase().split(/[-_]/)[0] ?? '';
}
