import type { LaserPiece } from './geometry';

/**
 * Fit adjustment for the slots and holes of laser-cut pieces. The outline of a piece keeps its shape: only its
 * slots get narrower or wider about their centre line, and its round holes smaller or larger about their centre.
 */
export type Fit = 'tight' | 'normal' | 'loose';

/** Total change in slot width and hole diameter, in millimetres: each wall moves half of it. */
export const FIT_CHANGE = 0.2;

export const FIT_CHOICES: { value: Fit; label: string; suffix: string }[] = [
	{ value: 'tight', label: 'apertado', suffix: '-apertado' },
	{ value: 'normal', label: 'normal', suffix: '' },
	{ value: 'loose', label: 'solto', suffix: '-solto' },
];

/** Below this, two lengths or directions count as equal. */
const TOLERANCE = 0.01;
/** Contours under this area (mm²) are Illustrator slivers at slot mouths; they move with the nearest mouth. */
const SLIVER_AREA = 1;

type Point = [number, number];

/** A contour as segments: start, two handles and end, where each end is the next segment's start. */
type Segment = { p0: Point; c1: Point; c2: Point; p3: Point };

/** Where each mouth of an adjusted slot was, and how far it moved. */
type Mouth = { at: Point; moved: Point };

function segments(contour: number[]): Segment[] {
	const out: Segment[] = [];

	for (let index = 0; index + 7 < contour.length; index += 6) {
		const [x0, y0, x1, y1, x2, y2, x3, y3] = contour.slice(index, index + 8);
		out.push({ p0: [x0, y0], c1: [x1, y1], c2: [x2, y2], p3: [x3, y3] });
	}

	return out;
}

function flattenSegments(list: Segment[]): number[] {
	const out = [...list[0].p0];

	for (const segment of list) {
		out.push(...segment.c1, ...segment.c2, ...segment.p3);
	}

	return out;
}

function sub(a: Point, b: Point): Point {
	return [a[0] - b[0], a[1] - b[1]];
}

function move(point: Point, by: Point): Point {
	return [point[0] + by[0], point[1] + by[1]];
}

function length(v: Point): number {
	return Math.hypot(v[0], v[1]);
}

function distanceToLine(p: Point, a: Point, b: Point): number {
	const d = sub(b, a);
	const size = length(d);
	return size === 0 ? length(sub(p, a)) : Math.abs(d[1] * p[0] - d[0] * p[1] + b[0] * a[1] - b[1] * a[0]) / size;
}

function straight(segment: Segment): boolean {
	return (
		distanceToLine(segment.c1, segment.p0, segment.p3) <= TOLERANCE &&
		distanceToLine(segment.c2, segment.p0, segment.p3) <= TOLERANCE
	);
}

function contourArea(contour: number[]): number {
	let area = 0;

	for (const s of segments(contour)) {
		area += s.p0[0] * s.p3[1] - s.p3[0] * s.p0[1];
	}

	return Math.abs(area) / 2;
}

function bezier(segment: Segment, t: number): Point {
	const u = 1 - t;
	const a = u * u * u;
	const b = 3 * u * u * t;
	const c = 3 * u * t * t;
	const d = t * t * t;
	return [
		a * segment.p0[0] + b * segment.c1[0] + c * segment.c2[0] + d * segment.p3[0],
		a * segment.p0[1] + b * segment.c1[1] + c * segment.c2[1] + d * segment.p3[1],
	];
}

/** The same cubic over [0, s] as a new segment; s above 1 extends the curve past its end. */
function restrict(segment: Segment, s: number): Segment {
	const u = 1 - s;
	const pick = (axis: 0 | 1) => [
		u * segment.p0[axis] + s * segment.c1[axis],
		u * u * segment.p0[axis] + 2 * u * s * segment.c1[axis] + s * s * segment.c2[axis],
	];
	const [c1x, c2x] = pick(0);
	const [c1y, c2y] = pick(1);
	return { p0: segment.p0, c1: [c1x, c1y], c2: [c2x, c2y], p3: bezier(segment, s) };
}

function reverse(segment: Segment): Segment {
	return { p0: segment.p3, c1: segment.c2, c2: segment.c1, p3: segment.p0 };
}

