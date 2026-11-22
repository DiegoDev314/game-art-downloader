/**
 * Small, dependency-free helpers to read HTML documents.
 *
 * They are regex-based on purpose: providers also run outside the browser (in tests, in
 * `vite.config.ts` and in the Cloudflare Worker), where `DOMParser` is not available.
 * They only look for well-delimited pieces (scripts, meta tags, URLs), never for structure.
 */

/** A `<script>` element: its attributes (lower-cased names) and its raw content. */
export interface ScriptElement {
  readonly attributes: Readonly<Record<string, string>>;
  readonly content: string;
}

const SCRIPT_PATTERN = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const META_PATTERN = /<meta\b([^>]*)>/gi;
const TITLE_PATTERN = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i;
const ATTRIBUTE_PATTERN = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

const NAMED_ENTITIES: Readonly<Partial<Record<string, string>>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/**
 * Lists the `<script>` elements of an HTML document, in document order.
 * @param html - Full HTML document.
 */
export function extractScriptElements(html: string): ScriptElement[] {
  return Array.from(html.matchAll(SCRIPT_PATTERN), ([, attributes = '', content = '']) => ({
    attributes: parseAttributes(attributes),
    content,
  }));
}

/**
 * Parses an attribute list such as ` id="a" type='b' defer`.
 * Names are lower-cased and values are entity-decoded; valueless attributes map to `''`.
 */
export function parseAttributes(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const [, name = '', doubleQuoted, singleQuoted, unquoted] of source.matchAll(ATTRIBUTE_PATTERN)) {
    attributes[name.toLowerCase()] = decodeHtmlEntities(doubleQuoted ?? singleQuoted ?? unquoted ?? '');
  }
  return attributes;
}

/** Tells whether a script holds JSON data (`application/json`). */
export function isJsonDataScript(script: ScriptElement): boolean {
  return script.attributes.type?.toLowerCase() === 'application/json';
}

/** Tells whether a script holds JSON-LD structured data (`application/ld+json`). */
export function isJsonLdScript(script: ScriptElement): boolean {
  return script.attributes.type?.toLowerCase() === 'application/ld+json';
}

/**
 * Parses the content of the given scripts as JSON.
 * Blocks that are not valid JSON are skipped: pages routinely contain unrelated scripts.
 */
export function parseJsonScripts(scripts: readonly ScriptElement[]): unknown[] {
  const documents: unknown[] = [];
  for (const { content } of scripts) {
    try {
      documents.push(JSON.parse(content));
    } catch {
      // Not JSON: ignore it.
    }
  }
  return documents;
}

/**
 * Decodes the HTML entities found in attribute values and text nodes.
 * @example decodeHtmlEntities('Tom &amp; Jerry&#39;s') // "Tom & Jerry's"
 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === '#') {
      const codePoint = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

/**
 * Reads the content of a `<meta property="…">` or `<meta name="…">` tag.
 * @param html - HTML source of the page.
 * @param key - Value of the `property` or `name` attribute, e.g. `og:title`.
 * @returns The decoded content, or `null` when the tag is missing.
 */
export function findMetaContent(html: string, key: string): string | null {
  const wanted = key.toLowerCase();
  for (const [, source = ''] of html.matchAll(META_PATTERN)) {
    const attributes = parseAttributes(source);
    const name = (attributes.property ?? attributes.name ?? '').toLowerCase();
    if (name === wanted && attributes.content) return attributes.content.trim();
  }
  return null;
}

/** Reads the document `<title>`, decoded and trimmed, or `null` when it is missing or empty. */
export function findDocumentTitle(html: string): string | null {
  const title = TITLE_PATTERN.exec(html)?.[1];
  const decoded = title ? decodeHtmlEntities(title).replace(/\s+/g, ' ').trim() : '';
  return decoded || null;
}

/**
 * Turns escaped URLs found inside HTML or JSON (`\/`, `/`, `&amp;`) back into
 * plain URLs, so they can be matched with simple regular expressions.
 */
export function unescapeEmbeddedUrls(text: string): string {
  return text
    .replace(/\\u002f/gi, '/')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&');
}
