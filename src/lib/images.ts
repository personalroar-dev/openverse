import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** Drawings arrive as BMP from the applet and as PNG from the canvas composer. */
function sniffExtension(data: Buffer, fallback: string): string {
	if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
		return '.png';
	}
	if (data.length >= 2 && data[0] === 0x42 && data[1] === 0x4d) {
		return '.bmp';
	}
	if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
		return '.jpg';
	}
	return fallback;
}

/**
 * Stores an image on disk and returns the URL the console should load it from.
 */
export function saveImage(data: Buffer, originalName: string): string | null {
	if (data.length === 0 || data.length > MAX_IMAGE_BYTES) {
		return null;
	}

	const extension = sniffExtension(data, path.extname(originalName).toLowerCase() || '.bin');
	const name = `${crypto.randomBytes(12).toString('hex')}${extension}`;
	const directory = path.join(config.uploadsDir, name.slice(0, 2));

	fs.mkdirSync(directory, { recursive: true });
	fs.writeFileSync(path.join(directory, name), data);

	return `/images/${name.slice(0, 2)}/${name}`;
}

export function imagePath(prefix: string, name: string): string | null {
	if (!/^[0-9a-f]{2}$/.test(prefix) || !/^[0-9a-f]{24}\.[a-z0-9]{1,5}$/.test(name)) {
		return null;
	}
	return path.join(config.uploadsDir, prefix, name);
}
