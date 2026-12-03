import {describe, expect, it} from 'vitest';
import {AppError} from '../../core/domain/AppError.ts';
import {FakeHttpClient, makeImage} from '../../testing/fakes.ts';
import {storeConceptUrl} from './addOnImages.ts';
import {CONSOLE_ART_STORES, collectConsoleArt} from './consoleArt.ts';
import {collectRelatedImages} from './relatedImages.ts';

const CDN = 'https://image.api.playstation.com/vulcan/img/rnd/202010/0706';
const CONCEPT_ID = '201190';
const BLOCKED = new AppError('httpStatus', 'Access Denied', {status: 403});

const media = (role: string, file: string) => ({__typename: 'Media', role, type: 'IMAGE', url: `${CDN}/${file}`});

/** Concept page of a Store with the given media. */
function conceptPage(...items: readonly object[]): string {
	const data = {cache: {[`Concept:${CONCEPT_ID}`]: {media: [media('MASTER', 'cover.png'), ...items]}}};
	return `<script type="application/json">${JSON.stringify(data)}</script>`;
}

const fileOf = (url: string) => url.split('/').at(-1);
const concept = (locale: string) => storeConceptUrl(locale, CONCEPT_ID);

describe('collectConsoleArt', () => {
	it('reads nothing when the page already has both layers', async () => {
		const http = new FakeHttpClient();
		const known = [makeImage({id: 'a', category: 'artwork', variant: 'character'}), makeImage({id: 'b', category: 'artwork', variant: 'backgroundLayer'})];
		expect(await collectConsoleArt({conceptId: CONCEPT_ID, pageLocale: 'ja-jp', known}, {http})).toEqual({images: [], blocked: false, absent: []});
		expect(http.requests).toEqual([]);
	});

	it('takes the missing layers from the other Stores, without text and without the cover', async () => {
		// Like Dark Souls III: only the Asian and Korean Stores publish the layers.
		const http = new FakeHttpClient({
			[concept('en-us')]: conceptPage(),
			[concept('en-gb')]: conceptPage(),
			[concept('en-sg')]: conceptPage(media('BACKGROUND_LAYER_ART', 'background.png'), media('HERO_CHARACTER', 'character.png')),
			[concept('ko-kr')]: conceptPage(media('HERO_CHARACTER', 'character.png'), media('HERO_CHARACTER', 'character-kr.png')),
		});
		const {images, blocked} = await collectConsoleArt({conceptId: CONCEPT_ID, pageLocale: 'ja-jp', known: [makeImage({id: 'cover'})]}, {http});

		expect(blocked).toBe(false);
		// In the order of the Stores, each image once; the cover of the other Stores is not taken.
		expect(images.map(({downloadUrl, category, variant, locales}) => [fileOf(downloadUrl), category, variant, locales])).toEqual([
			['background.png', 'artwork', 'backgroundLayer', undefined],
			['character.png', 'artwork', 'character', undefined],
			['character-kr.png', 'artwork', 'character', undefined],
		]);
		// The Store of the page is not read again.
		expect(http.requests).toEqual(['en-us', 'en-gb', 'en-sg', 'ko-kr'].map(concept));
		expect(CONSOLE_ART_STORES).toContain('ja-jp');
	});

	it('looks only for the layer that is missing', async () => {
		const http = new FakeHttpClient({
			[concept('en-gb')]: conceptPage(media('BACKGROUND_LAYER_ART', 'background.png'), media('HERO_CHARACTER', 'character.png')),
		});
		const known = [makeImage({id: `${CDN}/mine.png`, category: 'artwork', variant: 'character'})];
		const {images, absent} = await collectConsoleArt({conceptId: CONCEPT_ID, pageLocale: 'en-us', known}, {http});
		expect(images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['background.png']);
		expect(absent).toEqual([]);
	});

	it('names the layers that no Store has', async () => {
		// Like an old game: only the background layer exists, in one Store.
		const http = new FakeHttpClient({[concept('ko-kr')]: conceptPage(media('BACKGROUND_LAYER_ART', 'background.png'))});
		const {absent} = await collectConsoleArt({conceptId: CONCEPT_ID, pageLocale: 'ja-jp', known: []}, {http});
		expect(absent).toEqual(['character']);
	});

	it('stops when a Store refuses the requests, keeping what arrived', async () => {
		const http = new FakeHttpClient({
			[concept('en-us')]: conceptPage(media('HERO_CHARACTER', 'character.png')),
			[concept('en-gb')]: BLOCKED,
		});
		const outcome = await collectConsoleArt({conceptId: CONCEPT_ID, pageLocale: 'ja-jp', known: []}, {http});
		expect(outcome.blocked).toBe(true);
		expect(outcome.images.map(({downloadUrl}) => fileOf(downloadUrl))).toEqual(['character.png']);
		// The check is not complete, so no layer is known to be absent.
		expect(outcome.absent).toEqual([]);
	});

	it('passes a cancellation on', async () => {
		const controller = new AbortController();
		controller.abort(new AppError('aborted'));
		await expect(
			collectConsoleArt({conceptId: CONCEPT_ID, pageLocale: null, known: []}, {http: new FakeHttpClient(), signal: controller.signal}),
		).rejects.toMatchObject({code: 'aborted'});
	});
});

describe('collectRelatedImages and the console art', () => {
	const pageUrl = new URL(`https://store.playstation.com/ja-jp/concept/${CONCEPT_ID}`);
	const html = conceptPage();
	const base = {title: 'DARK SOULS Ⅲ', images: [makeImage({id: `${CDN}/cover.png`, category: 'cover', variant: 'square'})]};
	const pages = {[concept('en-sg')]: conceptPage(media('HERO_CHARACTER', 'character.png'))};

	it('adds the layers that the page lacks', async () => {
		const related = await collectRelatedImages(html, pageUrl, {http: new FakeHttpClient(pages)}, base);
		expect(related.images.map(({downloadUrl, variant}) => [fileOf(downloadUrl), variant])).toEqual([['character.png', 'character']]);
		expect(related.notices).toEqual([]);
		// The background layer is in no Store: the search in other regions does not expect it.
		expect(related.languageSearch?.expectedImageTypes).not.toContainEqual({category: 'artwork', variant: 'backgroundLayer'});
		expect(related.languageSearch?.expectedImageTypes).toContainEqual({category: 'artwork', variant: 'character'});
	});

	it('keeps expecting the layers when the check did not run', async () => {
		const related = await collectRelatedImages(html, pageUrl, {http: new FakeHttpClient(pages), isArchive: true}, base);
		expect(related.languageSearch?.expectedImageTypes).toContainEqual({category: 'artwork', variant: 'backgroundLayer'});
	});

	it('reads no other Store for a page from the archive', async () => {
		const http = new FakeHttpClient(pages);
		const related = await collectRelatedImages(html, pageUrl, {http, isArchive: true}, base);
		expect(related.images).toEqual([]);
		expect(http.requests.some((url) => url.includes('/concept/'))).toBe(false);
	});

	it('says that the result is incomplete when a Store refuses the requests', async () => {
		const related = await collectRelatedImages(html, pageUrl, {http: new FakeHttpClient({[concept('en-us')]: BLOCKED})}, base);
		expect(related.notices).toEqual([{code: 'storeBlocked'}]);
	});
});
