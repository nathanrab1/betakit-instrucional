import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/**
 * The garden flower bed right of the entrance (`design/jardim/propostas/5-jardim-novos.png`, option 4, painted into the
 * tileset by `design/jardim/canteiro.py`). Two butterflies, an orange one and a blue one, flutter over it all the
 * time, each on its own loop, flapping their wings.
 *
 * The bed is a station used from any side: "cheirar as flores" keeps the avatar still for `SMELL_MS` while three
 * small pink hearts rise from the flowers to its head and the butterflies leave the bed to circle round it, then
 * fly back. Under reduced motion the butterflies rest on the flowers with open wings, and the hearts simply show
 * above the avatar's head.
 */
export const GARDEN_FLOWERS_ITEM = 'garden_flowers';
/** How long smelling the flowers lasts; the avatar waits. */
export const SMELL_MS = 2200;

const FLAP_MS = 140;
const HEART_TEXTURE = 'garden-flowers-heart';
const HEART_MS = 1100;
const HEART_EVERY_MS = 260;
/** How long a butterfly takes to fly to the avatar's head, or back to the bed. */
const SWAP_MS = 500;

const INK = '#0D0E12';
type Wings = 'open' | 'shut';
/** 9 × 6, seen from above. A ink, O wing, Y wing spot. */
const ART: Record<Wings, readonly string[]> = {
	open: ['.AA...AA.', 'AOOA.AOOA', 'AOOOAOOOA', 'AOYOAOYOA', '.AAA.AAA.', '....A....'],
	shut: ['.........', '...A.A...', '..AOAOA..', '..AYAYA..', '...AAA...', '....A....'],
};
const HEART_ART = ['.A.A.', 'APAPA', 'APPPA', '.APA.', '..A..'];
const KINDS = [
	{ key: 'garden-butterfly-orange', O: '#F29422', Y: '#FAD01D' },
	{ key: 'garden-butterfly-blue', O: '#0254FF', Y: '#BDE6FF' },
];

type Butterfly = {
	sprite: Phaser.GameObjects.Image;
	key: string;
	/** The middle of its loop over the bed, in world pixels. */
	home: { x: number; y: number };
	phase: number;
	/** 0 over the bed, 1 circling the avatar's head. */
	pull: number;
};

function pixelTexture(scene: Phaser.Scene, key: string, art: readonly string[], palette: Record<string, string>): void {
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
			const color = palette[cell];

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

export function findGardenFlowers(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_FLOWERS_ITEM);
}

export class GardenFlowers {
	readonly station: Station;
	private readonly butterflies: Butterfly[];
	private readonly still = reducedMotion();
	private readonly pieces: Phaser.GameObjects.GameObject[] = [];
	private clock = 0;
	private timers: Phaser.Time.TimerEvent[] = [];
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		/** Above the avatar: the butterflies fly over it. */
		private readonly depth: number,
		onChange: (state: StationState) => void,
	) {
		for (const kind of KINDS) {
			const palette = { A: INK, O: kind.O, Y: kind.Y };
			pixelTexture(scene, `${kind.key}-open`, ART.open, palette);
			pixelTexture(scene, `${kind.key}-shut`, ART.shut, palette);
		}

		pixelTexture(scene, HEART_TEXTURE, HEART_ART, { A: INK, P: '#F48FB1' });
		// Over the bed's left and right thirds, a little above the flowers' heads.
		this.butterflies = KINDS.map((kind, index) => {
			const home = { x: area.x + (index === 0 ? 18 : 46), y: area.y + (this.still ? 4 : 2) };
			const sprite = scene.add.image(home.x, home.y, `${kind.key}-open`);
			sprite.setDepth(depth);
			return { sprite, key: kind.key, home, phase: index * 2.4, pull: 0 };
		});
		this.station = new Station(avatar, area, () => this.smell(), onChange, 'around');
		scene.events.once('shutdown', () => this.destroy());
	}

	update(delta: number, rivals: readonly Station[] = []): void {
		if (this.removed) {
			return;
		}

		this.station.update(rivals);

		if (this.still) {
			return;
		}

		this.clock += delta;
		const t = this.clock / 1000;
		const head = this.avatar.pose();

		for (const fly of this.butterflies) {
			const a = t * 1.3 + fly.phase;
			// A wandering figure-eight over the bed, and a small circle round the avatar's head.
			const overBed = { x: fly.home.x + Math.sin(a) * 12, y: fly.home.y + Math.sin(a * 2) * 4 - Math.abs(Math.sin(a * 3.1)) * 3 };
			const round = { x: head.x + Math.cos(a * 2.2) * 12, y: head.y - 50 + Math.sin(a * 2.2) * 4 };
			const x = overBed.x + (round.x - overBed.x) * fly.pull;
			const y = overBed.y + (round.y - overBed.y) * fly.pull;
			fly.sprite.setFlipX(Math.cos(a) < 0);
			fly.sprite.setPosition(Math.round(x), Math.round(y));
			const flap = Math.floor((this.clock + fly.phase * 300) / FLAP_MS) % 2 === 0;
			fly.sprite.setTexture(`${fly.key}-${flap ? 'open' : 'shut'}`);
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();

		for (const timer of this.timers.splice(0)) {
			timer.remove(false);
		}

		for (const fly of this.butterflies) {
			fly.sprite.destroy();
		}

		for (const piece of this.pieces.splice(0)) {
			piece.destroy();
		}
	}

	private smell(): void {
		this.station.setBusy(true);
		this.avatar.suspend();

		if (!this.still) {
			for (const fly of this.butterflies) {
				this.scene.tweens.add({ targets: fly, pull: 1, duration: SWAP_MS, ease: 'Sine.easeInOut' });
				this.scene.tweens.add({ targets: fly, pull: 0, duration: SWAP_MS, delay: SMELL_MS - SWAP_MS, ease: 'Sine.easeInOut' });
			}
		}

		for (let k = 0; k < 3; k++) {
			this.timers.push(this.scene.time.delayedCall(k * HEART_EVERY_MS, () => this.heart(k)));
		}

		this.timers.push(
			this.scene.time.delayedCall(SMELL_MS, () => {
				this.timers = [];
				this.avatar.resume();
				this.station.setBusy(false);
			}),
		);
	}

	/** A small pink heart rises from one of the flowers to the avatar's head, swaying, and fades there. */
	private heart(index: number): void {
		const head = this.avatar.pose();
		const to = { x: head.x + (index - 1) * 7, y: head.y - 52 - index * 4 };
		const from = this.still ? to : { x: this.area.x + 10 + index * 22, y: this.area.y + 4 };
		const heart = this.scene.add.image(from.x, from.y, HEART_TEXTURE);
		heart.setDepth(this.depth + 0.01);
		this.pieces.push(heart);
		const done = () => {
			const at = this.pieces.indexOf(heart);

			if (at >= 0) {
				this.pieces.splice(at, 1);
			}

			heart.destroy();
		};

		if (this.still) {
			this.timers.push(this.scene.time.delayedCall(HEART_MS, done));
			return;
		}

		this.scene.tweens.addCounter({
			from: 0,
			to: 1,
			duration: HEART_MS,
			ease: 'Sine.easeOut',
			onUpdate: (tween) => {
				const t = tween.getValue() ?? 0;
				heart.setPosition(Math.round(from.x + (to.x - from.x) * t + Math.sin(t * Math.PI * 3) * 3), Math.round(from.y + (to.y - from.y) * t));
				heart.setAlpha(t > 0.75 ? (1 - t) / 0.25 : 1);
			},
			onComplete: done,
		});
	}
}
