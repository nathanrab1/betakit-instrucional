/**
 * The knit top ("malha") dressed on the mannequin beside the sewing bench: drawn at the map's own pixel size, in the
 * colour chosen, with the embroidery as a print on its chest. The editor draws it, sends it to the map as a PNG data
 * URL and keeps it in localStorage, like a painting hung on the gallery wall.
 */
import { COLUMNS, ROWS, THREADS } from './embroideryStore';
import { isPaintingThumbnail } from '../painting/paintingMessage';

/** The garment's size in map pixels; it hangs on the mannequin's torso from `GARMENT_ON_MANNEQUIN`. */
export const GARMENT = { width: 30, height: 26 };
/** From the mannequin's top tile's top-left, where the garment's top-left goes. */
export const GARMENT_ON_MANNEQUIN = { x: 1, y: 10 };
/** The chest area the print is fitted into, in garment pixels. */
export const PRINT = { x: 9, y: 7, width: 12, height: 11 };

/** Knit colours, in picker order. Names are user-facing (pt-BR). */
export const KNITS = [
	{ name: 'branca', color: '#FFFFFF' },
	{ name: 'cinza', color: '#B9B7BF' },
	{ name: 'preta', color: '#2C2C32' },
	{ name: 'vermelha', color: '#E2363A' },
	{ name: 'amarela', color: '#FAD01D' },
	{ name: 'azul', color: '#0254FF' },
	{ name: 'verde', color: '#2A9D4B' },
] as const;

export const DRESS_MESSAGE = 'betakit:dress-mannequin';
export type DressMessage = { type: typeof DRESS_MESSAGE; image: string };

const MANNEQUIN_KEY = 'betakit.mannequin.v1';
const INK = '#0D0E12';

/** Which garment pixels are knit: a T-shirt with short sleeves and a round neck. */
function knitted(x: number, y: number): boolean {
	const body = x >= 4 && x <= 25 && y >= 0 && y <= 25;
	const sleeve = (x <= 3 || x >= 26) && x >= 0 && x <= 29 && y >= 2 && y <= 9;

	if (!body && !sleeve) {
		return false;
	}

	// Sloping shoulders.
	if ((y === 0 && (x < 7 || x > 22)) || (y === 1 && (x < 3 || x > 26))) {
		return false;
	}

	// The round neck.
	if ((y === 0 && x >= 11 && x <= 18) || (y === 1 && x >= 12 && x <= 17) || (y === 2 && x >= 13 && x <= 16)) {
		return false;
	}

	return true;
}

/** Draws the garment, one map pixel per canvas pixel, with the stitched part of the embroidery fitted on its chest. */
export function drawGarment(context: CanvasRenderingContext2D, knit: string, cells: readonly number[]): void {
	context.clearRect(0, 0, GARMENT.width, GARMENT.height);

	for (let y = 0; y < GARMENT.height; y += 1) {
		for (let x = 0; x < GARMENT.width; x += 1) {
			if (!knitted(x, y)) {
				continue;
			}

			const edge = !knitted(x - 1, y) || !knitted(x + 1, y) || !knitted(x, y - 1) || !knitted(x, y + 1);
			context.fillStyle = edge ? INK : knit;
			context.fillRect(x, y, 1, 1);
		}
	}

	// A darker fold down the right side, so the knit reads as cloth on a body.
	context.fillStyle = 'rgba(13, 14, 18, 0.16)';
	context.fillRect(22, 3, 2, 21);

	// The print: the box around every stitch, shrunk to the chest if it is larger.
	let left = COLUMNS;
	let top = ROWS;
	let right = -1;
	let bottom = -1;

	cells.forEach((cell, index) => {
		if (cell < 0) {
			return;
		}

		const column = index % COLUMNS;
		const row = Math.floor(index / COLUMNS);
		left = Math.min(left, column);
		right = Math.max(right, column);
		top = Math.min(top, row);
		bottom = Math.max(bottom, row);
	});

	if (right < 0) {
		return;
	}

	const width = right - left + 1;
	const height = bottom - top + 1;
	const scale = Math.min(1, PRINT.width / width, PRINT.height / height);
	const outWidth = Math.max(1, Math.round(width * scale));
	const outHeight = Math.max(1, Math.round(height * scale));
	const startX = PRINT.x + Math.floor((PRINT.width - outWidth) / 2);
	const startY = PRINT.y + Math.floor((PRINT.height - outHeight) / 2);

	for (let y = 0; y < outHeight; y += 1) {
		for (let x = 0; x < outWidth; x += 1) {
			const column = left + Math.min(width - 1, Math.floor((x + 0.5) / scale));
			const row = top + Math.min(height - 1, Math.floor((y + 0.5) / scale));
			const cell = cells[row * COLUMNS + column];

			if (cell >= 0) {
				context.fillStyle = THREADS[cell].color;
				context.fillRect(startX + x, startY + y, 1, 1);
			}
		}
	}
}

export function readDressMessage(data: unknown): DressMessage | null {
	if (typeof data !== 'object' || data === null) {
		return null;
	}

	const message = data as Record<string, unknown>;
	return message.type === DRESS_MESSAGE && isPaintingThumbnail(message.image) ? { type: DRESS_MESSAGE, image: message.image } : null;
}

/** The garment on the mannequin, as a PNG data URL, or null when it stands bare. */
export function loadMannequin(): string | null {
	try {
		const raw = localStorage.getItem(MANNEQUIN_KEY);
		const stored = raw ? (JSON.parse(raw) as { version?: number; image?: unknown }) : null;
		return stored?.version === 1 && isPaintingThumbnail(stored.image) ? stored.image : null;
	} catch {
		return null;
	}
}

export function saveMannequin(image: string): void {
	try {
		localStorage.setItem(MANNEQUIN_KEY, JSON.stringify({ version: 1, image }));
	} catch {
		// Storage refused: the garment stays on the mannequin only until the map is closed.
	}
}
