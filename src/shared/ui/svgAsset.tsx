import type {SVGProps} from 'react';

/** Props of an icon. Icons are decorative: label the control that contains them. */
export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'dangerouslySetInnerHTML'>;

/** An SVG file split into the attributes of its root element (as React props) and its content. */
export interface SvgAsset {
	readonly attributes: Readonly<Record<string, string>>;
	readonly content: string;
}

const ROOT_PATTERN = /<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i;
const ATTRIBUTE_PATTERN = /([\w:-]+)\s*=\s*"([^"]*)"/g;

/**
 * Reads an SVG file of the project, as imported with `?raw`.
 * @throws {Error} When the text is not an `<svg>` element (a broken asset is a programming error).
 */
export function parseSvgAsset(source: string): SvgAsset {
	const match = ROOT_PATTERN.exec(source.trim());
	if (!match) throw new Error('Not an SVG document');
	const attributes: Record<string, string> = {};
	for (const [, name = '', value = ''] of (match[1] ?? '').matchAll(ATTRIBUTE_PATTERN)) {
		// `xmlns` is implied in HTML; the other names become React props (`stroke-width` → `strokeWidth`).
		if (name !== 'xmlns') attributes[toPropName(name)] = value;
	}
	return {attributes, content: (match[2] ?? '').trim()};
}

/**
 * Makes an icon component from an SVG file. The attributes of the file are the defaults (size,
 * stroke…); the props of the component replace them, e.g. `strokeWidth={3}` or a class name.
 * @param source - Text of the SVG file (`import check from './icons/check.svg?raw'`).
 */
export function createSvgIcon(source: string) {
	const {attributes, content} = parseSvgAsset(source);
	return function SvgIcon(props: IconProps) {
		return <svg aria-hidden="true" focusable="false" {...attributes} {...props} dangerouslySetInnerHTML={{__html: content}}/>;
	};
}

/** React name of an SVG attribute: `stroke-linecap` → `strokeLinecap`, `class` → `className`. */
function toPropName(name: string): string {
	if (name === 'class') return 'className';
	if (name.startsWith('aria-') || name.startsWith('data-')) return name;
	return name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase());
}
