import { describe, expect, it } from 'vitest';
import { FakeProvider } from '../../testing/fakes.ts';
import { ProviderRegistry } from './ProviderRegistry.ts';

const onSite = (url: URL) => url.hostname === 'games.example.com';

describe('ProviderRegistry', () => {
  const games = new FakeProvider({ id: 'games', handles: (url) => onSite(url) && url.pathname.startsWith('/game/') });
  const fallback = new FakeProvider({ id: 'fallback', handles: onSite });

  it('returns the first provider that handles the URL', () => {
    const registry = new ProviderRegistry([games, fallback]);
    expect(registry.resolve(new URL('https://games.example.com/game/1'))).toEqual({ kind: 'supported', provider: games });
    expect(registry.resolve(new URL('https://games.example.com/news'))).toEqual({ kind: 'supported', provider: fallback });
  });

  it('distinguishes unsupported pages of known sites from unknown sites', () => {
    const registry = new ProviderRegistry([games]);
    expect(registry.resolve(new URL('https://games.example.com/news'))).toEqual({ kind: 'unsupportedPage', provider: games });
    expect(registry.resolve(new URL('https://other.example.com/game/1'))).toEqual({ kind: 'unsupportedSite' });
  });

  it('rejects duplicate ids', () => {
    expect(() => new ProviderRegistry([games, new FakeProvider({ id: 'games' })])).toThrow(/already registered/);
  });

  it('lists descriptors in priority order', () => {
    expect(new ProviderRegistry([games, fallback]).list().map(({ id }) => id)).toEqual(['games', 'fallback']);
  });
});
