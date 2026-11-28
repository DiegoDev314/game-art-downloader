import {describe, expect, it} from 'vitest';
import {FakeHttpClient} from '../../testing/fakes.ts';
import {EUROPE_MEDIA, europeGamePage} from './__fixtures__/pages.ts';
import {classifyEuropeMedia, createEuropeMediaImage, resolveEuropeMediaDownloads, scanEuropeMedia} from './europeMedia.ts';

const SHARE = '10_share_images/games_15/nintendo_switch_4/2x1_NSwitch_XenobladeChronicles3';
const SQUARE = '11_square_images/games_18/nintendo_switch_5/1x1_NSwitch_XenobladeChronicles3';

describe('scanEuropeMedia', () => {
	it('groups the copies of each file and tells whether the original was mentioned', () => {
		const files = scanEuropeMedia(europeGamePage(), `${EUROPE_MEDIA}/${SQUARE}_image500w.jpg`);
		const share = files.find(({path}) => path === `${SHARE}.jpg`);
		expect(share).toEqual({path: `${SHARE}.jpg`, originalUrl: `${EUROPE_MEDIA}/${SHARE}.jpg`, isOriginalMentioned: true, widths: [1280, 1600]});
		expect(files.find(({path}) => path === `${SQUARE}.jpg`)).toMatchObject({isOriginalMentioned: false, widths: [500]});
	});

	it('reads escaped URLs in scripts and ignores animations', () => {
		const paths = scanEuropeMedia(europeGamePage()).map(({path}) => path);
		expect(paths).toContain('08_content_images/games_6/nintendo_switch_7/nswitch_xenobladechronicles3_1/XenobladeChronicles3_FightLive_Agnus_Scr_01.jpg');
		expect(paths.some((path) => path.endsWith('.gif'))).toBe(false);
	});
});

describe('classifyEuropeMedia', () => {
	it.each([
		['11_square_images/games_18/nintendo_switch_5/SQ_NSwitch_SuperMarioOdyssey.jpg', {category: 'cover', variant: 'square'}],
		['10_share_images/games_15/nintendo_switch_4/H2x1_NSwitch_SuperMarioOdyssey.jpg', {category: 'cover', variant: 'wide'}],
		['assets/nintendo_switch_2_games/mariokartworld/16x9_MarioKartWorld.png', {category: 'cover', variant: 'wide'}],
		['assets/nintendo_switch_2_games/donkey_kong_bananza/1x1_NSwitch2_DonkeyKongBananza_Launch.jpg', {category: 'cover', variant: 'square'}],
		['05_packshots/games_13/nintendo_switch_8/PS_NSwitch_SuperMarioOdyssey_PEGI.jpg', {category: 'cover', variant: 'portrait'}],
		['06_screenshots/games_5/nintendo_switch_6/nswitch_x/NSwitch_X_01.jpg', {category: 'screenshot'}],
		['08_content_images/games_6/nintendo_switch_7/x/XenobladeChronicles3_Wanderlust_Affinity_Scr_ES.jpg', {category: 'screenshot'}],
		['08_content_images/games_6/nintendo_switch_21/x/NSwitch2_DonkeyKongBananza_bananzaZebraSCR.png', {category: 'screenshot'}],
		['08_content_images/games_6/nintendo_switch_21/x/NSwitch2_DonkeyKongBananza_outroLogo.webp', {category: 'logo'}],
		['08_content_images/games_6/nintendo_switch_7/x/XenobladeChronicles3_Char_Carousel_Noah.png', {category: 'artwork', variant: 'character'}],
		['08_content_images/games_6/nintendo_switch_21/x/NSwitch2_DonkeyKongBananza_chardk.webp', {category: 'artwork', variant: 'character'}],
		['08_content_images/games_6/nintendo_switch_21/x/NSwitch2_DonkeyKongBananza_travBG.jpg', {category: 'artwork', variant: 'background'}],
		['08_content_images/games_6/nintendo_switch_7/x/XenobladeChronicles3_Intro_SideImg_Mio.png', {category: 'other'}],
	])('classifies %s', (path, expected) => {
		expect(classifyEuropeMedia(path)).toEqual(expected);
	});

	it.each([
		'01_website_elements/icons/favicon.png',
		'10_share_images/portals_3/2x1_SuperMarioHub.jpg',
		'03_teaser_module_1_square/games_3/wiiu_2/TM_WiiU_TheLegendOfZeldaBreathOfTheWild.jpg',
		'06_screenshots/games_5/nintendo_switch_6/x/NSwitch_X_01_TM_Standard.jpg',
		'08_content_images/games_6/nintendo_switch_7/x/XenobladeChronicles3_Separator_Left_Dark.png',
		'08_content_images/games_6/nintendo_switch_7/x/XenobladeChronicles3_Char_Carousel_Thumbs.png',
		'other_22/character_hubs/donkey_kong/1x1_Other_CharactersHub_DonkeyKong.jpg',
	])('skips %s, which is not art of the game', (path) => {
		expect(classifyEuropeMedia(path)).toBeNull();
	});
});

describe('Europe media images', () => {
	const [share, square] = scanEuropeMedia(`${EUROPE_MEDIA}/${SHARE}.jpg ${EUROPE_MEDIA}/${SHARE}_image1280w.jpg`, `${EUROPE_MEDIA}/${SQUARE}_image500w.jpg`);

	it('previews the smallest copy and downloads the original that was mentioned', () => {
		expect(share && createEuropeMediaImage(share, {category: 'cover', variant: 'wide'})).toMatchObject({
			id: `${EUROPE_MEDIA}/${SHARE}.jpg`,
			previewUrl: `${EUROPE_MEDIA}/${SHARE}_image1280w.jpg`,
			downloadUrl: `${EUROPE_MEDIA}/${SHARE}.jpg`,
		});
		// The original of the square was not mentioned: until it is checked, the copy is downloaded.
		expect(square && createEuropeMediaImage(square, {category: 'cover', variant: 'square'}).downloadUrl).toBe(`${EUROPE_MEDIA}/${SQUARE}_image500w.jpg`);
	});

	it('checks the originals that were not mentioned, then the larger copies', async () => {
		const pack = `${EUROPE_MEDIA}/05_packshots/games_13/nintendo_switch_8/PS_NSwitch_X_PEGI`;
		const files = scanEuropeMedia(`${EUROPE_MEDIA}/${SHARE}.jpg`, `${EUROPE_MEDIA}/${SQUARE}_image500w.jpg`, `${pack}_image500w.jpg`);
		const http = new FakeHttpClient({[`${EUROPE_MEDIA}/${SQUARE}.jpg`]: new Blob(), [`${pack}_image950w.jpg`]: new Blob()});

		const downloads = await resolveEuropeMediaDownloads(files, http);

		expect(Object.fromEntries(downloads)).toEqual({
			[`${EUROPE_MEDIA}/${SQUARE}.jpg`]: `${EUROPE_MEDIA}/${SQUARE}.jpg`,
			[`${pack}.jpg`]: `${pack}_image950w.jpg`,
		});
		// The share image is not checked: the page mentioned its original.
		expect(http.requests).toEqual([
			`HEAD ${EUROPE_MEDIA}/${SQUARE}.jpg`,
			`HEAD ${pack}.jpg`,
			`HEAD ${pack}_image1600w.jpg`,
			`HEAD ${pack}_image1280w.jpg`,
			`HEAD ${pack}_image950w.jpg`,
		]);
	});
});