/**
 * Parameter near the end of the curve where its position along `unit` reaches `target`, by bisection between
 * 0.5 and 1.5. Bisection does not need the curve's speed, which is zero at an end whose handle sits on it.
 */
function reach(segment: Segment, unit: Point, target: number): number {
	const offset = (t: number) => {
		const p = bezier(segment, t);
		return p[0] * unit[0] + p[1] * unit[1] - target;
	};
	let low = 0.5;
	let high = 1.5;

	if (offset(low) * offset(high) > 0) {
		return 1;
	}

	for (let step = 0; step < 60; step += 1) {
		const mid = (low + high) / 2;

		if (offset(low) * offset(mid) <= 0) {
			high = mid;
		} else {
			low = mid;
		}
	}

	return (low + high) / 2;
}

/**
 * The outline edge ending at a slot mouth, re-cut so that it ends where it meets the moved wall: trimmed when
 * the wall moves back onto it, extended along its own curve when the wall moves away from it.
 */
function endAtWall(edge: Segment, unit: Point, amount: number): Segment {
	if (straight(edge)) {
		// A straight edge: slide its end along the line itself.
		const span = sub(edge.p3, edge.p0);
		const along = span[0] * unit[0] + span[1] * unit[1];

		if (Math.abs(along) < TOLERANCE) {
			return edge;
		}

		const k = amount / along;
		return straightBetween(edge, edge.p0, [edge.p3[0] + span[0] * k, edge.p3[1] + span[1] * k]);
	}

	const target = edge.p3[0] * unit[0] + edge.p3[1] * unit[1] + amount;
	return restrict(edge, reach(edge, unit, target));
}

/** A straight segment between new ends, with its handles at the same fractions along it as before. */
function straightBetween(segment: Segment, p0: Point, p3: Point): Segment {
	const span = sub(segment.p3, segment.p0);
	const size2 = span[0] * span[0] + span[1] * span[1];
	const fraction = (handle: Point) => {
		if (size2 === 0) {
			return 0;
		}

		const offset = sub(handle, segment.p0);
		return (offset[0] * span[0] + offset[1] * span[1]) / size2;
	};
	const at = (t: number): Point => [p0[0] + (p3[0] - p0[0]) * t, p0[1] + (p3[1] - p0[1]) * t];
	return { p0, c1: at(fraction(segment.c1)), c2: at(fraction(segment.c2)), p3 };
}

/**
 * Slots in an outline: a straight wall, a straight bottom at right angles to it, and a straight wall of the
 * same length running back out, parallel to the first. The bottom is the slot's width. The outline must turn
 * inward into the first wall, so a tab of the same shape sticking out is left alone.
 */
function findSlots(list: Segment[]): { a: number; b: number; c: number; unit: Point }[] {
	const found: { a: number; b: number; c: number; unit: Point }[] = [];
	const count = list.length;
	let signedArea = 0;

	for (const s of list) {
		signedArea += s.p0[0] * s.p3[1] - s.p3[0] * s.p0[1];
	}

	for (let a = 0; a < count; a += 1) {
		const b = (a + 1) % count;
		const c = (a + 2) % count;
		const [wallA, bottom, wallB] = [list[a], list[b], list[c]];

		if (!straight(wallA) || !straight(bottom) || !straight(wallB)) {
			continue;
		}

		const va = sub(wallA.p3, wallA.p0);
		const vb = sub(bottom.p3, bottom.p0);
		const vc = sub(wallB.p3, wallB.p0);
		const la = length(va);
		const lb = length(vb);
		const lc = length(vc);

		if (la === 0 || lb === 0 || Math.abs(la - lc) > TOLERANCE * 10 || la <= lb) {
			continue;
		}

		const ua: Point = [va[0] / la, va[1] / la];
		const ub: Point = [vb[0] / lb, vb[1] / lb];
		const uc: Point = [vc[0] / lc, vc[1] / lc];
		const square = Math.abs(ua[0] * ub[0] + ua[1] * ub[1]) < TOLERANCE && Math.abs(uc[0] * ub[0] + uc[1] * ub[1]) < TOLERANCE;
		const opposite = ua[0] * uc[0] + ua[1] * uc[1] < -1 + TOLERANCE;
		// Tangent of the outline arriving at the mouth; turning inward into the wall means a notch.
		const edge = list[(a - 1 + count) % count];
		const arriving = sub(edge.p3, length(sub(edge.p3, edge.c2)) > 0 ? edge.c2 : edge.p0);
		const inward = (arriving[0] * ua[1] - arriving[1] * ua[0]) * signedArea > 0;

		if (square && opposite && inward) {
			found.push({ a, b, c, unit: ub });
		}
	}

	return found;
}

