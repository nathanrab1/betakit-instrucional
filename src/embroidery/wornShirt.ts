/**
 * The knit top from the mannequin, worn by the avatar: a T-shirt in the knit's colour with the embroidery fitted on
 * its front. It is read back from the garment image the mannequin keeps, so nothing else is stored but whether it is
 * worn: while it is, the mannequin stands bare; it stays worn between visits until it is given back at the mannequin
 * or the avatar's clothes are changed in the avatar editor.
 */
import { composeAvatar, originalPixels } from '../avatar/compose';
import type { AvatarConfig, AvatarManifest, AvatarPalette } from '../avatar/types';
import { GARMENT, PRINT } from './garment';

const WORN_KEY = 'betakit.mannequin.worn.v1';
/** The top option the worn knit is drawn with, and its sheet layer. */
const TOP = 'tshirt';
const TOP_LAYER = 'clothing';
/** A garment pixel that is always plain knit: below the left sleeve, clear of the outline, the fold and the print. */
const KNIT_SAMPLE = { x: 6, y: 15 };
/**
 * The front of the T-shirt on the avatar's facing-down frames: the print box, from the frame's left, and from the
 * collar's top row (the frames bob, so the collar is found in each one).
 */
const FRONT = { x: 11, below: 3, width: 9, height: 6 };
const COLLAR_COLUMN = 16;
/**
 * The T-shirt sprite's “v” of neck lines below the collar, on the facing-down frames: rows below the collar's top row
 * and the columns they span. The worn knit top has a plain round neck, so these outline pixels take the knit's colour.
 */
const NECK_LINES = { rows: [1, 2], left: 12, right: 19 };
const TONES = ['outline', 'shadow', 'base', 'highlight'] as const;
type Rgb = [number, number, number];
type Ramp = Record<(typeof TONES)[number], Rgb>;

export function isShirtWorn(): boolean {
	try {
		return localStorage.getItem(WORN_KEY) === '1';
	} catch {
		return false;
	}
}

export function setShirtWorn(worn: boolean): void {
	try {
		if (worn) {
			localStorage.setItem(WORN_KEY, '1');
		} else {
			localStorage.removeItem(WORN_KEY);
		}
	} catch {
		// Storage refused: the top stays worn only until the map is closed.
	}
}

function rgb(hex: string): Rgb {
	const value = Number.parseInt(hex.slice(1), 16);
	return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(color: Rgb, toward: Rgb, amount: number): Rgb {
	return color.map((value, index) => Math.round(value + (toward[index] - value) * amount)) as Rgb;
}

function same(left: Rgb, right: Rgb): boolean {
	return left[0] === right[0] && left[1] === right[1] && left[2] === right[2];
}

/** The knit's four tones: a clothing colour's own ramp when the knit is one of them, otherwise shaded from it. */
function knitRamp(palette: AvatarPalette, knit: Rgb): Ramp {
	for (const option of Object.values(palette.palettes[TOP_LAYER]?.options ?? {})) {
		if (same(rgb(option.ramp.base), knit)) {
			return { outline: rgb(option.ramp.outline), shadow: rgb(option.ramp.shadow), base: knit, highlight: rgb(option.ramp.highlight) };
		}
	}

	const ink: Rgb = [13, 14, 18];
	return { outline: mix(knit, ink, 0.65), shadow: mix(knit, ink, 0.25), base: knit, highlight: mix(knit, [255, 255, 255], 0.3) };
}

function loadImage(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error('Could not read the garment image.'));
		image.src = url;
	});
}

/** The knit colour, and the print: the garment's chest pixels that are not knit, cut to the box around them. */
async function readGarment(image: string): Promise<{ knit: Rgb; print: (Rgb | null)[][] }> {
	const canvas = document.createElement('canvas');
	canvas.width = GARMENT.width;
	canvas.height = GARMENT.height;
	const context = canvas.getContext('2d', { willReadFrequently: true });

	if (!context) {
		throw new Error('Canvas 2D is unavailable.');
	}

	context.drawImage(await loadImage(image), 0, 0);
	const data = context.getImageData(0, 0, GARMENT.width, GARMENT.height).data;
	const at = (x: number, y: number): Rgb | null => {
		const index = (y * GARMENT.width + x) * 4;
		return data[index + 3] === 0 ? null : [data[index], data[index + 1], data[index + 2]];
	};
	const knit = at(KNIT_SAMPLE.x, KNIT_SAMPLE.y) ?? [255, 255, 255];
	let left = Infinity;
	let top = Infinity;
	let right = -1;
	let bottom = -1;

	for (let y = PRINT.y; y < PRINT.y + PRINT.height; y += 1) {
		for (let x = PRINT.x; x < PRINT.x + PRINT.width; x += 1) {
			const color = at(x, y);

			if (color && !same(color, knit)) {
				left = Math.min(left, x);
				right = Math.max(right, x);
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
			}
		}
	}

	const print: (Rgb | null)[][] = [];

	for (let y = top; y <= bottom; y += 1) {
		const row: (Rgb | null)[] = [];

		for (let x = left; x <= right; x += 1) {
			const color = at(x, y);
			row.push(color && !same(color, knit) ? color : null);
		}

		print.push(row);
	}

	return { knit, print };
}

