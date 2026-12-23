import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/**
 * The garden bubble jar on its tree stump (`design/jardim/propostas/5-jardim-novos.png`, option 7, painted into the
 * tileset by `design/jardim/bolhas.py`). Now and then a soap bubble leaves the yellow wand's ring and drifts up,
 * swaying, until it pops.
 *
 * The jar is a station used from any side: "soprar bolhas" keeps the avatar still and opens the bubble archery game
 * (`/bolhas/`) in a dialog; closing the dialog lets the avatar walk again (`close`). Under reduced motion no bubble
 * drifts from the wand.
 */
export const GARDEN_BUBBLES_ITEM = 'garden_bubbles';
/** In pixels from the jar's tile top, the line through the stump: an avatar whose feet are above it is behind. */
export const BUBBLES_BASE = 21;
/** In pixels from the tile's top, where the yellow marker's tip points: just above the wand's ring. */
export const BUBBLES_MARKER_TOP = 0;

/** The wand's ring, in pixels from the tile's top-left corner (see `bolhas.py`). */
const RING = { x: 25, y: 6 };
const EVERY_MS: readonly [number, number] = [900, 2200];
const RISE_MS: readonly [number, number] = [1600, 2600];

type Bubble = { x: number; y: number; r: number; age: number; life: number; rise: number; sway: number; phase: number };

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function findGardenBubbles(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_BUBBLES_ITEM);
}

export class GardenBubbles {
	readonly station: Station;
	private readonly graphics: Phaser.GameObjects.Graphics;
	private readonly bubbles: Bubble[] = [];
	private readonly still = reducedMotion();
	private untilNext = 400;
	private removed = false;

	constructor(
		scene: Phaser.Scene,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		/** Above the avatar: the bubbles rise over it. */
		depth: number,
		onChange: (state: StationState) => void,
	) {
		this.graphics = scene.add.graphics();
		this.graphics.setDepth(depth);
		this.station = new Station(
			avatar,
			area,
			() => {
				this.station.setBusy(true);
				avatar.suspend();
			},
			onChange,
			'around',
		);
		scene.events.once('shutdown', () => this.destroy());
	}

	/** The game's dialog closed: the avatar can walk again. */
	close(): void {
		if (!this.station.isBusy) {
			return;
		}

		this.station.setBusy(false);
		this.avatar.resume();
	}

	get isBusy(): boolean {
		return this.station.isBusy;
	}

	update(delta: number, rivals: readonly Station[] = []): void {
		if (this.removed) {
			return;
		}

		this.station.update(rivals);

		if (this.still) {
			return;
		}

		this.untilNext -= delta;

		if (this.untilNext <= 0) {
			this.untilNext = Phaser.Math.Between(EVERY_MS[0], EVERY_MS[1]);
			this.bubbles.push({
				x: this.area.x + RING.x,
				y: this.area.y + RING.y,
				r: Phaser.Math.FloatBetween(1.6, 3.2),
				age: 0,
				life: Phaser.Math.Between(RISE_MS[0], RISE_MS[1]),
				rise: Phaser.Math.Between(22, 36),
				sway: Phaser.Math.FloatBetween(2, 5),
				phase: Math.random() * Math.PI * 2,
			});
		}

		const g = this.graphics;
		g.clear();

		for (let index = this.bubbles.length - 1; index >= 0; index--) {
			const bubble = this.bubbles[index];
			bubble.age += delta;
			const t = bubble.age / bubble.life;

			if (t >= 1) {
				this.bubbles.splice(index, 1);
				continue;
			}

			// It grows out of the ring, drifts up and to the right, swaying, and fades just before it pops.
			const r = bubble.r * Math.min(1, t * 6);
			const x = bubble.x + t * 8 + Math.sin(bubble.phase + t * 7) * bubble.sway;
			const y = bubble.y - bubble.rise * t;
			const alpha = t > 0.85 ? (1 - t) / 0.15 : 1;
			g.lineStyle(1, 0x9fd8ff, alpha);
			g.strokeCircle(x, y, r);
			g.fillStyle(0xffffff, alpha);
			g.fillRect(Math.round(x - r * 0.5), Math.round(y - r * 0.5), 1, 1);
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.graphics.destroy();
	}
}
