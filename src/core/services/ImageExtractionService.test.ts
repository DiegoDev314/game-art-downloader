import { describe, expect, it } from 'vitest';
import { FakeHttpClient, FakeProvider, makeImage } from '../../testing/fakes.ts';
import { AppError } from '../domain/AppError.ts';
import { CategoryFolderNamingStrategy } from '../naming/CategoryFolderNamingStrategy.ts';
import { ImageExtractionService } from './ImageExtractionService.ts';
import { ProviderRegistry } from './ProviderRegistry.ts';

function createService(provider: FakeProvider) {
  return new ImageExtractionService({
    registry: new ProviderRegistry([provider]),
    http: new FakeHttpClient(),
    naming: new CategoryFolderNamingStrategy(),
  });
}

describe('ImageExtractionService', () => {
  it('rejects invalid input', async () => {
    await expect(createService(new FakeProvider()).extract('nope')).rejects.toMatchObject({ code: 'invalidUrl' });
  });

  it('reports unknown sites with their host', async () => {
    await expect(createService(new FakeProvider()).extract('https://unknown.example.org/x')).rejects.toMatchObject({
      code: 'unsupportedSite',
      details: { host: 'unknown.example.org' },
    });
  });

  it('reports unsupported pages of known sites', async () => {
    const provider = new FakeProvider({ handles: (url) => url.pathname.startsWith('/game/') });
    await expect(createService(provider).extract('games.example.com/news')).rejects.toMatchObject({ code: 'unsupportedPage' });
  });

  it('propagates provider errors as AppErrors', async () => {
    const provider = new FakeProvider({
      extract: async () => {
        throw new AppError('httpStatus', 'Not found', { status: 404 });
      },
    });
    await expect(createService(provider).extract('https://games.example.com/game/1')).rejects.toMatchObject({
      code: 'httpStatus',
      details: { status: 404 },
    });
  });

  it('fails when the page has no images', async () => {
    await expect(createService(new FakeProvider()).extract('https://games.example.com/game/1')).rejects.toMatchObject({
      code: 'noImages',
    });
  });

  it('removes duplicates, sorts by category and names the files', async () => {
    const provider = new FakeProvider({
      extract: async () => ({
        title: '  Game X  ',
        images: [
          makeImage({ id: 'shot-1', category: 'screenshot' }),
          makeImage({ id: 'logo', category: 'logo' }),
          makeImage({ id: 'cover', category: 'cover', variant: 'portrait' }),
          makeImage({ id: 'shot-1', category: 'screenshot' }),
          makeImage({ id: 'shot-2', category: 'screenshot' }),
        ],
      }),
    });
    const result = await createService(provider).extract('https://games.example.com/game/1');
    expect(result).toMatchObject({ providerId: 'fake', providerName: 'Fake fake', title: 'Game X' });
    expect(result.sourceUrl).toBe('https://games.example.com/game/1');
    expect(result.assets.map(({ id, fileStem }) => `${id}:${fileStem}`)).toEqual([
      'cover:cover-portrait-01',
      'shot-1:screenshot-01',
      'shot-2:screenshot-02',
      'logo:logo-01',
    ]);
  });
});

describe('ImageExtractionService progressive results', () => {
  it('hands over the images of the game first, then the complete result with its notices', async () => {
    const game = makeImage({ id: 'https://cdn.example.com/cover.png', category: 'cover' });
    const addOn = makeImage({ id: 'https://cdn.example.com/dlc.png', category: 'cover', addOn: { id: 'DLC1', name: 'Expansion' } });
    const provider = new FakeProvider({
      extract: async (_url, context) => {
        context.onPartialResult?.({ title: 'Game', images: [game] });
        context.onRelatedProgress?.({ done: 1, total: 1 });
        return { title: 'Game', images: [game, addOn], notices: [{ code: 'addOnsNotListed' }] };
      },
    });
    const partials: number[] = [];
    const progress: string[] = [];
    const result = await createService(provider).extract('https://games.example.com/game/1', undefined, {
      onPartialResult: (partial) => {
        expect(partial.isComplete).toBe(false);
        partials.push(partial.assets.length);
      },
      onRelatedProgress: ({ done, total }) => progress.push(`${done}/${total}`),
    });
    expect(partials).toEqual([1]);
    expect(progress).toEqual(['1/1']);
    expect(result.isComplete).toBe(true);
    expect(result.assets.map(({ id }) => id)).toEqual([game.id, addOn.id]);
    expect(result.notices).toEqual([{ code: 'addOnsNotListed' }]);
  });
});
