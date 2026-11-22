import { describe, expect, it } from 'vitest';
import { AppError } from '../domain/AppError.ts';
import { mapSettledWithConcurrency } from './concurrency.ts';
import { extensionFromMimeType, extensionFromUrl, sanitizeFileName } from './fileNames.ts';
import { fileNameWithoutExtension, hostOf, parseUserUrl, stripQueryAndHash } from './url.ts';

describe('parseUserUrl', () => {
  it('accepts full URLs and upgrades http to https', () => {
    // noinspection HttpUrlsUsage
    expect(parseUserUrl('  http://store.playstation.com/en-gb/concept/1 ').href).toBe(
      'https://store.playstation.com/en-gb/concept/1',
    );
  });

  it('accepts addresses without protocol', () => {
    expect(parseUserUrl('www.playstation.com/es-es/games/x/').hostname).toBe('www.playstation.com');
  });

  it.each(['', '   ', 'not a url', 'ftp://example.com/file', 'localhost:3000'])('rejects %j', (input) => {
    expect(() => parseUserUrl(input)).toThrow(expect.objectContaining({ code: 'invalidUrl' }) as Error);
  });
});

describe('url helpers', () => {
  it('strips query strings and fragments', () => {
    expect(stripQueryAndHash('https://a.com/b.png?w=1#x')).toBe('https://a.com/b.png');
    expect(stripQueryAndHash('https://a.com/b.png')).toBe('https://a.com/b.png');
  });

  it('extracts host names and file names', () => {
    expect(hostOf('https://a.example.com/x')).toBe('a.example.com');
    expect(hostOf('nope')).toBeUndefined();
    expect(fileNameWithoutExtension('https://a.com/x/photo.final.jpg?w=1')).toBe('photo.final');
  });
});

describe('file name helpers', () => {
  it('maps MIME types to extensions', () => {
    expect(extensionFromMimeType('image/jpeg')).toBe('jpg');
    expect(extensionFromMimeType('image/png; charset=binary')).toBe('png');
    expect(extensionFromMimeType('text/html')).toBeUndefined();
  });

  it('reads image extensions from URLs', () => {
    expect(extensionFromUrl('https://a.com/b.JPEG?w=10')).toBe('jpg');
    expect(extensionFromUrl('https://a.com/b.webp')).toBe('webp');
    expect(extensionFromUrl('https://a.com/asset?$native$')).toBeUndefined();
  });

  it('sanitises names but keeps Unicode letters', () => {
    expect(sanitizeFileName('God of War: Ragnarök / "Deluxe"?')).toBe('God of War Ragnarök Deluxe');
    expect(sanitizeFileName('ゴッド・オブ・ウォー ラグナロク')).toBe('ゴッド・オブ・ウォー ラグナロク');
    expect(sanitizeFileName('...')).toBe('');
    expect(sanitizeFileName('CON')).toBe('CON_');
    expect(sanitizeFileName('a'.repeat(200), 10)).toBe('aaaaaaaaaa');
  });
});

describe('mapSettledWithConcurrency', () => {
  it('keeps the input order and never exceeds the limit', async () => {
    let running = 0;
    let peak = 0;
    const results = await mapSettledWithConcurrency([30, 10, 20, 5, 15], 2, async (delay, index) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, delay));
      running -= 1;
      return index;
    });
    expect(results.map((result) => (result.status === 'fulfilled' ? result.value : -1))).toEqual([0, 1, 2, 3, 4]);
    expect(peak).toBe(2);
  });

  it('settles failures independently', async () => {
    const results = await mapSettledWithConcurrency([1, 2, 3], 3, async (value) => {
      if (value === 2) throw new Error('boom');
      return value;
    });
    expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  });

  it('rejects when aborted', async () => {
    const controller = new AbortController();
    const promise = mapSettledWithConcurrency(
      [1, 2, 3, 4],
      1,
      async () => {
        controller.abort();
        throw new AppError('aborted');
      },
      controller.signal,
    );
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });
});
