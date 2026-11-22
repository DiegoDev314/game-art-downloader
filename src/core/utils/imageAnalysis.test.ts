import { describe, expect, it } from 'vitest';
import { FINGERPRINT_BITS, FINGERPRINT_ROWS, FINGERPRINT_SAMPLE_WIDTH, differenceHash, fingerprintDistance } from './fingerprint.ts';
import { readImageDimensions } from './imageHeader.ts';

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => [...text].map((character) => character.charCodeAt(0));
const be32 = (value: number) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
const be16 = (value: number) => [(value >>> 8) & 0xff, value & 0xff];
const le16 = (value: number) => [value & 0xff, (value >>> 8) & 0xff];
const le24 = (value: number) => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff];

function png(width: number, height: number): Uint8Array {
  return bytes(0x89, ...ascii('PNG'), 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...ascii('IHDR'), ...be32(width), ...be32(height), 8, 6, 0, 0, 0);
}

function jpeg(width: number, height: number, appPayload = 16): Uint8Array {
  const app = [0xff, 0xe1, ...be16(appPayload + 2), ...Array.from({ length: appPayload }, () => 0)];
  const sof = [0xff, 0xc2, ...be16(17), 8, ...be16(height), ...be16(width), 3, ...Array.from({ length: 9 }, () => 0)];
  return bytes(0xff, 0xd8, ...app, 0xff, 0xdb, ...be16(4), 0, 0, ...sof);
}

function webp(chunk: string, body: number[]): Uint8Array {
  const data = [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii(chunk), 0, 0, 0, 0, ...body];
  while (data.length < 30) data.push(0);
  return bytes(...data);
}

describe('readImageDimensions', () => {
  it('reads PNG, JPEG and GIF headers', () => {
    expect(readImageDimensions(png(3840, 2160))).toEqual({ width: 3840, height: 2160 });
    expect(readImageDimensions(jpeg(2880, 2160))).toEqual({ width: 2880, height: 2160 });
    expect(readImageDimensions(bytes(...ascii('GIF89a'), ...le16(320), ...le16(200)))).toEqual({ width: 320, height: 200 });
  });

  it('reads the three kinds of WebP files', () => {
    expect(readImageDimensions(webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(1920), ...le16(1080)]))).toEqual({ width: 1920, height: 1080 });
    const bits = (1919 & 0x3fff) | ((1079 & 0x3fff) << 14);
    expect(readImageDimensions(webp('VP8L', [0x2f, bits & 0xff, (bits >>> 8) & 0xff, (bits >>> 16) & 0xff, (bits >>> 24) & 0xff]))).toEqual({
      width: 1920,
      height: 1080,
    });
    expect(readImageDimensions(webp('VP8X', [0, 0, 0, 0, ...le24(845 - 1), ...le24(592 - 1)]))).toEqual({ width: 845, height: 592 });
  });

  it('asks for more bytes until the header is complete', () => {
    expect(readImageDimensions(png(10, 10).subarray(0, 20))).toBe('incomplete');
    const file = jpeg(100, 50, 4000);
    expect(readImageDimensions(file.subarray(0, 1000))).toBe('incomplete');
    expect(readImageDimensions(file)).toEqual({ width: 100, height: 50 });
  });

  it('rejects data that is not a supported image', () => {
    expect(readImageDimensions(bytes(...ascii('<html lang="en">')))).toBe('unknown');
    expect(readImageDimensions(bytes(0xff, 0xd8, 0x00, 0x00, 0x00, 0x00))).toBe('unknown');
  });
});

/** RGBA sample of a horizontal gradient, optionally inverted. */
function gradient({ inverted = false, offset = 0 } = {}): Uint8ClampedArray {
  const data = new Uint8ClampedArray(FINGERPRINT_SAMPLE_WIDTH * FINGERPRINT_ROWS * 4);
  for (let row = 0; row < FINGERPRINT_ROWS; row += 1) {
    for (let column = 0; column < FINGERPRINT_SAMPLE_WIDTH; column += 1) {
      const value = Math.min(255, column * 14 + row * 3 + offset);
      const level = inverted ? 255 - value : value;
      data.set([level, level, level, 255], (row * FINGERPRINT_SAMPLE_WIDTH + column) * 4);
    }
  }
  return data;
}

describe('fingerprints', () => {
  it('produces a hexadecimal hash of the expected length', () => {
    expect(differenceHash(gradient())).toMatch(new RegExp(`^[0-9a-f]{${FINGERPRINT_BITS / 4}}$`));
  });

  it('gives the same fingerprint to a uniformly brighter copy and a distant one to a different picture', () => {
    const original = differenceHash(gradient());
    expect(fingerprintDistance(original, differenceHash(gradient({ offset: 20 })))).toBeLessThanOrEqual(2);
    expect(fingerprintDistance(original, differenceHash(gradient({ inverted: true })))).toBeGreaterThan(200);
  });

  it('cannot compare fingerprints of different lengths or with invalid characters', () => {
    expect(fingerprintDistance('ab', 'abc')).toBe(Number.POSITIVE_INFINITY);
    expect(fingerprintDistance('zz', '00')).toBe(Number.POSITIVE_INFINITY);
    expect(fingerprintDistance('f0', '0f')).toBe(8);
  });

  it('rejects samples of the wrong size', () => {
    expect(() => differenceHash(new Uint8ClampedArray(4))).toThrow(RangeError);
  });
});
