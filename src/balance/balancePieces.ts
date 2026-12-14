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
 * Grippy and calm, so stacking is easier: full friction, a high friction at rest (a piece holds before it slides),
 * and air friction that spends the energy of a bump or a sway.
 */
const OPTIONS = { friction: 1, frictionStatic: 2, frictionAir: 0.05, restitution: 0, density: 0.002, slop: 0.02, label: 'piece' };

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

const SHAPES: (() => { body: MatterJS.BodyType; outline: Point[] })[] = [
	// A long bar and a brick.
	() => rectangle(56, 10),
	() => rectangle(36, 16),
	// A square.
	() => rectangle(22, 22),
	// A triangle, point up.
	() =>
		convex([
			{ x: -16, y: 13 },
			{ x: 16, y: 13 },
			{ x: 0, y: -13 },
		]),
	// A trapezium, wide side down.
	() =>
		convex([
			{ x: -20, y: 8 },
			{ x: 20, y: 8 },
			{ x: 12, y: -8 },
			{ x: -12, y: -8 },
		]),
	// An L: a foot and an upright on its left.
	() =>
		compound(
			[box(0, 24, 36, 12), box(0, 0, 12, 24)],
			[
				{ x: 0, y: 0 },
				{ x: 12, y: 0 },
				{ x: 12, y: 24 },
				{ x: 36, y: 24 },
				{ x: 36, y: 36 },
				{ x: 0, y: 36 },
			],
		),
	// A bridge: a deck on two legs.
	() =>
		compound(
			[box(0, 0, 44, 10), box(0, 10, 10, 14), box(34, 10, 10, 14)],
			[
				{ x: 0, y: 0 },
				{ x: 44, y: 0 },
				{ x: 44, y: 24 },
				{ x: 34, y: 24 },
				{ x: 34, y: 10 },
				{ x: 10, y: 10 },
				{ x: 10, y: 24 },
				{ x: 0, y: 24 },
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
