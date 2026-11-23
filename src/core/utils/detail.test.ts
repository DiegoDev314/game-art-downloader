import {describe, expect, it} from 'vitest';
import {changedPixels, decodeDetail, DETAIL_MIN_CHANGED_PIXELS, DETAIL_SIZE, encodeDetail, haveDifferentDetails} from './detail.ts';

type Paint = (x: number, y: number) => number;

/** Smooth background with a texture, like the art of a cover. */
const cover: Paint = (x, y) => 60 + x * 0.8 + 30 * Math.sin(x / 9) * Math.cos(y / 7);

/** A detail-sized RGBA picture. */
function picture(paint: Paint = cover, alpha = 255): Uint8ClampedArray {
	const data = new Uint8ClampedArray(DETAIL_SIZE * DETAIL_SIZE * 4);
	for (let y = 0; y < DETAIL_SIZE; y += 1) {
		for (let x = 0; x < DETAIL_SIZE; x += 1) {
			const level = Math.max(0, Math.min(255, Math.round(paint(x, y))));
			data.set([level, level, level, alpha], (y * DETAIL_SIZE + x) * 4);
		}
	}
	return data;
}

/** Writes a line of "text" (bright strokes on dark) from `from` to `to`, with a given pattern. */
function withText(base: Paint, pattern: readonly number[], from = 40, to = 88, top = 20): Paint {
	return (x, y) => {
		if (y < top || y >= top + 6 || x < from || x >= to) return base(x, y);
		// Strokes 2 pixels wide: at this size, real text is already smoothed by the resizing.
		return pattern[Math.floor((x - from) / 2) % pattern.length] ? 235 : 15;
	};
}

/** The cover with three isolated bright pixels, far from each other. */
const specks: Paint = (x, y) => ((x === 10 && y === 10) || (x === 90 && y === 30) || (x === 50 && y === 120) ? 255 : cover(x, y));

const SPANISH = [1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0];
const GERMAN = [1, 0, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1];

/** Deterministic noise of ±`amount` luminance, like a new compression of the same picture. */
function recompressed(base: Paint, amount: number): Paint {
	return (x, y) => base(x, y) + (((x * 7919 + y * 104729) % 17) / 8 - 1) * amount;
}

/** The same picture resized down and up again: every pixel is the mean of its 2 × 2 block. */
function resampled(base: Paint): Paint {
	return (x, y) => {
		const left = x - (x % 2);
		const top = y - (y % 2);
		return (base(left, top) + base(left + 1, top) + base(left, top + 1) + base(left + 1, top + 1)) / 4;
	};
}

/** A picture full of edges, like a crowded illustration: thin lines in both directions. */
const crowded: Paint = (x, y) => cover(x, y) + (x % 6 === 0 || y % 9 === 0 ? 90 : 0);

/**
 * The same picture scaled with a sharper filter (unsharp mask): every edge gets more contrast,
 * as when the image CDN scales a preview on another node.
 */
function sharpened(base: Paint, amount: number): Paint {
	return (x, y) => {
		let sum = 0;
		for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += base(x + dx, y + dy);
		return base(x, y) + amount * (base(x, y) - sum / 9);
	};
}

describe('detail thumbnails', () => {
	it('stores 16 grey levels per pixel and reads them back', () => {
		const detail = encodeDetail(picture((x) => x * 2));
		const levels = decodeDetail(detail);
		expect(levels).toHaveLength(DETAIL_SIZE * DETAIL_SIZE);
		expect(levels?.[0]).toBe(0);
		expect(levels?.[DETAIL_SIZE - 1]).toBe(15);
		expect(levels?.[70]).toBe(8);
		// Two pixels per byte: 8 KiB of data, as base64.
		expect(detail.length).toBe(Math.ceil((DETAIL_SIZE * DETAIL_SIZE) / 2 / 3) * 4);
	});

	it('counts transparent pixels as black, like the fingerprint', () => {
		expect(decodeDetail(encodeDetail(picture(() => 255, 0)))?.every((level) => level === 0)).toBe(true);
	});

	it('treats copies of one picture as the same', () => {
		const original = encodeDetail(picture(withText(cover, SPANISH)));
		const recompressedCopy = encodeDetail(picture(recompressed(withText(cover, SPANISH), 6)));
		expect(changedPixels(original, original)).toBe(0);
		expect(changedPixels(original, recompressedCopy)).toBe(0);
		expect(changedPixels(original, encodeDetail(picture(resampled(withText(cover, SPANISH)))))).toBeLessThan(DETAIL_MIN_CHANGED_PIXELS);
		expect(haveDifferentDetails(original, recompressedCopy)).toBe(false);
	});

	it('treats the same picture scaled with another sharpness as the same', () => {
		for (const base of [withText(cover, SPANISH), crowded]) {
			const original = encodeDetail(picture(base));
			const sharper = encodeDetail(picture(sharpened(base, 0.6)));
			expect(changedPixels(original, sharper)).toBeLessThan(DETAIL_MIN_CHANGED_PIXELS);
			expect(haveDifferentDetails(original, sharper)).toBe(false);
		}
	});

	it('still sees another text when the copies also differ in sharpness', () => {
		const spanish = encodeDetail(picture(withText(cover, SPANISH)));
		expect(haveDifferentDetails(spanish, encodeDetail(picture(sharpened(withText(cover, GERMAN), 0.6))))).toBe(true);
	});

	it('tells apart the same cover with another text', () => {
		const spanish = encodeDetail(picture(withText(cover, SPANISH)));
		const german = encodeDetail(picture(withText(cover, GERMAN)));
		expect(changedPixels(spanish, german)).toBeGreaterThanOrEqual(DETAIL_MIN_CHANGED_PIXELS);
		expect(haveDifferentDetails(spanish, german)).toBe(true);
		// A shorter text in the same place, as a translated subtitle often is.
		expect(haveDifferentDetails(spanish, encodeDetail(picture(withText(cover, SPANISH, 40, 70))))).toBe(true);
	});

	it('ignores a few scattered pixels', () => {
		const original = encodeDetail(picture());
		expect(changedPixels(original, encodeDetail(picture(specks)))).toBe(1);
		expect(haveDifferentDetails(original, encodeDetail(picture(specks)))).toBe(false);
	});

	it('cannot compare thumbnails that are not valid', () => {
		const original = encodeDetail(picture());
		expect(decodeDetail('not base64!')).toBeNull();
		expect(decodeDetail(btoa('short'))).toBeNull();
		expect(changedPixels(original, btoa('short'))).toBeNull();
		expect(haveDifferentDetails(original, 'not base64!')).toBe(false);
		expect(() => encodeDetail(new Uint8ClampedArray(4))).toThrow(RangeError);
	});
});
