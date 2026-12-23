import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/**
 * The garden swing set below the fountain (`design/jardim/propostas/5-jardim-novos.png`, option 12), seen from the side
 * (`propostas/6-balanco-de-lado.png`, option 1): a wooden A painted into the tileset by `design/jardim/balanco.py`. The
 * game draws what moves: the rope hanging from the top of the A, the blue seat at its end, seen edge-on, and the avatar
 * sitting on it in profile (the avatar sheets' swing frames).
 *
 * The swing is a station used from any side: "balançar" sits the avatar on the seat, facing right, and swings it left
 * and right, gently at first; the avatar stretches its legs as it swings forward and tucks them as it swings back.
 * "descer" (or E again) slows the swing down and puts the avatar on the grass in front of it. Under reduced motion the
 * avatar just sits on the still seat.
 */
export const GARDEN_SWING_ITEM = 'garden_swing';
/** In pixels from the swing set's top, the line of its legs' feet: an avatar whose feet are above it is behind. */
export const SWING_BASE = 60;
/** In pixels from the top, where the yellow marker's tip points: just above the top of the A. */
export const SWING_MARKER_TOP = 0;

/** In pixels from the swing set's top-left corner (see `balanco.py`): where the rope hangs from, and its length. */
const APEX = { x: 32, y: 5 };
const ROPE_LENGTH = 46;
/** The seat seen edge-on: its length, and how far below the rope's end it hangs, under the rider's thighs. */
const SEAT_LENGTH = 12;
const SEAT_DROP = 2;
/** The swing's widest angle (radians), one back-and-forth (seconds), and how long it takes to start and to stop. */
const SWING = 0.42;
const PERIOD = 1.9;
const START = 1.4;
const STOP = 0.9;
/**
 * In the swing frames (see the avatar generator's `SitPose`): where the rope meets the seat, under the thighs, and the
 * rows of the hands holding the rope, which the rope passes in front of.
 */
const SEAT_AT = { x: 20, y: 39 };
const HANDS = { top: 31, bottom: 34 };
/** Where the avatar lands when it gets down, in front of the swing set, from its top-left corner. */
const LANDING = { x: 32, y: 72 };

const ROPE = 0xe8d9b0;
const SEAT = 0x0254ff;
const SEAT_DARK = 0x0a3aa8;
const INK = 0x0d0e12;

type Ride = 'off' | 'on' | 'stopping';

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function findGardenSwing(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_SWING_ITEM);
}

