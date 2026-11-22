import { describe, expect, it } from 'vitest';
import { AppError } from '../core/domain/AppError.ts';
import { makeAsset } from '../testing/fakes.ts';
import { estimateAspectRatio, clampAspectRatio } from './gallery/aspectRatio.ts';
import { buildAssetLabels } from './gallery/assetLabels.ts';
import { defaultSelection, selectionReducer } from './gallery/selection.ts';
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
