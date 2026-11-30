import {DETAIL_SIZE, decodeDetail} from './detail.ts';

/**
 * Detection of the same art published with another framing.
 *
 * Stores of different regions often export one key art for their own layout: the picture is
 * zoomed and moved a little, and the logo can even be placed again on its own. The fingerprint
 * and the detail comparison (`fingerprint.ts`, `detail.ts`) look at the whole frame, point by
 * point, so for them these versions are different pictures.
 *
 * {@link alignDetails} finds the zoom and the offset that put one detail thumbnail on the other
 * (a search from 16 to 128 pixels). When the two frames really differ and the pictures match
 * well, {@link areReframedCopies} looks for a visible change: each block of the picture can move
 * a few more pixels (the logo and the background are not always scaled together), and a pixel
 * counts as changed only when no near pixel of the other picture matches it.
 *
 * Each picture is measured on its own pixels, so that a thin text that only one of them has stays
 * visible. Still, a changed subtitle is only a few pixels high in a detail thumbnail, close to the
 * tolerance: the caller uses this comparison only between images whose stores share a language,
 * where a different text is not expected.
 */

/** How one detail thumbnail lies on another one. */
export interface DetailAlignment {
	/** Size of one pixel of the second thumbnail in pixels of the first (below 1: the second is zoomed in). */
	readonly scale: number;
	/** Position of the second thumbnail in the first one, in pixels of a detail thumbnail. */
	readonly offsetX: number;
	readonly offsetY: number;
	/** Correlation of the grey levels where the thumbnails overlap, from -1 to 1. */
	readonly correlation: number;
}

/** Zooms that are searched, from one picture to the other. */
const MIN_SCALE = 0.7;
const MAX_SCALE = 1.43;
/** Scales of the coarse search (geometric steps between the limits). */
const SCALE_STEPS = 24;
/** Lowest share of the first thumbnail that the second one must cover. */
const MIN_OVERLAP = 0.5;
/** Below this correlation at 16 × 16 pixels, the pictures are not looked at more closely. */
const MIN_COARSE_CORRELATION = 0.75;
/** Lowest correlation of two framings of the same art (measured: 0.90 to 0.98; other pictures, below 0.88). */
export const REFRAMING_MIN_CORRELATION = 0.88;
/**
 * Highest number of changed pixels in one area of 8 × 8 after the alignment by blocks. Measured
 * on store art: framings of one key art give 7 to 19; a small added subtitle, 23; other logos or
 * texts, 50 or more.
 */
export const REFRAMING_MAX_CHANGED_PIXELS = 21;
/** Smallest change of zoom or offset that counts as another framing. */
const MIN_SCALE_CHANGE = 0.02;
const MIN_OFFSET = 2;
/** Blocks aligned on their own, and how far each one can move. */
const BLOCK = 16;
const BLOCK_SHIFT = 6;
/** Area where changed pixels are counted, as in `detail.ts`. */
const WINDOW = 8;
/** A pixel is changed when it differs by this many grey levels from every near pixel of the other picture. */
const CHANGE_LEVELS = 2;

/**
 * Finds the zoom and the offset that put the second detail thumbnail on the first one.
 * @returns The best alignment, or `null` when a thumbnail cannot be read.
 */
export function alignDetails(a: string, b: string): DetailAlignment | null {
	const levelsA = toGrey(a);
	const levelsB = toGrey(b);
	if (!levelsA || !levelsB) return null;

	const ratio = Math.pow(MAX_SCALE / MIN_SCALE, 1 / SCALE_STEPS);
	const scales = Array.from({length: SCALE_STEPS + 1}, (_, step) => MIN_SCALE * Math.pow(ratio, step));

	// 16 × 16: every other scale, offsets up to 6 pixels (37 % of the frame).
	const a16 = shrink(levelsA, DETAIL_SIZE, 8);
	const b16 = shrink(levelsB, DETAIL_SIZE, 8);
	let best = searchAlignment(a16, b16, 16, scales.filter((_, index) => index % 2 === 0), range(-6, 6), range(-6, 6));
	if (best.correlation < MIN_COARSE_CORRELATION) return {...best, offsetX: best.offsetX * 8, offsetY: best.offsetY * 8};

	// 32 × 32: the scales around the best one, offsets around it.
	const a32 = shrink(levelsA, DETAIL_SIZE, 4);
	const b32 = shrink(levelsB, DETAIL_SIZE, 4);
	const near = scales.filter((scale) => scale >= best.scale / ratio ** 2.5 && scale <= best.scale * ratio ** 2.5);
	best = searchAlignment(a32, b32, 32, near, range(best.offsetX * 2 - 3, best.offsetX * 2 + 3), range(best.offsetY * 2 - 3, best.offsetY * 2 + 3));

	// 128 × 128: fine zoom and offset.
	const fine = [0.98, 0.99, 1, 1.01, 1.02].map((factor) => best.scale * factor);
	return searchAlignment(levelsA, levelsB, DETAIL_SIZE, fine, range(best.offsetX * 4 - 4, best.offsetX * 4 + 4), range(best.offsetY * 4 - 4, best.offsetY * 4 + 4));
}

