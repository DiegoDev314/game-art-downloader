/** Schema.org types that describe a game or a product page. */
const DEFAULT_TYPES: readonly string[] = ['VideoGame', 'Product', 'SoftwareApplication', 'Game'];

/**
 * Finds the `name` of the first JSON-LD entity whose `@type` is one of `types`.
 * Handles top-level arrays and `@graph` containers.
 * @param documents - Parsed `application/ld+json` scripts.
 * @param types - Accepted schema.org types, in no particular order.
 */
export function findJsonLdName(documents: readonly unknown[], types: readonly string[] = DEFAULT_TYPES): string | null {
  const queue: unknown[] = [...documents];
  while (queue.length > 0) {
    const node = queue.shift();
    if (Array.isArray(node)) {
      queue.push(...node);
      continue;
    }
    if (typeof node !== 'object' || node === null) continue;

    const entity = node as Record<string, unknown>;
    if (Array.isArray(entity['@graph'])) queue.push(...entity['@graph']);
    if (hasAcceptedType(entity['@type'], types) && typeof entity.name === 'string' && entity.name.trim() !== '') {
      return entity.name.trim();
    }
  }
  return null;
}

/** Tells whether a JSON-LD `@type` (a string or a list) contains one of the accepted types. */
function hasAcceptedType(type: unknown, accepted: readonly string[]): boolean {
  const values = Array.isArray(type) ? type : [type];
  return values.some((value) => typeof value === 'string' && accepted.includes(value));
}