export class GardenSwing {
	readonly station: Station;
	/** Behind the rider: the rope and the seat. In front of it: the short stretch of rope across its hands. */
	private readonly back: Phaser.GameObjects.Graphics;
	private readonly front: Phaser.GameObjects.Graphics;
	private rider: Phaser.GameObjects.Image | null = null;
	private ride: Ride = 'off';
	/** Seconds since the ride began, and how far the swing swings now, 0 to 1 of `SWING`. */
	private clock = 0;
	private strength = 0;
	private readonly still = reducedMotion();
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		/** The avatar's texture and its two swing frames facing right: legs tucked, legs stretched. */
		private readonly sitter: { texture: string; frames: readonly [number, number] },
		onChange: (state: StationState) => void,
	) {
		this.back = scene.add.graphics();
		this.front = scene.add.graphics();
		// Listening before the station does, the E that sits the avatar down is not also taken as "descer".
		window.addEventListener('keydown', this.onKeyDown);
		this.station = new Station(avatar, area, () => this.sit(), onChange, 'around');
		this.draw(0, 0);
		scene.events.once('shutdown', () => this.destroy());
	}

	/** Puts the rope, the seat and the rider just above the swing set's image, as it is sorted against the avatar. */
	setDepth(depth: number): void {
		this.back.setDepth(depth + 0.003);
		this.rider?.setDepth(depth + 0.004);
		this.front.setDepth(depth + 0.005);
	}

	get riding(): boolean {
		return this.ride !== 'off';
	}

	update(delta: number, rivals: readonly Station[] = []): void {
		if (this.removed) {
			return;
		}

		this.station.update(rivals);

		if (this.ride === 'off') {
			return;
		}

		const seconds = delta / 1000;
		this.clock += seconds;

		if (this.ride === 'on') {
			this.strength = Math.min(1, this.strength + seconds / START);
		} else {
			this.strength = Math.max(0, this.strength - seconds / STOP);

			if (this.strength === 0 || this.still) {
				this.getDown();
				return;
			}
		}

		if (this.still) {
			return;
		}

		const phase = (this.clock / PERIOD) * Math.PI * 2;
		const reach = SWING * this.strength;
		// The angle goes as the sine of the phase, so its speed goes as the cosine: above 0, the swing moves right.
		this.draw(reach * Math.sin(phase), reach * Math.cos(phase));
	}

	/** "descer": the swing slows down, and the avatar gets down once it stands still. */
	leave(): void {
		if (this.ride === 'on') {
			this.ride = 'stopping';
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		window.removeEventListener('keydown', this.onKeyDown);
		this.station.destroy();
		this.back.destroy();
		this.front.destroy();
		this.rider?.destroy();
		this.avatar.setHidden(false);
	}

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (this.ride !== 'on' || event.repeat || (event.key !== 'e' && event.key !== 'E')) {
			return;
		}

		const target = event.target as HTMLElement | null;

		if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
			return;
		}

		this.leave();
	};

	private sit(): void {
		this.station.setBusy(true);
		this.avatar.suspend();
		this.ride = 'on';
		this.clock = 0;
		this.strength = 0;
		// The avatar's own sprite waits, hidden, under the seat, so the camera stays on the swing; the rider is a copy.
		const seat = this.seatAt(0);
		this.avatar.place(seat.x, seat.y + 6, 'right');
		this.avatar.setHidden(true);
		this.rider = this.scene.add.image(seat.x, seat.y, this.sitter.texture, this.sitter.frames[0]);
		this.rider.setOrigin(SEAT_AT.x / 32, SEAT_AT.y / 48);
		this.rider.setDepth(this.back.depth + 0.001);
		this.draw(0, 0);
	}

	private getDown(): void {
		this.ride = 'off';
		this.rider?.destroy();
		this.rider = null;
		this.draw(0, 0);
		this.avatar.place(this.area.x + LANDING.x, this.area.y + LANDING.y, 'down');
		this.avatar.setHidden(false);
		this.avatar.resume();
		this.station.setBusy(false);
	}

	/** Where the rope meets the seat at this angle: above 0 the seat is to the right of the top of the A. */
	private seatAt(angle: number): { x: number; y: number } {
		return {
			x: this.area.x + APEX.x + Math.sin(angle) * ROPE_LENGTH,
			y: this.area.y + APEX.y + Math.cos(angle) * ROPE_LENGTH,
		};
	}

	/** Draws the swing at this angle; `speed` above 0 moves it right, forward for the rider, who then stretches its legs. */
	private draw(angle: number, speed: number): void {
		const top = { x: this.area.x + APEX.x, y: this.area.y + APEX.y };
		const seat = this.seatAt(angle);
		const g = this.back;
		g.clear();
		// The rope, one pixel a row, from the top of the A down to the seat.
		g.fillStyle(ROPE, 1);
		const end = { x: seat.x + Math.sin(angle) * SEAT_DROP, y: seat.y + Math.cos(angle) * SEAT_DROP };
		const rows = Math.round(end.y - top.y);

		for (let i = 0; i <= rows; i += 1) {
			g.fillRect(Math.round(top.x + ((end.x - top.x) * i) / rows), Math.round(top.y + i), 1, 1);
		}

		// The seat, edge-on and square to the rope: a short blue board with a dark underside and an ink outline.
		const along = { x: Math.cos(angle), y: -Math.sin(angle) };
		const board = { x: seat.x + Math.sin(angle) * SEAT_DROP, y: seat.y + Math.cos(angle) * SEAT_DROP };
		const points: { x: number; y: number }[] = [];

		for (let i = 0; i < SEAT_LENGTH; i += 1) {
			const k = i - SEAT_LENGTH / 2;
			points.push({ x: Math.round(board.x + along.x * k), y: Math.round(board.y + along.y * k) });
		}

		g.fillStyle(INK, 1);
		for (const p of points) {
			g.fillRect(p.x - 1, p.y - 1, 3, 4);
		}

		for (const p of points) {
			g.fillStyle(SEAT, 1);
			g.fillRect(p.x, p.y, 1, 1);
			g.fillStyle(SEAT_DARK, 1);
			g.fillRect(p.x, p.y + 1, 1, 1);
		}

		const front = this.front;
		front.clear();

		if (!this.rider) {
			return;
		}

		this.rider.setPosition(seat.x, seat.y);
		this.rider.setRotation(-angle);
		this.rider.setFrame(this.sitter.frames[speed > 0.05 ? 1 : 0]);
		// The rope again across the hands, so they hold it: the rows of the hands, measured up the rope from the seat.
		front.fillStyle(ROPE, 1);

		for (let d = SEAT_AT.y - HANDS.bottom; d <= SEAT_AT.y - HANDS.top; d += 1) {
			front.fillRect(Math.round(seat.x - Math.sin(angle) * d), Math.round(seat.y - Math.cos(angle) * d), 1, 1);
		}
	}
}
