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