/** Narrows (negative change) or widens (positive) each slot of an outline about its centre line. */
function adjustOutline(contour: number[], change: number): { contour: number[]; mouths: Mouth[] } {
	const list = segments(contour);
	const mouths: Mouth[] = [];
	const count = list.length;
	// To narrow, the first wall moves along the bottom's direction and the second wall against it.
	const half = -change / 2;

	for (const { a, b, c, unit } of findSlots(list)) {
		const ia = (a - 1 + count) % count;
		const ic = (c + 1) % count;
		const mouthA = list[a].p0;
		const mouthB = list[c].p3;
		const shiftA: Point = [unit[0] * half, unit[1] * half];
		const shiftB: Point = [-shiftA[0], -shiftA[1]];
		// Each mouth moves along the outline edge it sits on, following that edge's own curve, until it meets
		// the moved wall, so the outline keeps its shape even where it meets the slot at an angle.
		const edgeA = endAtWall(list[ia], unit, half);
		const edgeB = reverse(endAtWall(reverse(list[ic]), unit, -half));

		list[ia] = edgeA;
		list[ic] = edgeB;
		list[a] = straightBetween(list[a], edgeA.p3, move(list[a].p3, shiftA));
		list[b] = straightBetween(list[b], list[a].p3, move(list[b].p3, shiftB));
		list[c] = straightBetween(list[c], list[b].p3, edgeB.p0);
		mouths.push({ at: mouthA, moved: sub(edgeA.p3, mouthA) }, { at: mouthB, moved: sub(edgeB.p0, mouthB) });
	}

	return { contour: flattenSegments(list), mouths };
}

/** A hole drawn as a circle: every on-curve point at the same distance from the centre of its box. */
function circle(contour: number[]): { cx: number; cy: number; radius: number } | null {
	const points = segments(contour).map((s) => s.p0);
	const xs = points.map((p) => p[0]);
	const ys = points.map((p) => p[1]);
	const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
	const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
	const radii = points.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
	const radius = radii.reduce((sum, r) => sum + r, 0) / radii.length;

	if (points.length < 4 || radius === 0 || radii.some((r) => Math.abs(r - radius) > TOLERANCE * 2)) {
		return null;
	}

	return { cx, cy, radius };
}

function scaleAbout(contour: number[], cx: number, cy: number, factor: number): number[] {
	return contour.map((value, index) => (index % 2 === 0 ? cx + (value - cx) * factor : cy + (value - cy) * factor));
}

function shiftContour(contour: number[], by: Point): number[] {
	return contour.map((value, index) => value + by[index % 2]);
}

/** The piece with its slots and holes adjusted for the fit. `normal` returns it unchanged. */
export function fitPiece(piece: LaserPiece, fit: Fit): LaserPiece {
	if (fit === 'normal') {
		return piece;
	}

	const change = fit === 'tight' ? -FIT_CHANGE : FIT_CHANGE;
	const mouths: Mouth[] = [];
	const adjusted = piece.contours.map((contour) => {
		if (contourArea(contour) < SLIVER_AREA) {
			return contour;
		}

		const result = adjustOutline(contour, change);
		mouths.push(...result.mouths);
		return result.contour;
	});

	const contours = adjusted.map((contour, index) => {
		if (contourArea(piece.contours[index]) < SLIVER_AREA) {
			// A sliver moves with the slot mouth nearest to it.
			const start: Point = [contour[0], contour[1]];
			let nearest: Mouth | null = null;

			for (const mouth of mouths) {
				if (!nearest || length(sub(mouth.at, start)) < length(sub(nearest.at, start))) {
					nearest = mouth;
				}
			}

			return nearest ? shiftContour(contour, nearest.moved) : contour;
		}

		const hole = index > 0 ? circle(contour) : null;
		return hole ? scaleAbout(contour, hole.cx, hole.cy, (hole.radius + change / 2) / hole.radius) : contour;
	});

	return { ...piece, contours };
}
