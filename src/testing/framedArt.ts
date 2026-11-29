/**
 * Synthetic key art for the tests of the reframing detection: one scene, drawn in frames that
 * zoom and move it, as the stores of different regions export one key art for their layouts.
 */
import {DETAIL_SIZE, encodeDetail} from '../core/utils/detail.ts';

/** Brightness (0–255) of a scene at a point: soft shapes, a few spots and a hard edge, never periodic. */
export type Scene = (x: number, y: number) => number;

/** The scene of the tests: about 160 × 160 units, so that zoomed frames stay inside it. */
export const keyArt: Scene = (x, y) => {
	const spots = [
		[30, 40, 14, 120],
		[95, 30, 10, -90],
		[70, 95, 18, 80],
		[120, 110, 9, -110],
		[45, 125, 12, 70],
	] as const;
	let value = 110 + 40 * Math.sin(x * 0.045 + 0.3) * Math.cos(y * 0.031) + 25 * Math.sin((x + 2 * y) * 0.021);
	for (const [cx, cy, radius, weight] of spots) value += weight * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * radius * radius));
	if (x > 100 && x < 135 && y > 60 && y < 80) value += 60;
	return Math.max(0, Math.min(255, value));
};

/** Another scene, for pictures that are not the same art. */
export const otherArt: Scene = (x, y) => Math.max(0, Math.min(255, 128 + 90 * Math.sin(x * 0.11) * Math.sin(y * 0.07 + 1) + (x < 64 ? 40 : -40)));

/** A block of small text, as a translated subtitle: thin dark and light strokes. */
export interface TextBlock {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

/**
 * Detail thumbnail of a frame of a scene: the pixel (px, py) of the frame shows the point
 * (`offsetX` + px × `scale`, `offsetY` + py × `scale`) of the scene.
 * @param text - A block of text drawn on the frame, in pixels of the frame.
 */
export function frameDetail(scene: Scene, scale = 1, offsetX = 0, offsetY = 0, text?: TextBlock): string {
	const rgba = new Uint8ClampedArray(DETAIL_SIZE * DETAIL_SIZE * 4);
	for (let py = 0; py < DETAIL_SIZE; py += 1) {
		for (let px = 0; px < DETAIL_SIZE; px += 1) {
			const inText = text && px >= text.x && px < text.x + text.width && py >= text.y && py < text.y + text.height;
			const value = inText ? ((px + py) % 3 === 0 ? 250 : 10) : scene(offsetX + px * scale, offsetY + py * scale);
			const index = (py * DETAIL_SIZE + px) * 4;
			rgba[index] = value;
			rgba[index + 1] = value;
			rgba[index + 2] = value;
			rgba[index + 3] = 255;
		}
	}
	return encodeDetail(rgba);
}
