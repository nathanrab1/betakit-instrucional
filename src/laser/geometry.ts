/**
 * Laser bed geometry. Units are millimetres; the origin is the bed's top-left corner and y grows downward.
 * A contour is a closed path of cubic Bézier segments: [x0, y0, c1x, c1y, c2x, c2y, x1, y1, ...].
 */

export type LaserPiece = {
	id: string;
	label: string;
	/** DXF file in design/laser/ the shape comes from. */
	source: string;
	width: number;
	height: number;
	contours: number[][];
	copiesInSource: number;
};

export type PieceCatalogue = {
	sources: string[];
	units: 'mm';
	pieces: LaserPiece[];
};

export type Rotation = 0 | 90 | 180 | 270;

/** One piece on the bed. A shape can be placed many times; `key` tells the copies apart. */
export type Placement = {
	key: string;
	/** `LaserPiece.id` of the shape. */
	piece: string;
	x: number;
	y: number;
	rotation: Rotation;
};

export type Size = { width: number; height: number };
export type Box = { x: number; y: number; width: number; height: number };

/** Below this, touching edges are not an overlap and a piece on the bed edge is not outside. */
const EPSILON = 0.01;

export function placedSize(piece: Size, rotation: Rotation): Size {
	return rotation === 90 || rotation === 270
		? { width: piece.height, height: piece.width }
		: { width: piece.width, height: piece.height };
}

export function placedBox(piece: Size, placement: Placement): Box {
	return { x: placement.x, y: placement.y, ...placedSize(piece, placement.rotation) };
}

/** Maps a point of the piece (its own top-left origin) onto the bed, turning it clockwise by the placement's rotation. */
export function toBed(piece: Size, placement: Placement, px: number, py: number): [number, number] {
	const { x, y, rotation } = placement;

	switch (rotation) {
		case 90:
			return [x + piece.height - py, y + px];
		case 180:
			return [x + piece.width - px, y + piece.height - py];
		case 270:
			return [x + py, y + piece.width - px];
		default:
			return [x + px, y + py];
	}
}

/** The same mapping as an SVG transform, for drawing the piece in its own coordinates. */
export function svgTransform(piece: Size, placement: Placement): string {
	const { x, y, rotation } = placement;

	switch (rotation) {
		case 90:
			return `translate(${x + piece.height} ${y}) rotate(90)`;
		case 180:
			return `translate(${x + piece.width} ${y + piece.height}) rotate(180)`;
		case 270:
			return `translate(${x} ${y + piece.width}) rotate(270)`;
		default:
			return `translate(${x} ${y})`;
	}
}

export function placeContour(piece: Size, placement: Placement, contour: number[]): number[] {
	const out: number[] = [];

	for (let index = 0; index + 1 < contour.length; index += 2) {
		out.push(...toBed(piece, placement, contour[index], contour[index + 1]));
	}

	return out;
}

export function formatNumber(value: number, decimals = 3): string {
	const fixed = value.toFixed(decimals);
	const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
	return trimmed === '-0' ? '0' : trimmed;
}

/** SVG path data for closed Bézier contours. */
export function pathData(contours: number[][]): string {
	return contours
		.map((contour) => {
			const n = (index: number) => formatNumber(contour[index]);
			let d = `M${n(0)} ${n(1)}`;

			for (let index = 2; index + 5 < contour.length; index += 6) {
				d += `C${n(index)} ${n(index + 1)} ${n(index + 2)} ${n(index + 3)} ${n(index + 4)} ${n(index + 5)}`;
			}

			return `${d}Z`;
		})
		.join('');
}

export function overlaps(a: Box, b: Box): boolean {
	return (
		a.x < b.x + b.width - EPSILON &&
		b.x < a.x + a.width - EPSILON &&
		a.y < b.y + b.height - EPSILON &&
		b.y < a.y + a.height - EPSILON
	);
}

export function outside(box: Box, bed: Size): boolean {
	return box.x < -EPSILON || box.y < -EPSILON || box.x + box.width > bed.width + EPSILON || box.y + box.height > bed.height + EPSILON;
}

/**
 * First free top-left corner for a box of `size`, scanning candidate rows and columns next to the boxes
 * already on the bed (bottom-left packing). Keeps `margin` from the bed edge and `gap` from other boxes.
 */
export function findFreeSpot(size: Size, others: Box[], bed: Size, gap: number, margin: number): { x: number; y: number } | null {
	const xs = [margin, ...others.map((box) => box.x + box.width + gap)];
	const ys = [margin, ...others.map((box) => box.y + box.height + gap)];
	const grown = others.map((box) => ({ x: box.x - gap, y: box.y - gap, width: box.width + gap * 2, height: box.height + gap * 2 }));

	for (const y of [...new Set(ys)].sort((a, b) => a - b)) {
		for (const x of [...new Set(xs)].sort((a, b) => a - b)) {
			const box = { x, y, ...size };

			if (x + size.width > bed.width - margin + EPSILON || y + size.height > bed.height - margin + EPSILON) {
				continue;
			}

			if (!grown.some((other) => overlaps(box, other))) {
				return { x, y };
			}
		}
	}

	return null;
}

export function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), Math.max(min, max));
}
