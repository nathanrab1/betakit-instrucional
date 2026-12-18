/**
 * The physics of the balance game, seen from the side: a small base standing on the floor and the pieces stacked on
 * it. Uses the Matter.js bundled with Phaser, so no other library is needed. Lengths are in the game's logical
 * pixels (`WIDTH` × `HEIGHT`), y down. A piece touching the floor ends the round.
 */

import Phaser from 'phaser';
import { pieceContains, randomPiece, type Piece } from './balancePieces';

const Matter = (Phaser.Physics.Matter as unknown as { Matter: typeof MatterJS }).Matter;
const { Bodies, Body, Composite, Engine, Events } = Matter;

export const WIDTH = 320;
export const HEIGHT = 240;
/** The top of the floor. */
export const FLOOR_Y = 226;
/** The base: a small block standing on the floor, its top `BASE_TOP`; as wide as the pieces are big (1.5 times its first 72). */
export const BASE = { x: WIDTH / 2, width: 108, top: 160 };
/** Where a new piece waits to be picked up. */
export const SPAWN = { x: WIDTH / 2, y: 30 };
/** The gap kept between a held piece and the top of the stack, so it is never let go inside another piece. */
const HOLD_GAP = 3;
/** Physics steps per second, run at a fixed rate whatever the screen's frame rate. */
const STEP = 1000 / 60;
/** A piece moving slower than this (pixels per step, radians per step) counts as still. */
const STILL_SPEED = 0.06;
const STILL_TURN = 0.004;
/** The stack must stay still this long (ms) before the next piece appears. */
const STILL_TIME = 400;

/** One press of a turn button or one notch of the mouse wheel turns the waiting piece this much. */
export const TURN_STEP = Math.PI / 12;

export type Phase = 'holding' | 'falling' | 'over';

/** What happened, for the sounds: a touch (`strength` 0–1), a piece come to rest, or the round lost. */
export type BalanceEvent = { kind: 'touch'; strength: number } | { kind: 'settled' } | { kind: 'fell' };

/** A touch at this speed (pixels per step) or faster is as loud as a touch gets. */
const LOUDEST_TOUCH = 4;
/** Touches slower than this make no sound: a piece resting against another. */
const QUIETEST_TOUCH = 0.4;

export class BalanceWorld {
	/**
	 * More solver passes than Matter's default (6 and 4) settle a stack's contacts more firmly; sleeping stops a piece
	 * that has barely moved for a while, so a stack cannot tremble forever. A new touch wakes it.
	 */
	readonly engine = Engine.create({ positionIterations: 10, velocityIterations: 8, enableSleeping: true });
	/** The engine's world, typed as the composite it is (Phaser's Matter types call it a separate `World`). */
	private readonly world = this.engine.world as unknown as MatterJS.CompositeType & { gravity: { scale: number } };
	readonly base: MatterJS.BodyType;
	readonly floor: MatterJS.BodyType;
	/** Pieces let go, oldest first. */
	readonly pieces: Piece[] = [];
	/** The piece waiting or being dragged: not yet in the physics world. */
	held: Piece | null = null;
	phase: Phase = 'holding';
	/** Pieces let go that came to rest on the stack: the score. */
	stacked = 0;
	private stillFor = 0;
	private leftover = 0;

	constructor(private readonly onEvent: (event: BalanceEvent) => void = () => {}) {
		this.world.gravity.scale = 0.0008;
		this.base = Bodies.rectangle(BASE.x, (BASE.top + FLOOR_Y) / 2, BASE.width, FLOOR_Y - BASE.top, { isStatic: true, friction: 1, label: 'base' });
		// Wide, so a piece flung far off the screen still lands on it.
		this.floor = Bodies.rectangle(WIDTH / 2, FLOOR_Y + 50, WIDTH * 8, 100, { isStatic: true, label: 'floor' });
		Composite.add(this.world, this.floor);
		Composite.add(this.world, this.base);
		Events.on(this.engine, 'collisionStart', (event) => {
			for (const pair of event.pairs) {
				if (this.phase === 'over') {
					return;
				}

				if (pair.bodyA === this.floor || pair.bodyB === this.floor) {
					this.phase = 'over';
					this.onEvent({ kind: 'fell' });
					return;
				}

				// A compound piece touches by its parts; the speed is its whole body's.
				const whole = (body: unknown) => (body as MatterJS.BodyType).parent ?? (body as MatterJS.BodyType);
				const speed = Math.max(whole(pair.bodyA).speed, whole(pair.bodyB).speed);

				if (speed >= QUIETEST_TOUCH) {
					this.onEvent({ kind: 'touch', strength: Math.min(1, speed / LOUDEST_TOUCH) });
				}
			}
		});
		this.spawn();
	}

