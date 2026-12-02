import { formatNumber, pathData, placeContour, type LaserPiece, type Placement, type Size } from './geometry';

/** A Bézier segment whose handles lie this close to its chord is written as a straight line. */
const STRAIGHT_TOLERANCE = 0.01;
const CURVE_STEPS = 16;

type Placed = { piece: LaserPiece; placement: Placement };

function placedContours({ piece, placement }: Placed): number[][] {
	return piece.contours.map((contour) => placeContour(piece, placement, contour));
}

/** Cut lines only, at real size: one path per piece, hairline black stroke, no fill. */
export function bedToSvg(bed: Size, placed: Placed[]): string {
	const width = formatNumber(bed.width);
	const height = formatNumber(bed.height);
	const copies = new Map<string, number>();
	const paths = placed
		.map((entry) => {
			const copy = (copies.get(entry.piece.id) ?? 0) + 1;
			copies.set(entry.piece.id, copy);
			return `    <path id="${entry.piece.id}-${copy}" d="${pathData(placedContours(entry))}"/>`;
		})
		.join('\n');

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">`,
		'  <g id="corte" fill="none" stroke="#000000" stroke-width="0.1">',
		paths,
		'  </g>',
		'</svg>',
		'',
	].join('\n');
}

function distanceToChord(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
	const dx = x1 - x0;
	const dy = y1 - y0;
	const length = Math.hypot(dx, dy);

	if (length === 0) {
		return Math.hypot(px - x0, py - y0);
	}

	return Math.abs(dy * px - dx * py + x1 * y0 - y1 * x0) / length;
}

/** Closed polyline points for a Bézier contour; straight segments keep only their ends. */
function flatten(contour: number[]): [number, number][] {
	const points: [number, number][] = [[contour[0], contour[1]]];

	for (let index = 0; index + 7 < contour.length; index += 6) {
		const [x0, y0, x1, y1, x2, y2, x3, y3] = contour.slice(index, index + 8);
		const straight =
			distanceToChord(x1, y1, x0, y0, x3, y3) <= STRAIGHT_TOLERANCE &&
			distanceToChord(x2, y2, x0, y0, x3, y3) <= STRAIGHT_TOLERANCE;
		const steps = straight ? 1 : CURVE_STEPS;

		for (let step = 1; step <= steps; step += 1) {
			const t = step / steps;
			const u = 1 - t;
			points.push([
				u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
				u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
			]);
		}
	}

	const [first, last] = [points[0], points[points.length - 1]];

	if (points.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6) {
		points.pop();
	}

	return points;
}

/** The cut lines as closed polylines in bed millimetres, in cutting order: piece by piece, outline by outline. */
export function bedToCutPaths(placed: Placed[]): [number, number][][] {
	return placed.flatMap((entry) =>
		placedContours(entry).map((contour) => {
			const points = flatten(contour);
			return [...points, points[0]];
		}),
	);
}

/**
 * DXF R12 (AC1009) in millimetres: every outline is a closed POLYLINE on layer 0, curves flattened to
 * short straight steps. The y axis points up, as DXF expects, so the drawing keeps its on-screen orientation.
 */
export function bedToDxf(bed: Size, placed: Placed[]): string {
	const lines: string[] = [];
	const pair = (code: number, value: string | number) => {
		lines.push(String(code), typeof value === 'number' ? formatNumber(value, 4) : value);
	};

	pair(0, 'SECTION');
	pair(2, 'HEADER');
	pair(9, '$ACADVER');
	pair(1, 'AC1009');
	pair(9, '$INSUNITS');
	pair(70, 4);
	pair(9, '$EXTMIN');
	pair(10, 0);
	pair(20, 0);
	pair(9, '$EXTMAX');
	pair(10, bed.width);
	pair(20, bed.height);
	pair(0, 'ENDSEC');
	pair(0, 'SECTION');
	pair(2, 'ENTITIES');

	for (const entry of placed) {
		for (const contour of placedContours(entry)) {
			pair(0, 'POLYLINE');
			pair(8, '0');
			pair(66, 1);
			pair(70, 1);
			pair(10, 0);
			pair(20, 0);
			pair(30, 0);

			for (const [x, y] of flatten(contour)) {
				pair(0, 'VERTEX');
				pair(8, '0');
				pair(10, x);
				pair(20, bed.height - y);
				pair(30, 0);
			}

			pair(0, 'SEQEND');
			pair(8, '0');
		}
	}

	pair(0, 'ENDSEC');
	pair(0, 'EOF');
	return `${lines.join('\n')}\n`;
}
