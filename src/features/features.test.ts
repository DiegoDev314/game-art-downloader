import { describe, expect, it } from 'vitest';
import { AppError } from '../core/domain/AppError.ts';
import { makeAsset } from '../testing/fakes.ts';
import { estimateAspectRatio, clampAspectRatio } from './gallery/aspectRatio.ts';
import { buildAssetLabels } from './gallery/assetLabels.ts';
import { defaultSelection, selectionReducer } from './gallery/selection.ts';
import { buildSections } from './gallery/sections.ts';
import { DEFAULT_PREFERENCES, PREFERENCES_VERSION, parsePreferences } from './preferences/preferences.ts';
import { buildShareUrl, readSharedPageUrl } from './search/shareLink.ts';
import { sortImagesByGroup } from '../core/domain/ImageAsset.ts';
import { initialSearchState, searchReducer } from './search/searchReducer.ts';

describe('selectionReducer', () => {
  it('toggles single images without mutating the previous state', () => {
    const before = new Set(['a']);
    const after = selectionReducer(before, { type: 'toggle', id: 'b' });
    expect([...after]).toEqual(['a', 'b']);
    expect([...selectionReducer(after, { type: 'toggle', id: 'a' })]).toEqual(['b']);
    expect([...before]).toEqual(['a']);
  });

  it('selects or deselects groups', () => {
    expect([...selectionReducer(new Set(['a']), { type: 'set', ids: ['b', 'c'], selected: true })]).toEqual(['a', 'b', 'c']);
    expect([...selectionReducer(new Set(['a', 'b']), { type: 'set', ids: ['a'], selected: false })]).toEqual(['b']);
  });

  it('preselects everything except uncategorised images, mobile crops and add-on art', () => {
    const assets = [
      makeAsset({ id: 'a', category: 'cover' }),
      makeAsset({ id: 'b', category: 'other' }),
      makeAsset({ id: 'c', category: 'artwork', variant: 'mobile' }),
      makeAsset({ id: 'd', category: 'cover', addOn: { id: 'dlc-1', name: 'Expansion' } }),
    ];
    expect([...defaultSelection(assets)]).toEqual(['a']);
  });
});

describe('buildAssetLabels', () => {
  it('numbers repeated names only', () => {
    const assets = [
      makeAsset({ id: '1', variant: 'portrait', category: 'cover' }),
      makeAsset({ id: '2', category: 'screenshot' }),
      makeAsset({ id: '3', category: 'screenshot' }),
    ];
    const labels = buildAssetLabels(
      assets,
      (asset) => (asset.variant === 'portrait' ? 'Portrait cover' : 'Screenshot'),
      (name, index) => `${name} ${index}`,
    );
    expect([...labels.values()]).toEqual(['Portrait cover', 'Screenshot 1', 'Screenshot 2']);
  });
});

describe('aspect ratios', () => {
  it('estimates ratios from the classification', () => {
    expect(estimateAspectRatio({ category: 'cover', variant: 'portrait' })).toBeCloseTo(2 / 3);
    expect(estimateAspectRatio({ category: 'logo' })).toBe(3);
  });

  it('clamps measured ratios', () => {
    expect(clampAspectRatio(1920, 1080)).toBeCloseTo(16 / 9);
    expect(clampAspectRatio(5000, 100)).toBe(4);
    expect(clampAspectRatio(0, 100)).toBeNull();
  });
});

describe('searchReducer', () => {
  it('moves through the search states', () => {
    const loading = searchReducer(initialSearchState, { type: 'started', host: 'store.playstation.com' });
    expect(loading).toEqual({ status: 'loading', host: 'store.playstation.com' });
    const error = new AppError('noImages');
    expect(searchReducer(loading, { type: 'failed', error })).toEqual({ status: 'error', error });
    expect(searchReducer(loading, { type: 'cancelled' })).toEqual(initialSearchState);
  });

  it('ignores cancellations when nothing is running', () => {
    const error = { status: 'error', error: new AppError('unknown') } as const;
    expect(searchReducer(error, { type: 'cancelled' })).toBe(error);
  });
});

