import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/** Value of the `item` tile property on every tile of the garden tree. */
export const GARDEN_TREE_ITEM = 'garden_tree';
/** How long one watering lasts: the can tilts, pours and comes back. */
export const WATERING_MS = 2400;
/** After this many waterings the tree bears apples. */
export const WATERINGS_FOR_APPLES = 3;
/** How long eating an apple lasts: the page shows the big apple taking its four bites. */
export const EATING_MS = 3600;
/**
 * The trunk's base, from the tree's top-left corner: its collision (`obstacle_012`). Only there is the tree used: the
 * feet must be near it, and a tap on it walks the avatar to it, while a tap on the canopy walks the avatar behind it
 * like anywhere on the grass.
 */
const TRUNK = { x: 52, y: 134, width: 22, height: 16 };
/** In pixels from the tree's top, the line of the trunk's foot: an avatar whose feet are above it is behind the trunk. */
export const TREE_TRUNK_BASE = 149;
/** In pixels from the tree's top, where its lower part begins: the trunk, below the canopy's round clusters. */
export const TREE_LOWER_TOP = 96;

/** The station's state, and what the tree offers: watering, or once the apples have grown, eating one. */
export type TreeState = StationState & {
	/** Apples hang on the tree: the action eats one. */
	apples: boolean;
	/** An apple is being eaten (while `busy`); otherwise a `busy` tree is being watered. */
	eating: boolean;
};

const INK = '#0D0E12';
const CAN_TEXTURE = 'garden-watering-can';
const DROP_TEXTURE = 'garden-water-drop';
const APPLE_TEXTURE = 'garden-apple';
/** The can's tilt while pouring, in radians, toward the tree. */
const CAN_TILT = 0.5;
const DROP_EVERY_MS = 90;
const DROP_FALL = 16;
const DROP_MS = 380;

/**
 * Where the apples hang, in world pixels from the tree's top-left tile corner: on the canopy's clusters, as in the
 * chosen drawing (`design/jardim/propostas/1-arvore.png`, option 3's fruit over option 1's tree).
 */
const APPLE_SPOTS: readonly [number, number][] = [
	[44, 37],
	[77, 27],
	[24, 67],
	[94, 57],
	[61, 77],
	[84, 90],
	[34, 50],
	[107, 77],
	[51, 97],
];

const CAN_ART = [
	'.....AAAA.......',
	'....A....A......',
	'...A......A.....',
	'.AAAAAAAAAAA..AA',
	'.ABBBBBBBBBA.ALA',
	'.ABLBBBBBBBAAABA',
	'.ABLBBBBBBBABBA.',
	'.ABBBBBBBBBBBA..',
	'.ABBBBBBBBBAA...',
	'.ADDDDDDDDDA....',
	'..AAAAAAAAA.....',
];
const DROP_ART = ['.W.', 'WWW', 'WWW', '.W.'];
const APPLE_ART = [
	'....BG..',
	'.AAABAA.',
	'ARHRRRRA',
	'ARHRRRRA',
	'ARRRRRRA',
	'ARRRRRDA',
	'.ARRRDA.',
	'..AAAA..',
];
const PALETTE: Record<string, string> = {
	A: INK,
	B: '#0254FF',
	L: '#5B8CFF',
	D: '#0B2560',
	W: '#8FC2FF',
	R: '#E2363A',
	H: '#FF9A9A',
	G: '#5CC46E',
};
const APPLE_PALETTE: Record<string, string> = { ...PALETTE, B: '#7A4E24', D: '#B02428' };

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

export function findGardenTree(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_TREE_ITEM);
}

/**
 * The garden tree. From any side of its trunk's base, "regar a árvore" waters it: the avatar holds a blue watering can that tilts
 * toward the tree and pours drops for `WATERING_MS`, then puts it away. The third watering makes apples grow on
 * the canopy. Then the action is "comer uma maçã": for `EATING_MS` the page shows a big apple taking four bites,
 * and at the end the apples leave the tree, which can be watered again. Nothing is stored.
 */
