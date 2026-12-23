import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/**
 * The garden fountain right of the tree (`design/jardim/propostas/5-jardim-novos.png`, option 1, painted into the
 * tileset by `design/jardim/fonte.py`): a round stone basin with a small bowl on a column. The tiles hold the stone
 * and the still water; this module draws the jet, which rises from the bowl and falls back into the basin all the
 * time, drop by drop.
 *
 * The fountain is a station used from any side: "jogar moedinha" tosses a gold coin in an arc from the avatar into
 * the basin, where it splashes, a yellow sparkle rises, and the coin stays on the bottom as a glint. Up to
 * `MAX_COINS` stay; nothing is stored. Under reduced motion the jet stands still and the coin lands at once.
 */
export const GARDEN_FOUNTAIN_ITEM = 'garden_fountain';
/** In pixels from the fountain's top, the line inside its collision: an avatar whose feet are above it is behind. */
export const FOUNTAIN_BASE = 46;
/** In pixels from the fountain's top, where the yellow marker's tip points: just above the jet's highest drops. */
export const FOUNTAIN_MARKER_TOP = 6;
/** How long one toss lasts, from the throw to the sparkle's end; the avatar waits. */
export const TOSS_MS = 1400;

const MAX_COINS = 12;
const COIN_TEXTURE = 'garden-fountain-coin';
const SPARKLE_TEXTURE = 'garden-fountain-sparkle';
/** The jet's spout and the basin's water, in pixels from the fountain's top-left corner (see `fonte.py`). */
const SPOUT = { x: 32, y: 28 };
const WATER = { x: 32, y: 44, rx: 15, ry: 3 };
const DROP_EVERY_MS = 30;
const DROP_MS = 760;
const FLIGHT_MS = 620;
const SPLASH_MS = 360;
const SPARKLE_MS = 520;

const INK = '#0D0E12';
const PALETTE: Record<string, string> = { A: INK, Y: '#FAD01D', G: '#E8C223', W: '#FFF6C2' };
const COIN_ART = ['.AAA.', 'AWYYA', 'AYYGA', 'AYGGA', '.AAA.'];
const SPARKLE_ART = ['...A...', '..AYA..', '.AYWYA.', 'AYWWWYA', '.AYWYA.', '..AYA..', '...A...'];
const DROP_COLORS = [0xd6f0ff, 0x7fc8f8, 0xffffff];

type Drop = { x0: number; y0: number; dx: number; fall: number; rise: number; age: number; color: number };

