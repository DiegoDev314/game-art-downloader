import {describe, expect, it} from 'vitest';
import {parseSvgAsset} from './svgAsset.tsx';

/** Every icon file, as the app imports it. */
const ICON_FILES = import.meta.glob<string>('./icons/*.svg', {query: '?raw', import: 'default', eager: true});

describe('SVG assets', () => {
	it('turns the attributes of the root element into React props and keeps the content', () => {
		const asset = parseSvgAsset(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" class="x" aria-label="y">\n\t<path d="M1 1"/>\n</svg>\n',
		);
		expect(asset).toEqual({
			attributes: {viewBox: '0 0 24 24', strokeWidth: '2', strokeLinecap: 'round', className: 'x', 'aria-label': 'y'},
			content: '<path d="M1 1"/>',
		});
	});

	it('refuses a file that is not an SVG document', () => {
		expect(() => parseSvgAsset('<html lang="en"></html>')).toThrow('Not an SVG document');
	});

	it('reads every icon of the interface, each one with a view box and a drawing', () => {
		const files = Object.entries(ICON_FILES);
		expect(files.length).toBeGreaterThan(20);
		for (const [file, source] of files) {
			const {attributes, content} = parseSvgAsset(source);
			expect(attributes.viewBox, file).toBeTruthy();
			expect(content, file).toMatch(/^<(?:path|circle|rect)\b/);
		}
	});
});