export class TreeStation {
	readonly station: Station;
	private waterings = 0;
	private can: Phaser.GameObjects.Image | null = null;
	private pouring: Phaser.Time.TimerEvent | null = null;
	private finish: Phaser.Time.TimerEvent | null = null;
	private readonly apples: Phaser.GameObjects.Image[] = [];
	private eating = false;
	private stationState: StationState = { near: false, busy: false };
	private published = '';
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		/** Above the avatar, below the Foreground layer: the can in the avatar's hands. */
		private readonly canDepth: number,
		/** Above the Foreground layer, where the canopy is drawn. */
		private readonly appleDepth: number,
		private readonly onChange: (state: TreeState) => void,
	) {
		pixelTexture(scene, CAN_TEXTURE, CAN_ART, PALETTE);
		pixelTexture(scene, DROP_TEXTURE, DROP_ART, PALETTE);
		pixelTexture(scene, APPLE_TEXTURE, APPLE_ART, APPLE_PALETTE);
		this.station = new Station(
			avatar,
			{ x: area.x + TRUNK.x, y: area.y + TRUNK.y, width: TRUNK.width, height: TRUNK.height },
			() => (this.apples.length > 0 ? this.eat() : this.water()),
			(state) => {
				this.stationState = state;
				this.publish();
			},
			'around',
		);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	update(rivals: readonly Station[] = []): void {
		if (!this.removed) {
			this.station.update(rivals);
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.pouring?.remove(false);
		this.finish?.remove(false);
		this.can?.destroy();

		for (const apple of this.apples) {
			apple.destroy();
		}
	}

	/** Reports changes only, with what the tree offers. */
	private publish(): void {
		const state: TreeState = { ...this.stationState, apples: this.apples.length > 0, eating: this.eating };
		const key = `${state.near}:${state.busy}:${state.apples}:${state.eating}`;

		if (key === this.published) {
			return;
		}

		this.published = key;
		this.onChange(state);
	}

	private eat(): void {
		this.eating = true;
		this.station.setBusy(true);
		this.avatar.suspend();
		this.publish();
		this.finish = this.scene.time.delayedCall(EATING_MS, () => {
			this.finish = null;
			this.eating = false;
			this.waterings = 0;
			this.dropApples();
			this.avatar.resume();
			this.station.setBusy(false);
			this.publish();
		});
	}

	/** The apples leave the tree, fading, so it can be watered again. */
	private dropApples(): void {
		const apples = this.apples.splice(0);

		for (const apple of apples) {
			if (reducedMotion()) {
				apple.destroy();
			} else {
				this.scene.tweens.add({ targets: apple, alpha: 0, duration: 260, onComplete: () => apple.destroy() });
			}
		}
	}

	private water(): void {
		this.station.setBusy(true);
		this.avatar.suspend();
		const pose = this.avatar.pose();
		// Pour toward the tree's middle: the can is held on that side of the avatar, spout first.
		const direction = pose.x <= this.area.x + this.area.width / 2 ? 1 : -1;
		const can = this.scene.add.image(pose.x + direction * 10, pose.y - 16, CAN_TEXTURE);
		can.setOrigin(0.5, 0.5);
		can.setFlipX(direction < 0);
		can.setDepth(this.canDepth);
		this.can = can;
		const still = reducedMotion();

		if (!still) {
			this.scene.tweens.add({ targets: can, rotation: direction * CAN_TILT, duration: 260, ease: 'Sine.easeOut' });
		}

		const spout = () => ({
			x: can.x + direction * 7 * Math.cos(can.rotation) + 1,
			y: can.y - 4 + direction * 7 * Math.sin(can.rotation) + 3,
		});
		this.pouring = this.scene.time.addEvent({
			delay: DROP_EVERY_MS,
			startAt: still ? DROP_EVERY_MS : 0,
			loop: true,
			callback: () => {
				const from = spout();
				const drop = this.scene.add.image(from.x + Phaser.Math.Between(-1, 1), from.y, DROP_TEXTURE);
				drop.setDepth(this.canDepth);
				this.scene.tweens.add({
					targets: drop,
					y: from.y + DROP_FALL,
					x: from.x + direction * Phaser.Math.Between(1, 4),
					alpha: 0,
					duration: DROP_MS,
					ease: 'Quad.easeIn',
					onComplete: () => drop.destroy(),
				});
			},
		});
		this.finish = this.scene.time.delayedCall(WATERING_MS, () => {
			this.pouring?.remove(false);
			this.pouring = null;
			this.finish = null;
			this.can?.destroy();
			this.can = null;
			this.waterings += 1;

			if (this.waterings === WATERINGS_FOR_APPLES) {
				this.growApples();
			}

			this.avatar.resume();
			this.station.setBusy(false);
		});
	}

	private growApples(): void {
		const still = reducedMotion();
		APPLE_SPOTS.forEach(([x, y], index) => {
			const apple = this.scene.add.image(this.area.x + x, this.area.y + y, APPLE_TEXTURE);
			apple.setDepth(this.appleDepth);
			this.apples.push(apple);

			if (!still) {
				apple.setScale(0);
				this.scene.tweens.add({ targets: apple, scale: 1, duration: 320, delay: index * 110, ease: 'Back.easeOut' });
			}
		});
	}
}
