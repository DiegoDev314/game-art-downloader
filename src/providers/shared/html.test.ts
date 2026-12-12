import {describe, expect, it} from 'vitest';
import {
  decodeHtmlEntities,
  extractScriptElements,
  findDocumentTitle,
  findMetaContent,
  isJsonDataScript,
  isJsonLdScript,
  parseJsonScripts,
  unescapeEmbeddedUrls,
} from './html.ts';
import {findJsonLdName} from './jsonLd.ts';
import {stripTitleSuffix} from './titles.ts';

const PAGE = `<!doctype html><html><head>
  <title> Café &amp; Co </title>
  <meta property="og:title" content="Game &quot;X&quot; | Site">
  <meta name='description' content='A game'>
  <script type="application/ld+json">{"@graph":[{"@type":"WebPage","name":"Page"},{"@type":["Thing","VideoGame"],"name":"Game X"}]}</script>
</head><body>
  <script id="data" type="application/json">{"a":1}</script>
  <script type="application/json">{broken</script>
  <script src="app.js" defer></script>
</body></html>`;

describe('html helpers', () => {
	it('lists scripts with their attributes', () => {
		const scripts = extractScriptElements(PAGE);
		expect(scripts).toHaveLength(4);
		expect(scripts[1]?.attributes).toEqual({id: 'data', type: 'application/json'});
		expect(scripts[3]?.attributes).toEqual({src: 'app.js', defer: ''});
	});

	it('parses JSON scripts and skips invalid ones', () => {
		const scripts = extractScriptElements(PAGE);
		expect(parseJsonScripts(scripts.filter(isJsonDataScript))).toEqual([{a: 1}]);
		expect(parseJsonScripts(scripts.filter(isJsonLdScript))).toHaveLength(1);
	});

	it('finds the JSON-LD name inside @graph containers and type lists', () => {
		const documents = parseJsonScripts(extractScriptElements(PAGE).filter(isJsonLdScript));
		expect(findJsonLdName(documents)).toBe('Game X');
		expect(findJsonLdName([{'@type': 'WebPage', name: 'Nope'}])).toBeNull();
	});

	it('reads meta tags by property or name, decoding entities', () => {
		expect(findMetaContent(PAGE, 'og:title')).toBe('Game "X" | Site');
		expect(findMetaContent(PAGE, 'description')).toBe('A game');
		expect(findMetaContent(PAGE, 'og:image')).toBeNull();
	});

	it('reads and normalises the document title', () => {
		expect(findDocumentTitle(PAGE)).toBe('Café & Co');
		expect(findDocumentTitle('<p>no title</p>')).toBeNull();
	});

	it('decodes named and numeric entities', () => {
		expect(decodeHtmlEntities('&lt;b&gt; &#39;x&#39; &#x2F; &eacute;')).toBe("<b> 'x' / &eacute;");
	});

	it('unescapes URLs embedded in JSON or attributes', () => {
		expect(unescapeEmbeddedUrls(String.raw`https:\/\/a.com/b?x=1&amp;y=2`)).toBe('https://a.com/b?x=1&y=2');
	});

	it('strips the site suffix from titles', () => {
		expect(stripTitleSuffix('God of War Ragnarök - PS5 Games | PlayStation (UK)')).toBe('God of War Ragnarök');
		expect(stripTitleSuffix('Xenoblade Chronicles 3 - Nintendo Store')).toBe('Xenoblade Chronicles 3');
		expect(stripTitleSuffix('Persona 3 Reload - Nintendo Official Site')).toBe('Persona 3 Reload');
		expect(stripTitleSuffix(null)).toBeNull();
	});

	it('keeps a dash that is part of the name of the game', () => {
		expect(stripTitleSuffix('Batman - The Telltale Series - PS4 Games | PlayStation (US)')).toBe('Batman - The Telltale Series');
		expect(stripTitleSuffix('Cars 3 - Driven to Win')).toBe('Cars 3 - Driven to Win');
		expect(stripTitleSuffix('Persona 5 - Dancing in Starlight - Juegos de PS4 | PlayStation (España)')).toBe('Persona 5 - Dancing in Starlight');
	});
});
