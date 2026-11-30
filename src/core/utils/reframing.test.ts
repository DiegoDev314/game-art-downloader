import {describe, expect, it} from 'vitest';
import {frameDetail, keyArt, otherArt} from '../../testing/framedArt.ts';
import {alignDetails, areReframedCopies, isReframing} from './reframing.ts';

const original = frameDetail(keyArt);
/** The same key art zoomed in by 10 % and moved: another framing. */
const reframed = frameDetail(keyArt, 0.9, 6, 4);

describe('reframing', () => {
	it('finds the zoom and the offset of another framing', () => {
		const alignment = alignDetails(original, reframed);
		expect(alignment?.scale).toBeCloseTo(0.9, 1);
		expect(alignment?.offsetX).toBeGreaterThanOrEqual(5);
		expect(alignment?.offsetX).toBeLessThanOrEqual(7);
		expect(alignment?.correlation).toBeGreaterThan(0.95);
		expect(alignment && isReframing(alignment)).toBe(true);
	});

	it('takes two framings of the same art as copies, in both directions', () => {
		expect(areReframedCopies(original, reframed)).toBe(true);
		expect(areReframedCopies(reframed, original)).toBe(true);
	});

	it('leaves the same framing to the usual comparison', () => {
		const alignment = alignDetails(original, frameDetail(keyArt));
		expect(alignment && isReframing(alignment)).toBe(false);
		expect(areReframedCopies(original, frameDetail(keyArt))).toBe(false);
	});

	it('does not take another framing with a text that the original lacks as a copy', () => {
		const withText = frameDetail(keyArt, 0.9, 6, 4, {x: 30, y: 90, width: 60, height: 12});
		expect(areReframedCopies(original, withText)).toBe(false);
	});

	it('does not take other art as a copy', () => {
		expect(areReframedCopies(original, frameDetail(otherArt, 0.9, 6, 4))).toBe(false);
	});

	it('gives up on thumbnails that cannot be read', () => {
		expect(alignDetails('not a thumbnail', original)).toBeNull();
		expect(areReframedCopies('not a thumbnail', original)).toBe(false);
	});
});
