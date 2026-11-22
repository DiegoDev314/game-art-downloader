import { describe, expect, it } from 'vitest';
import { classifyGmediaAsset, createGmediaImage, gmediaRendition, scanGmediaAssets } from './gmediaCdn.ts';

describe('scanGmediaAssets', () => {
  it('groups the presets requested for each asset', () => {
    const html = `
      <img src="https://gmedia.playstation.com/is/image/SIEPDC/key-art-01?$800px$" alt="">
      <source srcset="https://gmedia.playstation.com/is/image/SIEPDC/key-art-01?$1600px$ 1600w, https://gmedia.playstation.com/is/image/SIEPDC/logo-02$fr?$native--t$ 1x">
      <div data-src="https://gmedia.playstation.com/is/image/SIEPDC/key-art-01"></div>`;
    expect(scanGmediaAssets(html)).toEqual([
      { id: 'key-art-01', presets: new Set(['800px', '1600px']) },
      { id: 'logo-02$fr', presets: new Set(['native--t']) },
    ]);
  });

  it('reads escaped URLs embedded in scripts', () => {
    const html = String.raw`{"src":"https:\/\/gmedia.playstation.com\/is\/image\/SIEPDC\/hero-banner?$1200px$"}`;
    expect(scanGmediaAssets(html).map(({ id }) => id)).toEqual(['hero-banner']);
  });
});

describe('gmediaRendition', () => {
  it('builds preset URLs, with transparency and original format on demand', () => {
    expect(gmediaRendition('a', '400px', { transparent: false })).toBe('https://gmedia.playstation.com/is/image/SIEPDC/a?$400px$');
    expect(gmediaRendition('a', 'native', { transparent: true, originalFormat: true })).toBe(
      'https://gmedia.playstation.com/is/image/SIEPDC/a?$native--t$&bfc=off',
    );
  });
});

describe('classifyGmediaAsset', () => {
  it.each([
    ['game-screenshot-03-en-01jan24', { category: 'screenshot' }],
    ['game-logo-01-en-01jan24', { category: 'logo' }],
    ['game-logo-01$en', { category: 'logo' }],
    ['game-packshot-01', { category: 'cover' }],
    ['game-keyart-01', { category: 'artwork' }],
    ['game-hero-banner-mobile-01', { category: 'artwork', variant: 'mobile' }],
    ['game-merch-bg-01', { category: 'artwork' }],
    ['game-cosmetics-image-block-01', { category: 'other' }],
  ])('classifies %s', (assetId, expected) => {
    expect(classifyGmediaAsset(assetId)).toEqual(expected);
  });
});

describe('createGmediaImage', () => {
  it('ignores favicons served with icon presets only', () => {
    expect(createGmediaImage({ id: 'site-icon', presets: new Set(['icon-32-32--t']) })).toBeNull();
  });

  it.each(['loader-spinner-dark', 'icon-web-swinging', 'ps-logo-favicon', 'playstation-family-logo-01'])(
    'ignores site chrome such as %s',
    (id) => {
      expect(createGmediaImage({ id, presets: new Set(['800px']) })).toBeNull();
    },
  );

  it('builds responsive previews', () => {
    const image = createGmediaImage({ id: 'game-keyart-01', presets: new Set() });
    expect(image?.previewSrcSet).toBe(
      'https://gmedia.playstation.com/is/image/SIEPDC/game-keyart-01?$400px$ 400w, https://gmedia.playstation.com/is/image/SIEPDC/game-keyart-01?$800px$ 800w',
    );
    expect(image?.largePreviewUrl).toBe('https://gmedia.playstation.com/is/image/SIEPDC/game-keyart-01?$1600px$');
  });
});
