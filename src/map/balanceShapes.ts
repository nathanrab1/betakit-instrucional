/**
 * The balance game's pieces standing in the middle of the round table: a small white base with a yellow bar on it,
 * and on the bar a blue triangle and a red circle. Pixel art drawn by the game, each shape with a 1 px ink outline,
 * and a lightened copy for while the avatar is close enough to play (the outline stays dark).
 */

/** The drawing's size, in map pixels. */
export const BALANCE_SHAPES_SIZE = { width: 18, height: 18 };

const INK = '#0D0E12';
/** How far the colours move toward white in the lightened copy, as for the furniture's glow. */
const LIGHTEN = 0.2;

type Shape = { inside: (x: number, y: number) => boolean; color: string };

function rect(left: number, top: number, width: number, height: number): Shape['inside'] {
	return (x, y) => x >= left && x < left + width && y >= top && y < top + height;
}

function circle(cx: number, cy: number, radius: number): Shape['inside'] {
	return (x, y) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius * radius;
}

/** A triangle, point up, `width` wide at its base line `bottom` (exclusive) and `height` tall. */
function triangle(left: number, bottom: number, width: number, height: number): Shape['inside'] {
	return (x, y) => {
		const rise = (bottom - y) / height;
		return y < bottom && rise <= 1 && Math.abs(x + 0.5 - (left + width / 2)) <= (width / 2) * (1 - rise);
	};
}

/** The shapes in drawing order, back first, in the drawing's pixels. */
function shapes(): Shape[] {
	return [
		{ inside: rect(3, 12, 12, 6), color: '#FFFFFF' },
		{ inside: rect(0, 9, 18, 4), color: '#FAD01D' },
		{ inside: triangle(1, 10, 11, 10), color: '#0254FF' },
		{ inside: circle(14, 6.5, 3.5), color: '#E2363A' },
	];
}

function lighten(hex: string): string {
	const value = Number.parseInt(hex.slice(1), 16);
	const channel = (shift: number) => {
		const c = (value >> shift) & 255;
		return Math.round(c + (255 - c) * LIGHTEN);
	};
	return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

/** Draws the shapes on a new canvas, lightened for the glow when `lit`. */
export function drawBalanceShapes(lit: boolean): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = BALANCE_SHAPES_SIZE.width;
	canvas.height = BALANCE_SHAPES_SIZE.height;
	const context = canvas.getContext('2d');

	if (!context) {
		return canvas;
	}

	for (const shape of shapes()) {
		for (let y = 0; y < canvas.height; y += 1) {
			for (let x = 0; x < canvas.width; x += 1) {
				if (!shape.inside(x, y)) {
					continue;
				}

				const edge = !shape.inside(x - 1, y) || !shape.inside(x + 1, y) || !shape.inside(x, y - 1) || !shape.inside(x, y + 1);
				context.fillStyle = edge ? INK : lit ? lighten(shape.color) : shape.color;
				context.fillRect(x, y, 1, 1);
			}
		}
	}

	return canvas;
}