describe('gallery sections', () => {
  const expansion = { id: 'ADD1', name: 'Expansion' };
  const costume = { id: 'ADD2', name: 'Costume' };
  const assets = [
    makeAsset({ id: 'shot', category: 'screenshot' }),
    makeAsset({ id: 'cover', category: 'cover' }),
    makeAsset({ id: 'costume', category: 'cover', addOn: costume }),
    makeAsset({ id: 'expansion', category: 'cover', addOn: expansion }),
    makeAsset({ id: 'copy', category: 'logo' }),
  ];

  it('lists the categories of the game, then one section per add-on, keeping sections that only have copies', () => {
    const copies = new Map([['copy', { keptId: 'cover', reason: 'identical' as const }]]);
    const sections = buildSections(assets, assets.filter(({ id }) => id !== 'copy'), copies);
    expect(sections.map(({ key, assets: visible, copies: hidden }) => [key, visible.map(({ id }) => id), hidden.map(({ id }) => id)])).toEqual([
      ['cover', ['cover'], []],
      ['screenshot', ['shot'], []],
      ['logo', [], ['copy']],
      ['addOn:ADD2', ['costume'], []],
      ['addOn:ADD1', ['expansion'], []],
    ]);
  });

  it('sorts the game before its add-ons and numbers labels per add-on', () => {
    expect(sortImagesByGroup(assets).map(({ id }) => id)).toEqual(['cover', 'shot', 'copy', 'costume', 'expansion']);
    const labels = buildAssetLabels(
      [makeAsset({ id: 'a', category: 'cover' }), makeAsset({ id: 'b', category: 'cover', addOn: expansion }), makeAsset({ id: 'c', category: 'cover', addOn: expansion })],
      () => 'Cover',
      (name, index) => `${name} ${index}`,
    );
    expect([...labels.values()]).toEqual(['Cover', 'Cover 1', 'Cover 2']);
  });
});

describe('progressive search', () => {
  const partial = { providerId: 'p', providerName: 'P', sourceUrl: 'https://a.com/', title: 'Game', assets: [], notices: [], isComplete: false };

  it('shows the partial result, tracks the add-on progress and keeps the images when stopped', () => {
    const loading = searchReducer(initialSearchState, { type: 'started', host: 'a.com' });
    const shown = searchReducer(loading, { type: 'partial', result: partial });
    expect(shown).toEqual({ status: 'success', result: partial, related: null });
    const progressing = searchReducer(shown, { type: 'progress', progress: { done: 2, total: 5 } });
    expect(progressing).toMatchObject({ related: { done: 2, total: 5 } });
    expect(searchReducer(progressing, { type: 'cancelled' })).toEqual({
      status: 'success',
      result: { ...partial, isComplete: true },
      related: null,
    });
    const complete = { ...partial, isComplete: true };
    expect(searchReducer(progressing, { type: 'succeeded', result: complete })).toEqual({ status: 'success', result: complete, related: null });
  });
});

describe('shared links', () => {
  it('reads and builds links that open a search', () => {
    expect(readSharedPageUrl({ search: '?url=https%3A%2F%2Fstore.playstation.com%2Fen-gb%2Fconcept%2F1&lang=fr-FR' })).toBe(
      'https://store.playstation.com/en-gb/concept/1',
    );
    expect(readSharedPageUrl({ search: '?url=%20' })).toBeNull();
    expect(buildShareUrl('https://store.playstation.com/x', 'https://app.example/base/?lang=ja-JP#top')).toBe(
      'https://app.example/base/?lang=ja-JP&url=https%3A%2F%2Fstore.playstation.com%2Fx',
    );
  });
});

describe('preferences', () => {
  it('keeps valid stored values and replaces the rest with defaults', () => {
    expect(parsePreferences({ sortOrder: 'resolution', selectAddOns: true, collapseAddOns: 'yes', extra: 1 })).toEqual({
      ...DEFAULT_PREFERENCES,
      sortOrder: 'resolution',
      selectAddOns: true,
    });
    expect(parsePreferences({ sortOrder: 'random' }).sortOrder).toBe(DEFAULT_PREFERENCES.sortOrder);
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
  });

  it('unfolds every section by default and drops the folding saved by older versions', () => {
    expect(DEFAULT_PREFERENCES.collapseAddOns).toBe(false);
    expect(parsePreferences({ collapseAddOns: true }).collapseAddOns).toBe(false);
    expect(parsePreferences({ collapseAddOns: true, version: PREFERENCES_VERSION }).collapseAddOns).toBe(true);
  });

  it('selects the add-ons when asked', () => {
    const assets = [makeAsset({ id: 'a', category: 'cover' }), makeAsset({ id: 'd', category: 'cover', addOn: { id: 'X', name: 'X' } })];
    expect([...defaultSelection(assets, { includeAddOns: true })]).toEqual(['a', 'd']);
  });
});
