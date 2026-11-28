import {describe, expect, it} from 'vitest';
import {hash} from './__fixtures__/pages.ts';
import {createAmericasImage, createEshopImage, createEuropeImage, createIconImage, findEshopImageHash} from './cdn.ts';

describe('Nintendo image CDNs', () => {
	it.each([
		[`https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg?w=1000`, hash('a')],
		[`https://store-jp.nintendo.com/on/demandware.static/-/x/products/D70010000053335/heroBanner/${hash('B')}.jpg`, hash('b')],
		[`Switch/NCMS/NOE/70010000053337/screenshots/${hash('c')}`, hash('c')],
		[`store/software/switch/70010000053336/${hash('d')}`, hash('d')],
		[hash('e'), hash('e')],
		['https://assets.nintendo.eu/image/private/nnv6s09ipxmll1yeclj7', null],
		[`https://example.com/${hash('f')}0.jpg`, null],
	])('finds the SHA-256 name of an eShop picture in %s', (url, expected) => {
		expect(findEshopImageHash(url)).toBe(expected);
	});

	it('downloads eShop pictures byte for byte and previews them at the widths the CDN serves', () => {
		expect(createEshopImage(hash('a'), {category: 'cover', variant: 'wide'})).toEqual({
			id: `https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg`,
			category: 'cover',
			variant: 'wide',
			previewUrl: `https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg?w=640`,
			previewSrcSet: `https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg?w=640 640w, https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg?w=1000 1000w`,
			largePreviewUrl: `https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg?w=1920`,
			downloadUrl: `https://img-eshop.cdn.nintendo.net/i/${hash('a')}.jpg`,
			sourceName: hash('a'),
		});
	});

	it('reads the console icon out of a Cloudinary fetch URL, at its largest size', () => {
		const icon = createIconImage('https://assets.nintendo.com/image/fetch/q_auto/f_auto/https://atum-img-lp1.cdn.nintendo.net/i/c/B78E3E69ee654241838f5ba896e6d83f_1024');
		expect(icon).toMatchObject({
			category: 'cover',
			variant: 'square',
			downloadUrl: 'https://atum-img-lp1.cdn.nintendo.net/i/c/b78e3e69ee654241838f5ba896e6d83f_1024',
			previewUrl: 'https://atum-img-lp1.cdn.nintendo.net/i/c/b78e3e69ee654241838f5ba896e6d83f_512',
		});
		expect(createIconImage('https://assets.nintendo.com/image/upload/a/b.jpg')).toBeNull();
	});

	it('downloads the original file from the Cloudinary CDN of the Americas', () => {
		const image = createAmericasImage(`/store/software/switch/70010000053336/${hash('1')}`, {category: 'screenshot'});
		expect(image.downloadUrl).toBe(`https://assets.nintendo.com/image/upload/store/software/switch/70010000053336/${hash('1')}`);
		expect(image.previewUrl).toBe(`https://assets.nintendo.com/image/upload/c_limit,w_440/q_auto/f_auto/store/software/switch/70010000053336/${hash('1')}`);
	});

	it('serves named ids of Europe as upload and generated ids as private, at the highest quality', () => {
		expect(createEuropeImage('MNS/NOE/70010000053337/1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE', {category: 'cover'})).toMatchObject({
			id: 'https://assets.nintendo.eu/image/upload/MNS/NOE/70010000053337/1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE',
			downloadUrl: 'https://assets.nintendo.eu/image/upload/q_100/MNS/NOE/70010000053337/1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE',
			sourceName: '1.1_ProductTile_Switch_XenobladeChronicles3_KeyArt_enNOE',
		});
		expect(createEuropeImage('nnv6s09ipxmll1yeclj7', {category: 'cover'})).toMatchObject({
			downloadUrl: 'https://assets.nintendo.eu/image/private/q_100/nnv6s09ipxmll1yeclj7',
			previewUrl: 'https://assets.nintendo.eu/image/private/f_auto,c_limit,w_440,q_auto/nnv6s09ipxmll1yeclj7',
		});
	});
});