/** Tells whether an alignment moves or zooms the picture, as another framing does. */
export function isReframing({scale, offsetX, offsetY}: DetailAlignment): boolean {
	return Math.abs(scale - 1) > MIN_SCALE_CHANGE || Math.abs(offsetX) >= MIN_OFFSET || Math.abs(offsetY) >= MIN_OFFSET;
}

/**
 * Largest number of changed pixels in one 8 × 8 area once the second thumbnail is aligned on the
 * first one, block by block.
 * @returns The count, or `null` when a thumbnail cannot be read.
 */
export function changedPixelsAfterAlignment(a: string, b: string, alignment: DetailAlignment): number | null {
	const levelsA = toGrey(a);
	const levelsB = toGrey(b);
	if (!levelsA || !levelsB) return null;
	// Each picture is measured on its own pixels, with the other one resampled onto it: resampling
	// blurs thin strokes, so a text that only one picture has is only visible on its own pixels.
	const inverse = {scale: 1 / alignment.scale, offsetX: -alignment.offsetX / alignment.scale, offsetY: -alignment.offsetY / alignment.scale, correlation: alignment.correlation};
	return Math.max(changedPixelsOneWay(levelsA, levelsB, alignment), changedPixelsOneWay(levelsB, levelsA, inverse));
}

/** {@link changedPixelsAfterAlignment} measured on the pixels of the first picture. */
function changedPixelsOneWay(levelsA: Float32Array, levelsB: Float32Array, alignment: DetailAlignment): number {
	const size = DETAIL_SIZE;
	const warped = warp(levelsB, size, alignment);
	const changed = new Uint8Array(size * size);

	for (let blockY = 0; blockY < size; blockY += BLOCK) {
		for (let blockX = 0; blockX < size; blockX += BLOCK) {
			const shift = bestBlockShift(levelsA, warped, size, blockX, blockY);
			if (!shift) continue;
			for (let y = blockY; y < blockY + BLOCK; y += 1) {
				for (let x = blockX; x < blockX + BLOCK; x += 1) {
					const nearest = nearestDifference(levelsA[y * size + x], warped, size, x + shift.x, y + shift.y);
					if (nearest !== null && nearest >= CHANGE_LEVELS) changed[y * size + x] = 1;
				}
			}
		}
	}
	return densestWindow(changed, size);
}

/**
 * Tells whether two detail thumbnails show the same art with another framing: a real change of
 * zoom or offset, a high correlation once aligned, and no visible change after the alignment by
 * blocks. Two thumbnails with the same framing are not reframed copies (see `detail.ts` for them).
 */
export function areReframedCopies(a: string, b: string): boolean {
	const alignment = alignDetails(a, b);
	if (!alignment || alignment.correlation < REFRAMING_MIN_CORRELATION || !isReframing(alignment)) return false;
	const changed = changedPixelsAfterAlignment(a, b, alignment);
	return changed !== null && changed <= REFRAMING_MAX_CHANGED_PIXELS;
}

function toGrey(detail: string): Float32Array | null {
	const levels = decodeDetail(detail);
	return levels ? Float32Array.from(levels) : null;
}

/** Average of each `factor` × `factor` block. */
function shrink(levels: Float32Array, size: number, factor: number): Float32Array {
	const target = size / factor;
	const result = new Float32Array(target * target);
	const share = 1 / (factor * factor);
	for (let y = 0; y < size; y += 1) {
		const row = Math.floor(y / factor) * target;
		for (let x = 0; x < size; x += 1) result[row + Math.floor(x / factor)] += levels[y * size + x] * share;
	}
	return result;
}

function range(from: number, to: number): number[] {
	return Array.from({length: Math.round(to - from) + 1}, (_, index) => Math.round(from) + index);
}

/** Tries every scale and offset, and keeps the one with the highest correlation. */
function searchAlignment(a: Float32Array, b: Float32Array, size: number, scales: readonly number[], offsetsX: readonly number[], offsetsY: readonly number[]): DetailAlignment {
	let best: DetailAlignment = {scale: 1, offsetX: 0, offsetY: 0, correlation: -1};
	for (const scale of scales) {
		for (const offsetY of offsetsY) {
			for (const offsetX of offsetsX) {
				const correlation = correlationAt(a, b, size, scale, offsetX, offsetY);
				if (correlation > best.correlation) best = {scale, offsetX, offsetY, correlation};
			}
		}
	}
	return best;
}

