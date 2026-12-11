import {deflateSync} from 'node:zlib';

const CRC_TABLE = Uint32Array.from({length: 256}, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
	let c = 0xff_ff_ff_ff;
	for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
	return (c ^ 0xff_ff_ff_ff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
	const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(typeAndData));
	return Buffer.concat([length, typeAndData, crc]);
}

/** A number from 0 to 1 that depends only on the text. */
function hash(text: string): number {
	let h = 2_166_136_261;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16_777_619);
	return (h >>> 0) / 0xff_ff_ff_ff;
}

/**
 * A PNG picture of smooth waves, different for each `seed`. The waves follow the relative
 * position in the picture, so two sizes of the same seed are the same picture at two
 * resolutions: the application takes the smaller one for a copy of the larger one.
 */
export function wavesPng(width: number, height: number, seed: string): Buffer {
	const [a, b, c] = [hash(`${seed}a`), hash(`${seed}b`), hash(`${seed}c`)];
	const fx = 1 + a * 4;
	const fy = 1 + b * 4;
	const phase = c * Math.PI * 2;
	const raw = Buffer.alloc((width * 3 + 1) * height);
	// Each channel is sin(column term + row term): the sines and cosines of both terms are computed
	// once, so a pixel costs a few multiplications (sin(a + b) = sin a·cos b + cos a·sin b).
	const waves = [
		{column: (u: number) => u * fx, row: (v: number) => v * fy + phase / (2 * Math.PI)},
		{column: (u: number) => u * fy, row: (v: number) => -v * fx + phase / Math.PI},
		{column: (u: number) => u * (fx + fy) / 2, row: (v: number) => v * (fx + fy) / 2 + phase / (2 * Math.PI) + 0.25},
	].map(({column, row}) => ({
		columns: Array.from({length: width}, (_, x) => 2 * Math.PI * column(x / width)),
		rows: Array.from({length: height}, (_, y) => 2 * Math.PI * row(y / height)),
	})).map(({columns, rows}) => ({
		sinColumn: columns.map(Math.sin), cosColumn: columns.map(Math.cos),
		sinRow: rows.map(Math.sin), cosRow: rows.map(Math.cos),
	}));
	for (let y = 0; y < height; y++) {
		const row = y * (width * 3 + 1);
		raw[row] = 0; // No filter.
		for (let x = 0; x < width; x++) {
			const offset = row + 1 + x * 3;
			for (let channel = 0; channel < 3; channel++) {
				const w = waves[channel]!;
				const value = w.sinColumn[x]! * w.cosRow[y]! + w.cosColumn[x]! * w.sinRow[y]!;
				raw[offset + channel] = 128 + 127 * value;
			}
		}
	}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header[8] = 8; // Bits per channel.
	header[9] = 2; // Truecolour (RGB).
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(raw, {level: 1})),
		chunk('IEND', new Uint8Array()),
	]);
}
