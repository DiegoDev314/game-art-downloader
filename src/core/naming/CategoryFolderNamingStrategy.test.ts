import { describe, expect, it } from 'vitest';
import { makeImage } from '../../testing/fakes.ts';
import { CategoryFolderNamingStrategy } from './CategoryFolderNamingStrategy.ts';

describe('CategoryFolderNamingStrategy', () => {
  const naming = new CategoryFolderNamingStrategy();

  it('numbers images per category and variant', () => {
    const assets = naming.assignStems([
      makeImage({ id: 'a', category: 'cover', variant: 'square' }),
      makeImage({ id: 'b', category: 'cover', variant: 'portrait' }),
      makeImage({ id: 'c', category: 'cover', variant: 'fourByThree' }),
      makeImage({ id: 'd', category: 'screenshot' }),
      makeImage({ id: 'e', category: 'screenshot' }),
      makeImage({ id: 'f', category: 'artwork', variant: 'backgroundLayer' }),
    ]);
    expect(assets.map(({ fileStem }) => fileStem)).toEqual([
      'cover-square-01',
      'cover-portrait-01',
      'cover-4x3-01',
      'screenshot-01',
      'screenshot-02',
      'artwork-background-layer-01',
    ]);
  });

  it('places images in one folder per category', () => {
    const [asset] = naming.assignStems([makeImage({ id: 'a', category: 'logo' })]);
    expect(asset && naming.archivePath(asset, 'png')).toBe('logos/logo-01.png');
  });

  it('prefixes standalone files with the game title', () => {
    const [asset] = naming.assignStems([makeImage({ id: 'a' })]);
    expect(asset && naming.standaloneFileName(asset, 'jpg', 'God of War: Ragnarök')).toBe('God of War Ragnarök - screenshot-01.jpg');
    expect(asset && naming.standaloneFileName(asset, 'jpg', null)).toBe('screenshot-01.jpg');
  });

  it('names the archive after the game, with a fallback', () => {
    expect(naming.archiveFileName('Marvel’s Spider-Man 2')).toBe('Marvel’s Spider-Man 2.zip');
    expect(naming.archiveFileName(null)).toBe('game-images.zip');
    expect(naming.archiveFileName('???')).toBe('game-images.zip');
  });
});
