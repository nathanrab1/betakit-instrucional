/**
 * A small physics for one marble on the pegboard, with no library: a circle under gravity that bounces off and rolls
 * along capsules (the rails and the edges of the pieces, each a segment with a thickness) and circles (pegs, the bell).
 * Lengths are in hole spacings: hole (column, row) is at (column + 1, row + 1), and the board spans 0 to COLUMNS + 1
 * across and 0 to ROWS + 1 down.
 */

import { COLUMNS, DEFAULT_NOTE, ROWS, type BellNote, type MarbleRun, type PieceKind } from './marbleStore';

export const MARBLE_RADIUS = 0.22;
/** Half a rail's thickness: the rails are drawn 0.42 spacings thick. */
const RAIL_RADIUS = 0.21;
/** Gravity, in spacings per second squared: slower than true scale, so the run can be watched. */
const GRAVITY = 30;
const MAX_SPEED = 28;
/** Small steps, so a fast marble never passes through a thin edge. */
export const STEP = 1 / 240;

/** What a touch sounds like: a bell and its note, one of the xylophone's four bars, the trampoline's band, or wood. */
export type Sound = { kind: 'sino'; note: BellNote } | { kind: 'xilofone'; bar: number } | { kind: 'trampolim' } | { kind: 'madeira' };

type Surface = { restitution: number; sound: Sound | null };
type Capsule = Surface & { type: 'capsule'; ax: number; ay: number; bx: number; by: number; radius: number };
type Disc = Surface & { type: 'disc'; x: number; y: number; radius: number };
export type Shape = Capsule | Disc;

/** A cup's inside, to tell when the marble has come to rest in it. */
type Cup = { x: number; y: number; turn: number };
/** The shapes, the cups, and which shapes the marble touched in the last step, so a new touch can sound. */
export type World = { shapes: Shape[]; cups: Cup[]; touching: Set<number> };
export type Marble = { x: number; y: number; vx: number; vy: number };

const WOOD: Surface = { restitution: 0.25, sound: { kind: 'madeira' } };

/** A piece's outline in hole spacings around its hole, before it is turned: capsules as [ax, ay, bx, by, radius]. */
function pieceShapes(kind: PieceKind, note: BellNote = DEFAULT_NOTE): { capsules: [number, number, number, number, number, Surface][]; discs: [number, number, number, Surface][] } {
	const wall = (restitution = 0.3): Surface => ({ restitution, sound: null });

	switch (kind) {
		case 'funil':
			return {
				capsules: [
					[-1.2, -0.9, -0.32, 0.15, 0.06, wall()],
					[-0.32, 0.15, -0.32, 0.9, 0.06, wall()],
					[1.2, -0.9, 0.32, 0.15, 0.06, wall()],
					[0.32, 0.15, 0.32, 0.9, 0.06, wall()],
				],
				discs: [],
			};
		case 'copinho':
			return {
				capsules: [
					[-0.75, -0.6, -0.55, 0.7, 0.06, wall(0.15)],
					[-0.55, 0.7, 0.55, 0.7, 0.06, wall(0.15)],
					[0.55, 0.7, 0.75, -0.6, 0.06, wall(0.15)],
				],
				discs: [],
			};
		case 'sino':
			return { capsules: [], discs: [[0, 0, 0.62, { restitution: 0.5, sound: { kind: 'sino', note } }]] };
		case 'xilofone':
			// Four bars stepping down from left to right, one slope the marble rolls along, each bar sounding its own note.
			return {
				capsules: [0, 1, 2, 3].map((bar): [number, number, number, number, number, Surface] => {
					const left = -1.15 + bar * 0.6;
					const top = -0.68 + bar * 0.15;
					return [left, top, left + 0.6, top + 0.15, 0.05, { restitution: 0.1, sound: { kind: 'xilofone', bar } }];
				}),
				discs: [],
			};
		case 'trampolim':
			return {
				capsules: [[-1.5, 0, 1.5, 0, 0.08, { restitution: 0.95, sound: { kind: 'trampolim' } }]],
				discs: [
					[-1.5, 0, 0.26, WOOD],
					[1.5, 0, 0.26, WOOD],
				],
			};
	}
}

