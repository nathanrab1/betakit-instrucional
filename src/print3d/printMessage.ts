/**
 * The message the 3D printer app sends to the makerspace when it runs inside the Impressão 3D room's computer and
 * an STL has just been saved. The map plays the print on the 3D printer.
 */
export const PRINT_MESSAGE = 'betakit:print-3d';

/** The room inside the printer's glass door where the pieces grow, in pixels: as wide as the door, up to the nozzle. */
export const PRINT_AREA = { width: 30, height: 12 };
/** The app's bed side, in millimetres. */
export const BED_SIDE = 200;
/**
 * Pieces print at twice their scale on the printer: at scale the bed's whole side would span the glass (0.15 printer
 * pixels a millimetre), which left a small piece a dot; doubled, 0.3, its shape shows.
 */
const PIXELS_PER_MM = (2 * PRINT_AREA.width) / BED_SIDE;

/**
 * The pieces seen from the front, already in the printer's pixels: `pixels` holds `width × height` palette indices,
 * row by row from the top, 0 for empty. Each piece has two palette entries, its colour and a slightly darker one,
 * used on every other layer so the print shows its layers.
 */
export type PrintJob = { width: number; height: number; palette: string[]; pixels: number[] };
export type PrintMessage = PrintJob & { type: typeof PRINT_MESSAGE };

export type PrintedPiece = { triangles: Float32Array; x: number; y: number; colour: string };

const HEX = /^#[0-9a-f]{6}$/i;
const MAX_PALETTE = 64;

/**
 * Draws the pieces as seen from the front of the bed, at one fixed scale (`PIXELS_PER_MM`), sitting on its bed and centred;
 * only pieces too tall for the glass shrink to fit it. Pieces further back are drawn first, so the front ones cover them.
 */
export function printSilhouette(pieces: PrintedPiece[]): PrintJob {
	const { width, height } = PRINT_AREA;
	const pixels = new Array<number>(width * height).fill(0);
	const palette: string[] = [];

	if (pieces.length === 0) {
		return { width, height, palette, pixels };
	}

	let left = Infinity;
	let right = -Infinity;
	let top = 0;

	for (const piece of pieces) {
		const values = piece.triangles;

		for (let index = 0; index < values.length; index += 3) {
			left = Math.min(left, values[index] + piece.x);
			right = Math.max(right, values[index] + piece.x);
			top = Math.max(top, values[index + 2]);
		}
	}

	const scale = Math.min(PIXELS_PER_MM, width / Math.max(right - left, 1e-6), height / Math.max(top, 1e-6));
	const offset = (width - (right - left) * scale) / 2;
	const colours = new Map<string, number>();
	const ordered = [...pieces].sort((a, b) => b.y - a.y);

	for (const piece of ordered) {
		let entry = colours.get(piece.colour);

		if (entry === undefined) {
			entry = palette.length + 1;
			colours.set(piece.colour, entry);
			palette.push(piece.colour, darker(piece.colour));
		}

		const values = piece.triangles;
		// Screen pixels: x to the right, row 0 at the top, the bed under the last row.
		const at = (index: number): [number, number] => [
			offset + (values[index] + piece.x - left) * scale,
			height - values[index + 2] * scale,
		];

		for (let start = 0; start < values.length; start += 9) {
			fillTriangle(pixels, width, height, at(start), at(start + 3), at(start + 6), entry);
		}
	}

	// Every other layer, counted from the bed, takes the darker shade.
	for (let row = 0; row < height; row += 1) {
		if ((height - 1 - row) % 2 === 1) {
			for (let column = 0; column < width; column += 1) {
				const value = pixels[row * width + column];

				if (value > 0) {
					pixels[row * width + column] = value + 1;
				}
			}
		}
	}

	return { width, height, palette, pixels };
}

/** The print job in a received message, or null when the message is not a well-formed print. */
export function readPrintJob(data: unknown): PrintJob | null {
	if (typeof data !== 'object' || data === null) {
		return null;
	}

	const message = data as Record<string, unknown>;

	if (message.type !== PRINT_MESSAGE || message.width !== PRINT_AREA.width || message.height !== PRINT_AREA.height) {
		return null;
	}

	const { palette, pixels } = message;

	if (!Array.isArray(palette) || palette.length > MAX_PALETTE || !palette.every((colour) => typeof colour === 'string' && HEX.test(colour))) {
		return null;
	}

	if (
		!Array.isArray(pixels) ||
		pixels.length !== PRINT_AREA.width * PRINT_AREA.height ||
		!pixels.every((value) => Number.isInteger(value) && value >= 0 && value <= palette.length)
	) {
		return null;
	}

	return { width: PRINT_AREA.width, height: PRINT_AREA.height, palette: palette as string[], pixels: pixels as number[] };
}

/** Fills every pixel whose centre lies in the triangle, and the pixels of its corners, so thin parts still show. */
function fillTriangle(
	pixels: number[],
	width: number,
	height: number,
	a: [number, number],
	b: [number, number],
	c: [number, number],
	value: number,
): void {
	const set = (x: number, y: number): void => {
		if (x >= 0 && x < width && y >= 0 && y < height) {
			pixels[y * width + x] = value;
		}
	};

	for (const [x, y] of [a, b, c]) {
		set(Math.min(width - 1, Math.floor(x)), Math.min(height - 1, Math.floor(y)));
	}

	const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

	if (Math.abs(area) < 1e-9) {
		return;
	}

	const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
	const maxX = Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
	const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
	const maxY = Math.min(height - 1, Math.ceil(Math.max(a[1], b[1], c[1])));

	for (let y = minY; y <= maxY; y += 1) {
		for (let x = minX; x <= maxX; x += 1) {
			const px = x + 0.5;
			const py = y + 0.5;
			const w0 = (b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px);
			const w1 = (c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px);
			const w2 = (a[0] - px) * (b[1] - py) - (a[1] - py) * (b[0] - px);

			if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) {
				set(x, y);
			}
		}
	}
}

function darker(hex: string): string {
	const value = Number.parseInt(hex.slice(1), 16);
	const channel = (shift: number) => Math.round(((value >> shift) & 255) * 0.78);
	return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`;
}
