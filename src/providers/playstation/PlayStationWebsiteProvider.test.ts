import {describe, expect, it} from 'vitest';
import {FakeHttpClient} from '../../testing/fakes.ts';
import websiteGameHtml from './__fixtures__/website-game.html?raw';
import {PlayStationWebsiteProvider} from './PlayStationWebsiteProvider.ts';

const PAGE_URL = 'https://www.playstation.com/en-gb/games/god-of-war-ragnarok/';
const GMEDIA = 'https://gmedia.playstation.com/is/image/SIEPDC/';

async function extract() {
	const provider = new PlayStationWebsiteProvider();
	const http = new FakeHttpClient({[PAGE_URL]: websiteGameHtml});
	return provider.extract(new URL(PAGE_URL), {http});
}

describe('PlayStationWebsiteProvider', () => {
	const provider = new PlayStationWebsiteProvider();

	it('handles pages of www.playstation.com and playstation.com', () => {
		expect(provider.canHandle(new URL(PAGE_URL))).toBe(true);
		expect(provider.canHandle(new URL('https://playstation.com/games/god-of-war-ragnarok'))).toBe(true);
		expect(provider.canHandle(new URL('https://store.playstation.com/en-gb/concept/1'))).toBe(false);
	});

	it('prefers the JSON-LD product name as title', async () => {
		expect((await extract()).title).toBe('God of War Ragnarök');
	});

	it('combines Scene7 artwork, Store media and the sharing image', async () => {
		const {images} = await extract();
		const summary = images.map(({
			                            id,
			                            category,
			                            variant
		                            }) => `${id.replace(GMEDIA, 'gmedia:')} ${category}${variant ? `/${variant}` : ''}`);
		expect(summary).toEqual([
			'https://image.api.playstation.com/vulcan/ap/rnd/202503/2016/edition.jpg cover/edition',
			'https://image.api.playstation.com/vulcan/ap/rnd/202207/1117/shot-1.jpg screenshot',
			'gmedia:god-of-war-ragnarok-logo-01-09sep21$en logo',
			'gmedia:god-of-war-raganok-clean-keyart-01-en-10mar22 artwork',
			'gmedia:god-of-war-ragnarok-watermark-screenshot-11-en-08sep21 screenshot',
			'gmedia:god-of-war-dualsense-controller-logo-01-en-15may25 logo',
			'gmedia:creator-stories-atreus-page-banner-mobile-01-en-03jul23 artwork/mobile',
			'gmedia:God-of-War-Cosmetics-Image-Block-01-14mar25 other',
			'gmedia:god-of-war-ragnarok-hub-background-block-desktop-01-en-25oct22 artwork',
			'https://image.api.playstation.com/vulcan/ap/rnd/202503/2016/share.png other',
		]);
	});

	it('ignores favicons, brand logos and third-party images', async () => {
		const ids = (await extract()).images.map(({id}) => id).join('\n');
		expect(ids).not.toContain('favicon');
		expect(ids).not.toContain('playstation-family');
		expect(ids).not.toContain('ytimg');
	});

	it('downloads Scene7 originals in their original format, keeping transparency for logos', async () => {
		const {images} = await extract();
		const byId = (suffix: string) => images.find(({id}) => id.endsWith(suffix));
		expect(byId('screenshot-11-en-08sep21')?.downloadUrl).toBe(
			`${GMEDIA}god-of-war-ragnarok-watermark-screenshot-11-en-08sep21?$native$&bfc=off`,
		);
		expect(byId('logo-01-09sep21$en')?.downloadUrl).toBe(`${GMEDIA}god-of-war-ragnarok-logo-01-09sep21$en?$native--t$&bfc=off`);
		expect(byId('controller-logo-01-en-15may25')?.previewUrl).toBe(
			`${GMEDIA}god-of-war-dualsense-controller-logo-01-en-15may25?$400px--t$`,
		);
	});
});
