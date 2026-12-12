import {describe, expect, it} from 'vitest';
import {makeImage} from '../../testing/fakes.ts';
import {CategoryFolderNamingStrategy} from './CategoryFolderNamingStrategy.ts';

describe('CategoryFolderNamingStrategy', () => {
	const naming = new CategoryFolderNamingStrategy();

	it('numbers images per category and variant', () => {
		const assets = naming.assignStems([
			makeImage({id: 'a', category: 'cover', variant: 'square'}),
			makeImage({id: 'b', category: 'cover', variant: 'portrait'}),
			makeImage({id: 'c', category: 'cover', variant: 'fourByThree'}),
			makeImage({id: 'd', category: 'screenshot'}),
			makeImage({id: 'e', category: 'screenshot'}),
			makeImage({id: 'f', category: 'artwork', variant: 'backgroundLayer'}),
		]);
		expect(assets.map(({fileStem}) => fileStem)).toEqual([
			'cover-square-01',
			'cover-portrait-01',
			'cover-4x3-01',
			'screenshot-01',
			'screenshot-02',
			'artwork-background-layer-01',
		]);
	});

	it('says in the name when an image is seasonal or older art', () => {
		const assets = naming.assignStems([
			makeImage({id: 'a', category: 'cover', variant: 'wide'}),
			makeImage({id: 'b', category: 'cover', variant: 'wide', version: {kind: 'seasonal'}}),
			makeImage({id: 'c', category: 'cover', variant: 'wide', version: {kind: 'pastSeasonal'}}),
			makeImage({id: 'd', category: 'logo', version: {kind: 'archived', date: '2019-06-09T20:59:47.000Z'}}),
			makeImage({id: 'e', category: 'logo', version: {kind: 'archived', date: '2019-12-01T00:00:00.000Z'}}),
			makeImage({id: 'f', category: 'logo', version: {kind: 'archived'}}),
		]);
		expect(assets.map(({fileStem}) => fileStem)).toEqual([
			'cover-wide-01',
			'cover-wide-seasonal-01',
			'cover-wide-seasonal-past-01',
			'logo-archived-2019-01',
			'logo-archived-2019-02',
			'logo-archived-01',
		]);
	});

	it('places images in one folder per category', () => {
		const [asset] = naming.assignStems([makeImage({id: 'a', category: 'logo'})]);
		expect(asset && naming.archiveLayout([asset])(asset, 'png')).toBe('logos/logo-01.png');
	});

	it('prefixes standalone files with the game title', () => {
		const [asset] = naming.assignStems([makeImage({id: 'a'})]);
		expect(asset && naming.standaloneFileName(asset, 'jpg', 'God of War: Ragnarök')).toBe('God of War Ragnarök - screenshot-01.jpg');
		expect(asset && naming.standaloneFileName(asset, 'jpg', null)).toBe('screenshot-01.jpg');
	});

	it('numbers add-on images per add-on and puts each add-on in its own folder', () => {
		const expansion = {id: 'EP-ADD1', name: 'Shadow: Expansion'};
		const costume = {id: 'EP-ADD2', name: 'Costume Pack'};
		const assets = naming.assignStems([
			makeImage({id: 'a', category: 'cover', variant: 'square'}),
			makeImage({id: 'b', category: 'cover', variant: 'square', addOn: expansion}),
			makeImage({id: 'c', category: 'cover', variant: 'square', addOn: costume}),
			makeImage({id: 'd', category: 'screenshot', addOn: expansion}),
		]);
		expect(assets.map(({fileStem}) => fileStem)).toEqual(['cover-square-01', 'cover-square-01', 'cover-square-01', 'screenshot-01']);
		const archivePath = naming.archiveLayout(assets);
		expect(archivePath(assets[0], 'png')).toBe('covers/cover-square-01.png');
		expect(archivePath(assets[1], 'png')).toBe('dlc/Shadow Expansion/cover-square-01.png');
		expect(archivePath(assets[3], 'jpg')).toBe('dlc/Shadow Expansion/screenshot-01.jpg');
		expect(naming.standaloneFileName(assets[2], 'png', 'Game')).toBe('Costume Pack - cover-square-01.png');
	});

	it('gives a folder of its own to each add-on whose name gives the same folder as another one', () => {
		const first = {id: 'dlc:1', name: 'Season Pass'};
		const second = {id: 'dlc:2', name: 'Season Pass'};
		const third = {id: 'dlc:3', name: 'SEASON PASS?'};
		const assets = naming.assignStems([
			makeImage({id: 'a', category: 'cover', variant: 'square', addOn: first}),
			makeImage({id: 'b', category: 'cover', variant: 'square', addOn: second}),
			makeImage({id: 'c', category: 'cover', variant: 'square', addOn: third}),
			makeImage({id: 'd', category: 'screenshot', addOn: second}),
		]);
		const archivePath = naming.archiveLayout(assets);
		expect(assets.map((asset) => archivePath(asset, 'jpg'))).toEqual([
			'dlc/Season Pass/cover-square-01.jpg',
			'dlc/Season Pass (2)/cover-square-01.jpg',
			'dlc/SEASON PASS (3)/cover-square-01.jpg',
			'dlc/Season Pass (2)/screenshot-01.jpg',
		]);
	});

	it('names the archive after the game, with a fallback', () => {
		expect(naming.archiveFileName('Marvel’s Spider-Man 2')).toBe('Marvel’s Spider-Man 2.zip');
		expect(naming.archiveFileName(null)).toBe('game-images.zip');
		expect(naming.archiveFileName('???')).toBe('game-images.zip');
	});
});
