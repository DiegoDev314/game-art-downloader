/**
 * Detail thumbnails: a second look at two images whose fingerprints are close.
 *
 * The fingerprint (see `fingerprint.ts`) sees a picture as a 16 × 16 grid, so it cannot see a
 * small change such as a translated logo or subtitle: the regional versions of a cover get the
 * same fingerprint as the original. A detail thumbnail keeps the picture at 128 × 128 pixels, in
 * 16 grey levels.
 *
 * Two copies of one picture are not always equal there: the image CDN scales the previews with
 * slightly different filters from one moment to the next, which changes the contrast of every
 * edge a little. A changed text, instead, puts a stroke where the other picture has background:
 * the difference is about the whole local contrast. So a pixel counts as changed only when its
 * difference is at least half of the contrast around it, and {@link changedPixels} measures the
 * densest area of such pixels.
 */

/** Width and height of a detail thumbnail, in pixels. The picture is stretched to a square. */
export const DETAIL_SIZE = 128;
/** Grey levels of a detail thumbnail (4 bits per pixel). */
const DETAIL_LEVELS = 16;
/** A pixel can count as changed when its grey level differs by this many levels or more. */
const CHANGE_LEVELS = 2;
/**
 * …and when that difference is at least this share of the local contrast (the range of grey
 * levels around the pixel, in either picture).
 */
const CHANGE_SHARE_OF_CONTRAST = 0.5;
/** Side, in pixels, of the square area where changed pixels are counted. */
const WINDOW = 8;
/**
 * Lowest number of changed pixels in one area at which two pictures are different. Measured on
 * real store art: copies exported as different files give 0 to 7; translated subtitles give 7
 * (Chinese and Japanese, small glyphs) to more than 30. Both meet at 7: in doubt, two pictures
 * count as different, so that a regional version is shown instead of hidden. Copies of one file
 * (whose previews the CDN can scale in slightly different ways) never reach this comparison:
 * they are found by the identity of the file.
 */
export const DETAIL_MIN_CHANGED_PIXELS = 7;

const PIXELS = DETAIL_SIZE * DETAIL_SIZE;
/** Luminance (0–255) covered by one grey level. */
const LEVEL_STEP = 256 / DETAIL_LEVELS;

/**
 * Builds a detail thumbnail from RGBA pixels, e.g. `ImageData.data` of the picture drawn at
 * {@link DETAIL_SIZE} × {@link DETAIL_SIZE} pixels. Transparent pixels count as black, like in
 * the fingerprint.
 * @param rgba - Pixels in RGBA order, 4 bytes per pixel, row by row.
 * @returns The thumbnail as base64 text: two pixels per byte, 8 KiB of data.
 */
export function encodeDetail(rgba: ArrayLike<number>): string {
	if (rgba.length !== PIXELS * 4) throw new RangeError(`Expected a ${DETAIL_SIZE}×${DETAIL_SIZE} RGBA sample`);
	let binary = '';
	for (let pixel = 0; pixel < PIXELS; pixel += 2) {
		binary += String.fromCharCode((levelOf(rgba, pixel) << 4) | levelOf(rgba, pixel + 1));
	}
	return btoa(binary);
}

/**
 * Grey levels of a detail thumbnail.
 * @returns One level (0–15) per pixel, or `null` when the text is not a detail thumbnail.
 */
export function decodeDetail(detail: string): Uint8Array | null {
	let binary: string;
	try {
		binary = atob(detail);
	} catch {
		return null;
	}
	if (binary.length !== PIXELS / 2) return null;
	const levels = new Uint8Array(PIXELS);
	for (let index = 0; index < binary.length; index += 1) {
		const byte = binary.charCodeAt(index);
		levels[index * 2] = byte >> 4;
		levels[index * 2 + 1] = byte & 0x0f;
	}
	return levels;
}

/**
 * Largest number of changed pixels found in one {@link WINDOW} × {@link WINDOW} area of two
 * detail thumbnails. Compression, resizing and a different sharpness give few changed pixels; a
 * changed text or logo gives a dense group of them.
 * @returns The count, or `null` when a thumbnail cannot be read.
 */
export function changedPixels(a: string, b: string): number | null {
	const levelsA = decodeDetail(a);
	const levelsB = decodeDetail(b);
	if (!levelsA || !levelsB) return null;
	const contrastA = localContrast(levelsA);
	const contrastB = localContrast(levelsB);

	// Summed-area table of the changed pixels: any window is then counted in constant time.
	const side = DETAIL_SIZE + 1;
	const sums = new Uint32Array(side * side);
	for (let y = 0; y < DETAIL_SIZE; y += 1) {
		let row = 0;
		for (let x = 0; x < DETAIL_SIZE; x += 1) {
			const index = y * DETAIL_SIZE + x;
			const difference = Math.abs(levelsA[index] - levelsB[index]);
			const contrast = Math.max(contrastA[index], contrastB[index]);
			row += difference >= CHANGE_LEVELS && difference >= CHANGE_SHARE_OF_CONTRAST * contrast ? 1 : 0;
			sums[(y + 1) * side + x + 1] = sums[y * side + x + 1] + row;
		}
	}

	let most = 0;
	for (let y = WINDOW; y <= DETAIL_SIZE; y += 1) {
		for (let x = WINDOW; x <= DETAIL_SIZE; x += 1) {
			const count = sums[y * side + x] - sums[(y - WINDOW) * side + x] - sums[y * side + x - WINDOW] + sums[(y - WINDOW) * side + x - WINDOW];
			if (count > most) most = count;
		}
	}
	return most;
}

/**
 * Tells whether two detail thumbnails show visibly different pictures, for example the same
 * cover with a translated logo.
 * @returns `false` when a thumbnail cannot be read: the fingerprint then decides alone.
 */
export function haveDifferentDetails(a: string, b: string): boolean {
	const changed = changedPixels(a, b);
	return changed !== null && changed >= DETAIL_MIN_CHANGED_PIXELS;
}

/** Range of grey levels (highest minus lowest) in the 3 × 3 area around each pixel. */
function localContrast(levels: Uint8Array): Uint8Array {
	const contrast = new Uint8Array(PIXELS);
	for (let y = 0; y < DETAIL_SIZE; y += 1) {
		for (let x = 0; x < DETAIL_SIZE; x += 1) {
			let lowest = DETAIL_LEVELS;
			let highest = 0;
			for (let dy = Math.max(0, y - 1); dy <= Math.min(DETAIL_SIZE - 1, y + 1); dy += 1) {
				for (let dx = Math.max(0, x - 1); dx <= Math.min(DETAIL_SIZE - 1, x + 1); dx += 1) {
					const level = levels[dy * DETAIL_SIZE + dx];
					if (level < lowest) lowest = level;
					if (level > highest) highest = level;
				}
			}
			contrast[y * DETAIL_SIZE + x] = highest - lowest;
		}
	}
	return contrast;
}

/** Grey level (0–15) of one pixel. */
function levelOf(rgba: ArrayLike<number>, pixel: number): number {
	const index = pixel * 4;
	const luminance = (0.299 * rgba[index] + 0.587 * rgba[index + 1] + 0.114 * rgba[index + 2]) * (rgba[index + 3] / 255);
	return Math.min(DETAIL_LEVELS - 1, Math.floor(luminance / LEVEL_STEP));
}