/** The print shrunk, nearest pixel, to fit the box (never enlarged), as the mannequin's garment fits the embroidery. */
function fitPrint(print: (Rgb | null)[][], width: number, height: number): (Rgb | null)[][] {
	if (print.length === 0) {
		return [];
	}

	const sourceWidth = print[0].length;
	const sourceHeight = print.length;
	const scale = Math.min(1, width / sourceWidth, height / sourceHeight);
	const outWidth = Math.max(1, Math.round(sourceWidth * scale));
	const outHeight = Math.max(1, Math.round(sourceHeight * scale));
	return Array.from({ length: outHeight }, (_, y) =>
		Array.from({ length: outWidth }, (_, x) => {
			const row = Math.min(sourceHeight - 1, Math.floor((y + 0.5) / scale));
			const column = Math.min(sourceWidth - 1, Math.floor((x + 0.5) / scale));
			return print[row][column];
		}),
	);
}

/** The T-shirt layer's sheet in the knit's tones, with the print on the front of every facing-down frame. */
async function knitSheet(
	manifest: AvatarManifest,
	palette: AvatarPalette,
	url: string,
	knit: Rgb,
	print: (Rgb | null)[][],
): Promise<HTMLCanvasElement> {
	const source = await originalPixels(url, manifest.sheetWidth, manifest.sheetHeight);
	const pixels = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
	const data = pixels.data;
	const reference = palette.palettes[TOP_LAYER].reference;
	const ramp = knitRamp(palette, knit);
	const tones = TONES.map((tone) => ({ from: rgb(reference[tone]), to: ramp[tone] }));

	for (let index = 0; index < data.length; index += 4) {
		if (data[index + 3] === 0) {
			continue;
		}

		const tone = tones.find(({ from }) => from[0] === data[index] && from[1] === data[index + 1] && from[2] === data[index + 2]);

		if (tone) {
			[data[index], data[index + 1], data[index + 2]] = tone.to;
		}
	}

	const fitted = fitPrint(print, FRONT.width, FRONT.height);
	const down = manifest.directionOrder.indexOf('down');
	const outline = rgb(reference.outline);

	if (down >= 0) {
		const width = fitted[0]?.length ?? 0;
		const offsetX = FRONT.x + Math.floor((FRONT.width - width) / 2);
		const offsetY = FRONT.below + Math.floor((FRONT.height - fitted.length) / 2);

		for (let column = 0; column < manifest.columns; column += 1) {
			const frameX = column * manifest.frameWidth;
			const frameY = down * manifest.frameHeight;
			const opaque = (x: number, y: number): boolean => data[((frameY + y) * pixels.width + frameX + x) * 4 + 3] !== 0;
			let collar = 0;

			while (collar < manifest.frameHeight && !opaque(COLLAR_COLUMN, collar)) {
				collar += 1;
			}

			if (collar === manifest.frameHeight) {
				continue;
			}

			for (const below of NECK_LINES.rows) {
				for (let x = NECK_LINES.left; x <= NECK_LINES.right; x += 1) {
					const index = ((frameY + collar + below) * pixels.width + frameX + x) * 4;
					const sourceColor: Rgb = [source.data[index], source.data[index + 1], source.data[index + 2]];

					if (source.data[index + 3] !== 0 && same(sourceColor, outline)) {
						[data[index], data[index + 1], data[index + 2]] = ramp.base;
					}
				}
			}

			fitted.forEach((row, y) => {
				row.forEach((color, x) => {
					const px = offsetX + x;
					const py = collar + offsetY + y;

					// Only on the T-shirt itself, never on the air beside it.
					if (color && py < manifest.frameHeight && opaque(px, py)) {
						const index = ((frameY + py) * pixels.width + frameX + px) * 4;
						[data[index], data[index + 1], data[index + 2]] = color;
					}
				});
			});
		}
	}

	const canvas = document.createElement('canvas');
	canvas.width = pixels.width;
	canvas.height = pixels.height;
	canvas.getContext('2d')?.putImageData(pixels, 0, 0);
	return canvas;
}

/**
 * The avatar's sheet wearing the knit top: its own hair, skin, bottoms and shoes, with the T-shirt in the knit's
 * colour and the embroidery on its front (seen only facing down; from the side and the back it is plain knit).
 */
export async function composeWithShirt(
	manifest: AvatarManifest,
	palette: AvatarPalette,
	config: AvatarConfig,
	resolveUrl: (relativePath: string) => string,
	garment: string,
): Promise<HTMLCanvasElement> {
	const { knit, print } = await readGarment(garment);
	return composeAvatar(manifest, palette, { ...config, top: TOP }, resolveUrl, (layer, url) =>
		layer.paletteGroup === TOP_LAYER ? knitSheet(manifest, palette, url, knit, print) : Promise.resolve(null),
	);
}
