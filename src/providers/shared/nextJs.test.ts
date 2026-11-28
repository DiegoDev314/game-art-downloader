import {describe, expect, it} from 'vitest';
import {decodeFlightData, findNextData, readJsonValueAfterKey, readJsonValueAt} from './nextJs.ts';

describe('Next.js page data', () => {
	it('reads the __NEXT_DATA__ document', () => {
		const html = '<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"a":1}}}</script>';
		expect(findNextData(html)).toEqual({props: {pageProps: {a: 1}}});
		expect(findNextData('<script id="__NEXT_DATA__" type="application/json">{broken</script>')).toBeNull();
		expect(findNextData('<p>No data</p>')).toBeNull();
	});

	it('joins the chunks of a React Server Components payload', () => {
		const html = [
			'<script>(self.__next_f=self.__next_f||[]).push([0])</script>',
			`<script>self.__next_f.push([1,${JSON.stringify('1:{"a":"x\\"')}])</script>`,
			`<script>self.__next_f.push([1,${JSON.stringify('y"}\n')}])</script>`,
		].join('');
		expect(decodeFlightData(html)).toBe('1:{"a":"x\\"y"}\n');
	});

	it('parses the object that follows a key, ignoring braces inside strings', () => {
		const payload = '2:["$","$L1",null,{"serverFragment":{"name":"A {b} \\"c\\"","list":[1,{"d":2}]},"other":3}]';
		expect(readJsonValueAfterKey(payload, 'serverFragment')).toEqual({name: 'A {b} "c"', list: [1, {d: 2}]});
		expect(readJsonValueAfterKey(payload, 'missing')).toBeUndefined();
		expect(readJsonValueAt('{"a":', 0)).toBeUndefined();
	});
});