/** The board's shapes from a run: its rails, its pieces turned and placed, and its two sides. */
export function buildWorld(run: MarbleRun): World {
	const shapes: Shape[] = [];
	const cups: Cup[] = [];

	for (const rail of run.rails) {
		shapes.push({ type: 'capsule', ax: rail.from.column + 1, ay: rail.from.row + 1, bx: rail.to.column + 1, by: rail.to.row + 1, radius: RAIL_RADIUS, ...WOOD });
	}

	for (const piece of run.pieces) {
		const angle = (piece.turn * Math.PI) / 4;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		const cx = piece.column + 1;
		const cy = piece.row + 1;
		const place = (x: number, y: number): [number, number] => [cx + x * cos - y * sin, cy + x * sin + y * cos];
		const { capsules, discs } = pieceShapes(piece.kind, piece.note);

		for (const [ax, ay, bx, by, radius, surface] of capsules) {
			const [px, py] = place(ax, ay);
			const [qx, qy] = place(bx, by);
			shapes.push({ type: 'capsule', ax: px, ay: py, bx: qx, by: qy, radius, ...surface });
		}

		for (const [x, y, radius, surface] of discs) {
			const [px, py] = place(x, y);
			shapes.push({ type: 'disc', x: px, y: py, radius, ...surface });
		}

		if (piece.kind === 'copinho') {
			cups.push({ x: cx, y: cy, turn: piece.turn });
		}
	}

	// The board's sides keep the marble on it; past the bottom it falls to the floor.
	const side: Surface = { restitution: 0.3, sound: null };
	shapes.push({ type: 'capsule', ax: 0, ay: -10, bx: 0, by: ROWS + 1, radius: 0.05, ...side });
	shapes.push({ type: 'capsule', ax: COLUMNS + 1, ay: -10, bx: COLUMNS + 1, by: ROWS + 1, radius: 0.05, ...side });
	return { shapes, cups, touching: new Set() };
}

/**
 * Where a marble dropped above a column starts: just under the board's top edge, a hair right of the hole, so it never
 * balances for good on the round end of a rail right below.
 */
export function dropMarble(column: number): Marble {
	return { x: column + 1.02, y: 0.4, vx: 0, vy: 0 };
}

/** Whether the marble sits inside an upright cup (turned at most 45°), so the run has reached its end. */
export function inCup(marble: Marble, world: World): boolean {
	return world.cups.some((cup) => {
		const turn = cup.turn > 4 ? 8 - cup.turn : cup.turn;
		return turn <= 1 && Math.abs(marble.x - cup.x) < 0.6 && marble.y > cup.y - 0.6 && marble.y < cup.y + 0.75;
	});
}

/**
 * Moves the marble one step; returns the sounds of new touches hard enough to hear. A xylophone bar sounds at any new
 * touch, so a marble rolling across the bars plays them one after another.
 */
export function step(marble: Marble, world: World): Sound[] {
	const heard: Sound[] = [];
	marble.vy += GRAVITY * STEP;
	const speed = Math.hypot(marble.vx, marble.vy);

	if (speed > MAX_SPEED) {
		marble.vx = (marble.vx / speed) * MAX_SPEED;
		marble.vy = (marble.vy / speed) * MAX_SPEED;
	}

	marble.x += marble.vx * STEP;
	marble.y += marble.vy * STEP;

	const touching = new Set<number>();

	for (const [index, shape] of world.shapes.entries()) {
		let nx: number;
		let ny: number;
		let reach: number;

		if (shape.type === 'disc') {
			nx = marble.x - shape.x;
			ny = marble.y - shape.y;
			reach = shape.radius + MARBLE_RADIUS;
		} else {
			// The nearest point of the segment to the marble.
			const dx = shape.bx - shape.ax;
			const dy = shape.by - shape.ay;
			const length = dx * dx + dy * dy;
			const t = length > 0 ? Math.min(1, Math.max(0, ((marble.x - shape.ax) * dx + (marble.y - shape.ay) * dy) / length)) : 0;
			nx = marble.x - (shape.ax + t * dx);
			ny = marble.y - (shape.ay + t * dy);
			reach = shape.radius + MARBLE_RADIUS;
		}

		const distance = Math.hypot(nx, ny);

		if (distance >= reach || distance === 0) {
			continue;
		}

		nx /= distance;
		ny /= distance;
		touching.add(index);
		const fresh = !world.touching.has(index);
		// Out of the shape, then the speed into it bounced back by the surface's spring; along it, a little rolling loss.
		marble.x += nx * (reach - distance);
		marble.y += ny * (reach - distance);
		const into = marble.vx * nx + marble.vy * ny;

		if (into < 0) {
			const bounce = into * (1 + shape.restitution);
			marble.vx -= bounce * nx;
			marble.vy -= bounce * ny;
			marble.vx *= 0.999;
			marble.vy *= 0.999;

			if (shape.sound && fresh && (-into > 1.2 || shape.sound.kind === 'xilofone')) {
				heard.push(shape.sound);
			}
		}
	}

	world.touching = touching;
	return heard;
}
