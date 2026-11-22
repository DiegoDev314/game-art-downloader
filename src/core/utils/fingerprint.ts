/**
 * Perceptual fingerprints ("difference hash", dHash).
 *
 * The picture is reduced to a tiny grey-scale grid and every bit records whether a cell is
 * brighter than its right neighbour. Resizing, re-encoding or a change of format barely changes
 * these bits, so copies of the same picture get fingerprints that differ in a few bits only.
 */

/** Columns of the grid that is compared (the sample is one column wider). */
export const FINGERPRINT_COLUMNS = 16;
/** Rows of the grid. */
export const FINGERPRINT_ROWS = 16;
/** Width of the grey-scale sample to pass to {@link differenceHash}. */
export const FINGERPRINT_SAMPLE_WIDTH = FINGERPRINT_COLUMNS + 1;
/** Number of bits of a fingerprint. */
export const FINGERPRINT_BITS = FINGERPRINT_COLUMNS * FINGERPRINT_ROWS;

/**
 * Builds a fingerprint from RGBA pixels, e.g. `ImageData.data` of the picture drawn at
 * {@link FINGERPRINT_SAMPLE_WIDTH} × {@link FINGERPRINT_ROWS} pixels. Transparent pixels count
 * as black, so a logo is compared by its shape.
 * @param rgba - Pixels in RGBA order, 4 bytes per pixel, row by row.
 * @returns The fingerprint as a hexadecimal string of {@link FINGERPRINT_BITS} / 4 characters.
 */
export function differenceHash(rgba: ArrayLike<number>): string {
  if (rgba.length !== FINGERPRINT_SAMPLE_WIDTH * FINGERPRINT_ROWS * 4) {
    throw new RangeError(`Expected a ${FINGERPRINT_SAMPLE_WIDTH}×${FINGERPRINT_ROWS} RGBA sample`);
  }
  const luminance = (pixel: number): number => {
    const index = pixel * 4;
    const alpha = rgba[index + 3] / 255;
    return (0.299 * rgba[index] + 0.587 * rgba[index + 1] + 0.114 * rgba[index + 2]) * alpha;
  };

  let hex = '';
  let nibble = 0;
  let bit = 0;
  for (let row = 0; row < FINGERPRINT_ROWS; row += 1) {
    for (let column = 0; column < FINGERPRINT_COLUMNS; column += 1) {
      const pixel = row * FINGERPRINT_SAMPLE_WIDTH + column;
      nibble = (nibble << 1) | (luminance(pixel) > luminance(pixel + 1) ? 1 : 0);
      bit += 1;
      if (bit % 4 === 0) {
        hex += nibble.toString(16);
        nibble = 0;
      }
    }
  }
  return hex;
}

/**
 * Number of bits that differ between two fingerprints (Hamming distance).
 * @returns The distance, or `Infinity` when the fingerprints cannot be compared.
 */
export function fingerprintDistance(a: string, b: string): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let distance = 0;
  for (let index = 0; index < a.length; index += 1) {
    const x = Number.parseInt(a[index], 16);
    const y = Number.parseInt(b[index], 16);
    if (Number.isNaN(x) || Number.isNaN(y)) return Number.POSITIVE_INFINITY;
    distance += BIT_COUNTS[x ^ y];
  }
  return distance;
}

/** Number of set bits of every 4-bit value. */
const BIT_COUNTS: readonly number[] = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
