import type { ImageDimensions } from '../domain/ImageInspection.ts';

/**
 * Result of reading the start of an image file:
 * - the dimensions, when the header has been found;
 * - `'incomplete'` when more bytes are needed;
 * - `'unknown'` when the data is not a supported format or the header is broken.
 */
export type ImageHeaderResult = ImageDimensions | 'incomplete' | 'unknown';

/**
 * Reads the pixel size of a PNG, JPEG, GIF or WebP file from its first bytes, so the size of a
 * large original can be known without downloading all of it.
 * @param bytes - The start of the file. Call again with more bytes on `'incomplete'`.
 */
export function readImageDimensions(bytes: Uint8Array): ImageHeaderResult {
  if (bytes.length < 4) return 'incomplete';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return readPng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return readJpeg(bytes);
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return readGif(bytes);
  if (ascii(bytes, 0, 4) === 'RIFF') return readWebp(bytes);
  return 'unknown';
}

/** PNG: the IHDR chunk always comes first; width and height are big-endian at bytes 16–23. */
function readPng(bytes: Uint8Array): ImageHeaderResult {
  if (bytes.length < 24) return 'incomplete';
  if (ascii(bytes, 12, 16) !== 'IHDR') return 'unknown';
  return dimensions(uint32BE(bytes, 16), uint32BE(bytes, 20));
}

/** JPEG: walks the segments until a start-of-frame (SOFn) marker, which holds the size. */
function readJpeg(bytes: Uint8Array): ImageHeaderResult {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return 'unknown';
    const marker = bytes[offset + 1];
    // Fill bytes and stand-alone markers carry no length.
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return 'unknown';
    const length = uint16BE(bytes, offset + 2);
    if (length < 2) return 'unknown';
    if (isStartOfFrame(marker)) {
      if (offset + 9 > bytes.length) return 'incomplete';
      return dimensions(uint16BE(bytes, offset + 7), uint16BE(bytes, offset + 5));
    }
    offset += 2 + length;
  }
  return 'incomplete';
}

/** SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC), which share the range. */
function isStartOfFrame(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

/** GIF: the logical screen size is little-endian at bytes 6–9. */
function readGif(bytes: Uint8Array): ImageHeaderResult {
  if (bytes.length < 10) return 'incomplete';
  return dimensions(uint16LE(bytes, 6), uint16LE(bytes, 8));
}

/** WebP: lossy (VP8), lossless (VP8L) and extended (VP8X) files store the size differently. */
function readWebp(bytes: Uint8Array): ImageHeaderResult {
  if (bytes.length < 30) return 'incomplete';
  if (ascii(bytes, 8, 12) !== 'WEBP') return 'unknown';
  const chunk = ascii(bytes, 12, 16);
  if (chunk === 'VP8 ') return dimensions(uint16LE(bytes, 26) & 0x3fff, uint16LE(bytes, 28) & 0x3fff);
  if (chunk === 'VP8L') {
    const bits = bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
    return dimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
  }
  if (chunk === 'VP8X') return dimensions(uint24LE(bytes, 24) + 1, uint24LE(bytes, 27) + 1);
  return 'unknown';
}

function dimensions(width: number, height: number): ImageHeaderResult {
  return width > 0 && height > 0 ? { width, height } : 'unknown';
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function uint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function uint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function uint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function uint32BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}