/** Correlation of the grey levels where the second picture, zoomed and moved, covers the first one. */
function correlationAt(a: Float32Array, b: Float32Array, size: number, scale: number, offsetX: number, offsetY: number): number {
	const last = size - 1;
	let count = 0, sumA = 0, sumB = 0, sumAA = 0, sumBB = 0, sumAB = 0;
	for (let y = 0; y < size; y += 1) {
		const v = (y - offsetY) / scale;
		if (v < 0 || v > last) continue;
		for (let x = 0; x < size; x += 1) {
			const u = (x - offsetX) / scale;
			if (u < 0 || u > last) continue;
			const valueA = a[y * size + x];
			const valueB = bilinear(b, size, u, v);
			count += 1;
			sumA += valueA;
			sumB += valueB;
			sumAA += valueA * valueA;
			sumBB += valueB * valueB;
			sumAB += valueA * valueB;
		}
	}
	if (count < MIN_OVERLAP * size * size) return -1;
	const covariance = sumAB - (sumA * sumB) / count;
	const varianceA = sumAA - (sumA * sumA) / count;
	const varianceB = sumBB - (sumB * sumB) / count;
	return varianceA > 0 && varianceB > 0 ? covariance / Math.sqrt(varianceA * varianceB) : 0;
}

function bilinear(levels: Float32Array, size: number, u: number, v: number): number {
	const x0 = Math.floor(u);
	const y0 = Math.floor(v);
	const x1 = Math.min(x0 + 1, size - 1);
	const y1 = Math.min(y0 + 1, size - 1);
	const fx = u - x0;
	const fy = v - y0;
	const top = levels[y0 * size + x0] * (1 - fx) + levels[y0 * size + x1] * fx;
	const bottom = levels[y1 * size + x0] * (1 - fx) + levels[y1 * size + x1] * fx;
	return top * (1 - fy) + bottom * fy;
}

/** The second picture drawn in the frame of the first one; `NaN` where it does not cover it. */
function warp(levels: Float32Array, size: number, {scale, offsetX, offsetY}: DetailAlignment): Float32Array {
	const result = new Float32Array(size * size).fill(Number.NaN);
	for (let y = 0; y < size; y += 1) {
		const v = (y - offsetY) / scale;
		if (v < 0 || v > size - 1) continue;
		for (let x = 0; x < size; x += 1) {
			const u = (x - offsetX) / scale;
			if (u >= 0 && u <= size - 1) result[y * size + x] = bilinear(levels, size, u, v);
		}
	}
	return result;
}

/** Offset of one block that matches the other picture best (lowest mean difference). */
function bestBlockShift(a: Float32Array, warped: Float32Array, size: number, blockX: number, blockY: number): { x: number; y: number } | null {
	let best: { x: number; y: number; error: number } | null = null;
	for (let dy = -BLOCK_SHIFT; dy <= BLOCK_SHIFT; dy += 1) {
		for (let dx = -BLOCK_SHIFT; dx <= BLOCK_SHIFT; dx += 1) {
			let error = 0;
			let count = 0;
			for (let y = blockY; y < blockY + BLOCK; y += 1) {
				const sy = y + dy;
				if (sy < 0 || sy >= size) continue;
				for (let x = blockX; x < blockX + BLOCK; x += 1) {
					const sx = x + dx;
					if (sx < 0 || sx >= size) continue;
					const value = warped[sy * size + sx];
					if (Number.isNaN(value)) continue;
					error += Math.abs(a[y * size + x] - value);
					count += 1;
				}
			}
			// The block must be mostly covered by the other picture.
			if (count > BLOCK * BLOCK * 0.6 && (!best || error / count < best.error)) best = {x: dx, y: dy, error: error / count};
		}
	}
	return best && {x: best.x, y: best.y};
}

/** Smallest difference between a grey level and the 3 × 3 pixels around a point of the other picture. */
function nearestDifference(level: number, warped: Float32Array, size: number, x: number, y: number): number | null {
	let nearest: number | null = null;
	for (let dy = -1; dy <= 1; dy += 1) {
		const sy = y + dy;
		if (sy < 0 || sy >= size) continue;
		for (let dx = -1; dx <= 1; dx += 1) {
			const sx = x + dx;
			if (sx < 0 || sx >= size) continue;
			const value = warped[sy * size + sx];
			if (Number.isNaN(value)) continue;
			const difference = Math.abs(level - value);
			if (nearest === null || difference < nearest) nearest = difference;
		}
	}
	return nearest;
}

/** Largest number of marked pixels in one {@link WINDOW} × {@link WINDOW} area (summed-area table). */
function densestWindow(marked: Uint8Array, size: number): number {
	const side = size + 1;
	const sums = new Uint32Array(side * side);
	for (let y = 0; y < size; y += 1) {
		let row = 0;
		for (let x = 0; x < size; x += 1) {
			row += marked[y * size + x];
			sums[(y + 1) * side + x + 1] = sums[y * side + x + 1] + row;
		}
	}
	let most = 0;
	for (let y = WINDOW; y <= size; y += 1) {
		for (let x = WINDOW; x <= size; x += 1) {
			const count = sums[y * side + x] - sums[(y - WINDOW) * side + x] - sums[y * side + x - WINDOW] + sums[(y - WINDOW) * side + x - WINDOW];
			if (count > most) most = count;
		}
	}
	return most;
}
