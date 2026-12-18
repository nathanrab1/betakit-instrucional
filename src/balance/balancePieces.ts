/**
 * The geometric pieces of the balance game, one drawn at random each time. A piece is a Matter body and the outline
 * it is drawn with, in the body's own frame: around its centre of mass, before any turn. Shapes with a hollow, the L
 * and the bridge, are bodies made of rectangles, and the outline goes round the whole shape.
 */

import Phaser from 'phaser';

const Matter = (Phaser.Physics.Matter as unknown as { Matter: typeof MatterJS }).Matter;
const { Bodies, Body } = Matter;

type Point = { x: number; y: number };

export type PieceColor = 'yellow' | 'blue' | 'purple' | 'red' | 'green';

export type Piece = {
	body: MatterJS.BodyType;
	/** The outline around the centre of mass, before any turn. */
	outline: Point[];
	color: PieceColor;
};

/**
 * Grippy and calm, so stacking is easier: full friction, a very high friction at rest (a piece holds before it
 * slides), and strong air friction that spends the energy of a bump or a sway quickly. Matter's usual slop (the
 * overlap allowed between resting bodies) keeps a stack from trembling as it corrects tiny overlaps.
 */
const OPTIONS = { friction: 1, frictionStatic: 4, frictionAir: 0.1, restitution: 0, density: 0.002, slop: 0.05, label: 'piece' };

/** A box from (left, top) of `width` × `height`, as a Matter rectangle and its corners. */
function box(left: number, top: number, width: number, height: number): MatterJS.BodyType {
	return Bodies.rectangle(left + width / 2, top + height / 2, width, height, OPTIONS);
}

/** A body made of `parts`, drawn as `outline`; both given around (0, 0) and moved to the centre of mass. */
function compound(parts: MatterJS.BodyType[], outline: Point[]): { body: MatterJS.BodyType; outline: Point[] } {
	const body = Body.create({ ...OPTIONS, parts }) as unknown as MatterJS.BodyType;
	const centre = { x: body.position.x, y: body.position.y };
	return { body, outline: outline.map((point) => ({ x: point.x - centre.x, y: point.y - centre.y })) };
}

/** A convex polygon with its corners given around (0, 0). */
function convex(points: Point[]): { body: MatterJS.BodyType; outline: Point[] } {
	const body = Bodies.fromVertices(0, 0, [points], OPTIONS);
	// Matter moves the corners so the centre of mass is the body's position.
	return { body, outline: (body.vertices ?? []).map((vertex) => ({ x: vertex.x - body.position.x, y: vertex.y - body.position.y })) };
}

function rectangle(width: number, height: number): { body: MatterJS.BodyType; outline: Point[] } {
	return convex([
		{ x: -width / 2, y: -height / 2 },
		{ x: width / 2, y: -height / 2 },
		{ x: width / 2, y: height / 2 },
		{ x: -width / 2, y: height / 2 },
	]);
}

/** The shapes, in logical pixels: drawn at 1.5 times their first size, seen closer, on the same screen. */
const SHAPES: (() => { body: MatterJS.BodyType; outline: Point[] })[] = [
	// A long bar and a brick.
	() => rectangle(84, 15),
	() => rectangle(54, 24),
	// A square.
	() => rectangle(33, 33),
	// A triangle, point up.
	() =>
		convex([
			{ x: -24, y: 19.5 },
			{ x: 24, y: 19.5 },
			{ x: 0, y: -19.5 },
		]),
	// A trapezium, wide side down.
	() =>
		convex([
			{ x: -30, y: 12 },
			{ x: 30, y: 12 },
			{ x: 18, y: -12 },
			{ x: -18, y: -12 },
		]),
	// An L: a foot and an upright on its left.
	() =>
		compound(
			[box(0, 36, 54, 18), box(0, 0, 18, 36)],
			[
				{ x: 0, y: 0 },
				{ x: 18, y: 0 },
				{ x: 18, y: 36 },
				{ x: 54, y: 36 },
				{ x: 54, y: 54 },
				{ x: 0, y: 54 },
			],
		),
	// A bridge: a deck on two legs.
	() =>
		compound(
			[box(0, 0, 66, 15), box(0, 15, 15, 21), box(51, 15, 15, 21)],
			[
				{ x: 0, y: 0 },
				{ x: 66, y: 0 },
				{ x: 66, y: 36 },
				{ x: 51, y: 36 },
				{ x: 51, y: 15 },
				{ x: 15, y: 15 },
				{ x: 15, y: 36 },
				{ x: 0, y: 36 },
			],
		),
];

const COLORS: PieceColor[] = ['yellow', 'blue', 'purple', 'red', 'green'];

function pick<T>(list: T[]): T {
	return list[Math.floor(Math.random() * list.length)];
}

/** A random piece with its centre of mass at (x, y). */
export function randomPiece(x: number, y: number): Piece {
	const shape = pick(SHAPES)();
	Body.setPosition(shape.body, { x, y });
	return { body: shape.body, outline: shape.outline, color: pick(COLORS) };
}

/** Whether (x, y) is on the piece, wherever it is and however it is turned. */
export function pieceContains(piece: Piece, x: number, y: number): boolean {
	const { position, angle } = piece.body;
	const dx = x - position.x;
	const dy = y - position.y;
	// The point in the piece's own frame, turned back by its angle.
	const local = { x: dx * Math.cos(angle) + dy * Math.sin(angle), y: -dx * Math.sin(angle) + dy * Math.cos(angle) };

	let inside = false;

	for (let i = 0, j = piece.outline.length - 1; i < piece.outline.length; j = i++) {
		const a = piece.outline[i];
		const b = piece.outline[j];

		if (a.y > local.y !== b.y > local.y && local.x < ((b.x - a.x) * (local.y - a.y)) / (b.y - a.y) + a.x) {
			inside = !inside;
		}
	}

	return inside;
}