function pixelTexture(scene: Phaser.Scene, key: string, art: readonly string[]): void {
	if (scene.textures.exists(key)) {
		return;
	}

	const texture = scene.textures.createCanvas(key, art[0].length, art.length);

	if (!texture) {
		return;
	}

	const context = texture.getContext();
	art.forEach((row, y) => {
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

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function findGardenFountain(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_FOUNTAIN_ITEM);
}

export class GardenFountain {
	readonly station: Station;
	/** The jet's drops, and the coins on the bottom, drawn just above the fountain's image. */
	private readonly jet: Phaser.GameObjects.Graphics;
	private readonly drops: Drop[] = [];
	private readonly coins: { x: number; y: number }[] = [];
	private sinceDrop = 0;
	private readonly still = reducedMotion();
	private readonly pieces: Phaser.GameObjects.GameObject[] = [];
	private finish: Phaser.Time.TimerEvent | null = null;
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		onChange: (state: StationState) => void,
	) {
		pixelTexture(scene, COIN_TEXTURE, COIN_ART);
		pixelTexture(scene, SPARKLE_TEXTURE, SPARKLE_ART);
		this.jet = scene.add.graphics();
		this.station = new Station(avatar, area, () => this.toss(), onChange, 'around');

		if (this.still) {
			// A jet frozen mid-air: a few drops along both arcs.
			for (let k = 1; k <= 6; k++) {
				for (const side of [-1, 1]) {
					this.drops.push({ x0: SPOUT.x, y0: SPOUT.y, dx: side * 12, fall: 13, rise: 16, age: (k / 7) * DROP_MS, color: DROP_COLORS[k % 2] });
				}
			}
		}

		this.draw();
		scene.events.once('shutdown', () => this.destroy());
	}

	/** Puts the jet just above the fountain's image, as the image is sorted against the avatar. */
	setDepth(depth: number): void {
		this.jet.setDepth(depth + 0.003);
	}

	update(delta: number, rivals: readonly Station[] = []): void {
		if (this.removed) {
			return;
		}

		this.station.update(rivals);

		if (this.still) {
			return;
		}

		this.sinceDrop += delta;

		while (this.sinceDrop >= DROP_EVERY_MS) {
			this.sinceDrop -= DROP_EVERY_MS;
			// Most drops fall back into the bowl; every other one reaches the basin beyond its rim.
			const far = Math.random() < 0.5;
			this.drops.push({
				x0: SPOUT.x + Phaser.Math.Between(-1, 1),
				y0: SPOUT.y,
				dx: (Math.random() < 0.5 ? -1 : 1) * (far ? Phaser.Math.Between(10, 15) : Phaser.Math.Between(2, 5)),
				fall: far ? Phaser.Math.Between(12, 15) : 1,
				rise: Phaser.Math.Between(15, 20),
				age: 0,
				color: DROP_COLORS[Phaser.Math.Between(0, DROP_COLORS.length - 1)],
			});
		}

		for (const drop of this.drops) {
			drop.age += delta;
		}

		for (let index = this.drops.length - 1; index >= 0; index--) {
			if (this.drops[index].age >= DROP_MS) {
				this.drops.splice(index, 1);
			}
		}

		this.draw();
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.finish?.remove(false);
		this.jet.destroy();

		for (const piece of this.pieces.splice(0)) {
			piece.destroy();
		}
	}

	private draw(): void {
		const g = this.jet;
		g.clear();
		const { x, y } = this.area;

		for (const coin of this.coins) {
			g.fillStyle(0xe8c223, 1);
			g.fillRect(x + coin.x, y + coin.y, 2, 1);
			g.fillStyle(0xfff6c2, 1);
			g.fillRect(x + coin.x, y + coin.y, 1, 1);
		}

		for (const drop of this.drops) {
			const t = drop.age / DROP_MS;
			const px = Math.round(x + drop.x0 + drop.dx * t);
			const py = Math.round(y + drop.y0 + drop.fall * t * t - drop.rise * 4 * t * (1 - t));
			g.fillStyle(drop.color, t > 0.85 ? (1 - t) / 0.15 : 1);
			g.fillRect(px, py, 1, 2);
		}
	}

	private toss(): void {
		this.station.setBusy(true);
		this.avatar.suspend();
		const pose = this.avatar.pose();
		const angle = Math.random() * Math.PI * 2;
		const reach = Math.sqrt(Math.random()) * 0.8;
		const landing = {
			x: Math.round(WATER.x + Math.cos(angle) * WATER.rx * reach),
			y: Math.round(WATER.y + Math.sin(angle) * WATER.ry * reach),
		};
		const target = { x: this.area.x + landing.x, y: this.area.y + landing.y };
		const coin = this.scene.add.image(pose.x, pose.y - 18, COIN_TEXTURE);
		coin.setDepth(this.jet.depth + 0.01);
		this.pieces.push(coin);
		const from = { x: coin.x, y: coin.y };
		const land = () => {
			this.drop(coin);
			this.splash(target.x, target.y);
			this.coins.push(landing);

			if (this.coins.length > MAX_COINS) {
				this.coins.shift();
			}

			this.draw();
		};

		if (this.still) {
			land();
		} else {
			const peak = Math.min(from.y, target.y) - 26;
			this.scene.tweens.addCounter({
				from: 0,
				to: 1,
				duration: FLIGHT_MS,
				onUpdate: (tween) => {
					const t = tween.getValue() ?? 0;
					const line = from.y + (target.y - from.y) * t;
					coin.setPosition(from.x + (target.x - from.x) * t, line - (line - peak) * 4 * t * (1 - t) * 0.9);
					coin.setScale(1 - 0.3 * t);
				},
				onComplete: land,
			});
		}

		this.finish = this.scene.time.delayedCall(TOSS_MS, () => {
			this.finish = null;
			this.avatar.resume();
			this.station.setBusy(false);
		});
	}

	private drop(piece: Phaser.GameObjects.GameObject): void {
		const index = this.pieces.indexOf(piece);

		if (index >= 0) {
			this.pieces.splice(index, 1);
		}

		piece.destroy();
	}

	/** A ring spreads on the water, a few drops jump, and a yellow sparkle rises above the fountain. */
	private splash(x: number, y: number): void {
		const depth = this.jet.depth + 0.01;
		const sparkle = this.scene.add.image(this.area.x + SPOUT.x, this.area.y + 10, SPARKLE_TEXTURE);
		sparkle.setDepth(depth);
		this.pieces.push(sparkle);

		if (this.still) {
			this.scene.time.delayedCall(SPARKLE_MS, () => this.drop(sparkle));
			return;
		}

		const ring = this.scene.add.graphics();
		ring.setDepth(depth);
		this.pieces.push(ring);
		this.scene.tweens.addCounter({
			from: 0,
			to: 1,
			duration: SPLASH_MS,
			onUpdate: (tween) => {
				const t = tween.getValue() ?? 0;
				ring.clear();
				ring.lineStyle(1, 0xffffff, 1 - t);
				ring.strokeEllipse(x + 0.5, y + 0.5, 4 + 10 * t, 2 + 4 * t);
			},
			onComplete: () => this.drop(ring),
		});

		for (let k = 0; k < 4; k++) {
			const spray = this.scene.add.rectangle(x, y, 1, 2, 0xd6f0ff);
			spray.setDepth(depth);
			this.pieces.push(spray);
			this.scene.tweens.add({
				targets: spray,
				x: x + (k - 1.5) * 3,
				y: y - Phaser.Math.Between(4, 8),
				alpha: 0,
				duration: SPLASH_MS,
				ease: 'Quad.easeOut',
				onComplete: () => this.drop(spray),
			});
		}

		sparkle.setScale(0);
		this.scene.tweens.add({
			targets: sparkle,
			scale: 1,
			y: sparkle.y - 8,
			duration: SPARKLE_MS / 2,
			ease: 'Back.easeOut',
			yoyo: false,
			onComplete: () => {
				this.scene.tweens.add({ targets: sparkle, alpha: 0, y: sparkle.y - 4, duration: SPARKLE_MS / 2, onComplete: () => this.drop(sparkle) });
			},
		});
	}
}