	/** A new piece waiting at the top. */
	private spawn(): void {
		this.held = randomPiece(SPAWN.x, SPAWN.y);
		this.phase = 'holding';
		this.moveHeld(SPAWN.x, SPAWN.y);
	}

	/** Whether the point is on the waiting piece. */
	hits(x: number, y: number): boolean {
		return this.held !== null && pieceContains(this.held, x, y);
	}

	/** Moves the waiting piece to (x, y), kept on the screen and above the stack. */
	moveHeld(x: number, y: number): void {
		const piece = this.held?.body;

		if (!piece) {
			return;
		}

		const halfWidth = (piece.bounds.max.x - piece.bounds.min.x) / 2;
		const below = piece.bounds.max.y - piece.position.y;
		const above = piece.position.y - piece.bounds.min.y;
		const lowest = Math.min(this.stackTop(x - halfWidth, x + halfWidth), FLOOR_Y) - HOLD_GAP - below;
		Body.setPosition(piece, {
			x: Math.min(WIDTH - halfWidth, Math.max(halfWidth, x)),
			y: Math.max(above, Math.min(lowest, y)),
		});
	}

	/** The highest point of the base and the pieces between `left` and `right`. */
	private stackTop(left: number, right: number): number {
		let top = Infinity;

		for (const body of [this.base, ...this.pieces.map((piece) => piece.body)]) {
			if (body.bounds.max.x > left && body.bounds.min.x < right) {
				top = Math.min(top, body.bounds.min.y);
			}
		}

		return top;
	}

	/** Lets go of the waiting piece where it is: it starts to fall. */
	drop(): void {
		if (!this.held || this.phase !== 'holding') {
			return;
		}

		Composite.add(this.world, this.held.body);
		this.pieces.push(this.held);
		this.held = null;
		this.phase = 'falling';
		this.stillFor = 0;
	}

	/** Advances the physics by `ms`; once a dropped piece and the stack are still, the next piece appears. */
	update(ms: number): void {
		if (this.phase === 'over') {
			return;
		}

		this.leftover = Math.min(this.leftover + ms, STEP * 5);

		while (this.leftover >= STEP) {
			Engine.update(this.engine, STEP);
			this.leftover -= STEP;

			if (this.isOver()) {
				return;
			}
		}

		if (this.phase === 'falling') {
			const still = this.pieces.every(
				({ body }) => body.isSleeping || (body.speed < STILL_SPEED && Math.abs(body.angularSpeed) < STILL_TURN),
			);
			this.stillFor = still ? this.stillFor + ms : 0;

			if (this.stillFor >= STILL_TIME) {
				this.stacked = this.pieces.length;
				this.onEvent({ kind: 'settled' });
				this.spawn();
			}
		}
	}

	/** Turns the waiting piece to `angle` (radians), keeping it above the stack. */
	turnHeldTo(angle: number): void {
		if (!this.held || this.phase !== 'holding') {
			return;
		}

		Body.setAngle(this.held.body, angle);
		this.moveHeld(this.held.body.position.x, this.held.body.position.y);
	}

	/** Turns the waiting piece by `steps` × `TURN_STEP`, clockwise for a positive count. */
	turnHeld(steps: number): void {
		if (this.held) {
			this.turnHeldTo(this.held.body.angle + steps * TURN_STEP);
		}
	}

	/** Read again after a step: the collision handler may have ended the round. */
	private isOver(): boolean {
		return this.phase === 'over';
	}

	destroy(): void {
		Events.off(this.engine, 'collisionStart', undefined as unknown as () => void);
		Engine.clear(this.engine);
	}
}
