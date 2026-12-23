import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/**
 * The garden kite (`design/jardim/propostas/5-jardim-novos.png`, option 13, the diamond kite with its bow tail). Its
 * reel stands on the grass on a stake (painted into the tileset by `design/jardim/pipa.py`); the game draws the kite
 * flying up and to the left of it, swaying in the breeze, its line running down to the reel and its tail of bows
 * fluttering below it, above everything else on the map.
 *
 * The reel is a station used from any side: "soltar pipa" keeps the avatar still and opens the kite game (`/pipa/`)
 * in a dialog; closing the dialog lets the avatar walk again (`close`). Under reduced motion the kite hangs still.
 */
export const GARDEN_KITE_ITEM = 'garden_kite';
/** In pixels from the reel's tile top, the line through the stake's foot: an avatar whose feet are above it is behind. */
export const KITE_BASE = 27;
/** In pixels from the tile's top, where the yellow marker's tip points: just above the reel. */
export const KITE_MARKER_TOP = 6;

/** From the tile's top-left corner: where the line leaves the reel (see `pipa.py`), and where the kite flies from it. */
const LINE_FROM = { x: 11, y: 9 };
const FLIGHT = { x: -40, y: -96 };
/** How far the kite sways (pixels), and how long one sway takes, across and up and down (seconds). */
const SWAY = { x: 9, y: 4 };
const PERIOD = { x: 4.2, y: 2.6 };
const KITE_TEXTURE = 'garden-kite';
/** The kite's drawing: yellow with two blue quarters, a crossed ink frame and an ink outline (11 × 15 px). */
const KITE_ART = [
	'.....K.....',
	'....KYK....',
	'...KYKBK...',
	'..KYYKBBK..',
	'.KYYYKBBBK.',
	'KKKKKKKKKKK',
	'.KBBBKYYYK.',
	'.KBBBKYYYK.',
	'..KBBKYYK..',
	'..KBBKYYK..',
	'...KBKYK...',
	'...KBKYK...',
	'....KKK....',
	'....KKK....',
	'.....K.....',
];
const PALETTE: Record<string, string> = { K: '#0D0E12', Y: '#FAD01D', B: '#0254FF' };
const LINE = 0x5a5a66;
const INK = 0x0d0e12;
const BOWS = [0xe2363a, 0x6d18ff, 0xe2363a];

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function findGardenKite(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_KITE_ITEM);
}

function kiteTexture(scene: Phaser.Scene): void {
	if (scene.textures.exists(KITE_TEXTURE)) {
		return;
	}

	const texture = scene.textures.createCanvas(KITE_TEXTURE, KITE_ART[0].length, KITE_ART.length);
	const context = texture?.getContext();

	if (!texture || !context) {
		return;
	}

	KITE_ART.forEach((row, y) => {
		[...row].forEach((cell, x) => {
			const color = PALETTE[cell];

			if (color) {
				context.fillStyle = color;
				context.fillRect(x, y, 1, 1);
			}
		});
	});
	texture.refresh();
}

export class GardenKite {
	readonly station: Station;
	private readonly kite: Phaser.GameObjects.Image;
	private readonly lines: Phaser.GameObjects.Graphics;
	private readonly still = reducedMotion();
	private clock = 0;
	private removed = false;

	constructor(
		scene: Phaser.Scene,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		/** Above everything on the map, the Foreground included: the kite flies high. */
		depth: number,
		onChange: (state: StationState) => void,
	) {
		kiteTexture(scene);
		this.lines = scene.add.graphics();
		this.lines.setDepth(depth);
		this.kite = scene.add.image(0, 0, KITE_TEXTURE);
		this.kite.setOrigin(0.5, 0.4);
		this.kite.setDepth(depth + 0.001);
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
		this.draw();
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

		if (!this.still) {
			this.clock += delta / 1000;
			this.draw();
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.kite.destroy();
		this.lines.destroy();
	}

	/** The kite where the breeze holds it now, its line sagging down to the reel and its bows fluttering below it. */
	private draw(): void {
		const sway = {
			x: Math.sin((this.clock / PERIOD.x) * Math.PI * 2) * SWAY.x,
			y: Math.sin((this.clock / PERIOD.y) * Math.PI * 2) * SWAY.y,
		};
		const from = { x: this.area.x + LINE_FROM.x, y: this.area.y + LINE_FROM.y };
		const kite = { x: Math.round(from.x + FLIGHT.x + sway.x), y: Math.round(from.y + FLIGHT.y + sway.y) };
		this.kite.setPosition(kite.x, kite.y);
		this.kite.setRotation(sway.x * 0.025);
		const g = this.lines;
		g.clear();
		// The line: a gentle curve from the kite's middle down to the reel, one pixel at a time.
		const middle = { x: (from.x + kite.x) / 2 + 6, y: (from.y + kite.y) / 2 + 10 };
		const steps = Math.ceil(Math.hypot(from.x - kite.x, from.y - kite.y));
		g.fillStyle(LINE, 1);

		for (let k = 0; k <= steps; k += 1) {
			const t = k / steps;
			const x = (1 - t) ** 2 * kite.x + 2 * (1 - t) * t * middle.x + t * t * from.x;
			const y = (1 - t) ** 2 * kite.y + 2 * (1 - t) * t * middle.y + t * t * from.y;
			g.fillRect(Math.round(x), Math.round(y), 1, 1);
		}

		// The tail: three bows on a string hanging from the kite's foot, waving.
		let previous = { x: kite.x, y: kite.y + 9 };

		for (let k = 0; k < BOWS.length; k += 1) {
			const bow = {
				x: previous.x + 3 + Math.round(Math.sin(this.clock * 3 + k * 1.3) * 2),
				y: previous.y + 5,
			};
			g.fillStyle(INK, 1);

			for (let s = 0; s < 5; s += 1) {
				g.fillRect(Math.round(previous.x + ((bow.x - previous.x) * s) / 5), Math.round(previous.y + ((bow.y - previous.y) * s) / 5), 1, 1);
			}

			g.fillRect(bow.x - 3, bow.y - 1, 7, 3);
			g.fillStyle(BOWS[k], 1);
			g.fillRect(bow.x - 2, bow.y, 2, 1);
			g.fillRect(bow.x + 1, bow.y, 2, 1);
			previous = bow;
		}
	}
}
