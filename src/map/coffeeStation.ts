import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemTile, type StationRect, type StationState } from './station';

/** Value of the `item` tile property that marks the coffee machine in the Tiled furniture tileset. */
export const COFFEE_MACHINE_ITEM = 'coffee_machine';

const CUP_SHOW_MS = 3000;
const CUP_FADE_IN_MS = 150;
const CUP_FADE_OUT_MS = 400;
const STEAM_FRAME_MS = 320;
/** World pixels between the top of the avatar's head and the cup badge. */
const CUP_GAP = 3;
const CUP_DEPTH = 1002;
const CUP_TEXTURES = ['coffee-cup-0', 'coffee-cup-1'] as const;

export function findCoffeeMachine(data: unknown): StationRect | null {
	return findItemTile(data, COFFEE_MACHINE_ITEM);
}

function cssColor(token: string, fallback: string): string {
	const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
	return raw.startsWith('#') ? raw : fallback;
}

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Brand-yellow tag with a white cup of coffee and an ink outline and hard shadow. Two frames move the steam. */
const CUP_ART = [
	'AAAAAAAAAAAAAAAA.',
	'AYYYYYYYYYYYYYYAA',
	'AYYYY10Y10YYYYYAA',
	'AYYYY01Y01YYYYYAA',
	'AYYYY10Y10YYYYYAA',
	'AYYYY01Y01YYYYYAA',
	'AYYYYYYYYYYYYYYAA',
	'AYYYAAAAAAAYYYYAA',
	'AYYYAEEEEEAYYYYAA',
	'AYYYAWWWWWAWWYYAA',
	'AYYYAWWWWWAYWYYAA',
	'AYYYAWWWWWAWWYYAA',
	'AYYYYAAAAAYYYYYAA',
	'AYYYYYYYYYYYYYYAA',
	'AYYYYYYYYYYYYYYAA',
	'AAAAAAAAAAAAAAAAA',
	'.AAAAAAAAAAAAAAAA',
];

function createCupTextures(scene: Phaser.Scene): void {
	const colors: Record<string, string> = {
		A: cssColor('--color-ink', '#0D0E12'),
		Y: cssColor('--color-yellow', '#FAD01D'),
		W: cssColor('--color-white', '#FFFFFF'),
		E: '#965A3C',
	};

	CUP_TEXTURES.forEach((key, frame) => {
		if (scene.textures.exists(key)) {
			return;
		}

		const texture = scene.textures.createCanvas(key, CUP_ART[0].length, CUP_ART.length);

		if (!texture) {
			throw new Error('Could not create the coffee cup texture.');
		}

		const context = texture.getContext();

		CUP_ART.forEach((row, y) => {
			[...row].forEach((cell, x) => {
				// Steam: frame 0 draws the '0' cells, frame 1 the '1' cells, so the wisps sway by one pixel.
				const color = cell === String(frame) ? colors.W : cell === '0' || cell === '1' ? colors.Y : colors[cell];

				if (color) {
					context.fillStyle = color;
					context.fillRect(x, y, 1, 1);
				}
			});
		});

		texture.refresh();
	});
}

/**
 * The coffee machine on the Copa counter. Its station offers "tomar um café"; drinking shows a steaming
 * cup above the avatar's head for a few seconds.
 */
export class CoffeeStation {
	readonly station: Station;
	private drinking = false;
	private removed = false;
	private readonly cup: Phaser.GameObjects.Image;
	private steamTimer: Phaser.Time.TimerEvent | undefined;
	private hideTimer: Phaser.Time.TimerEvent | undefined;

	constructor(
		private readonly scene: Phaser.Scene,
		machine: StationRect,
		private readonly avatar: AvatarPresence,
		private readonly headHeight: number,
		onChange: (state: StationState) => void,
	) {
		createCupTextures(scene);
		this.cup = scene.add.image(0, 0, CUP_TEXTURES[0]);
		this.cup.setOrigin(0.5, 1);
		this.cup.setDepth(CUP_DEPTH);
		this.cup.setVisible(false);
		this.station = new Station(avatar, machine, () => this.drink(), onChange);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	update(): void {
		if (this.removed) {
			return;
		}

		this.station.update();

		if (this.drinking) {
			this.placeCup();
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.steamTimer?.remove(false);
		this.hideTimer?.remove(false);
		this.scene.tweens.killTweensOf(this.cup);
		this.cup.destroy();
	}

	private drink(): void {
		this.drinking = true;
		this.station.setBusy(true);
		this.placeCup();
		this.scene.tweens.killTweensOf(this.cup);
		this.cup.setTexture(CUP_TEXTURES[0]);
		this.cup.setVisible(true);
		const reduced = reducedMotion();

		if (reduced) {
			this.cup.setAlpha(1);
		} else {
			this.cup.setAlpha(0);
			this.scene.tweens.add({ targets: this.cup, alpha: 1, duration: CUP_FADE_IN_MS });
			let frame = 0;
			this.steamTimer = this.scene.time.addEvent({
				delay: STEAM_FRAME_MS,
				loop: true,
				callback: () => {
					frame = 1 - frame;
					this.cup.setTexture(CUP_TEXTURES[frame]);
				},
			});
		}

		this.hideTimer = this.scene.time.delayedCall(reduced ? CUP_SHOW_MS : CUP_SHOW_MS - CUP_FADE_OUT_MS, () => {
			if (reduced) {
				this.finish();
				return;
			}

			this.scene.tweens.add({
				targets: this.cup,
				alpha: 0,
				duration: CUP_FADE_OUT_MS,
				onComplete: () => {
					this.finish();
				},
			});
		});
	}

	private finish(): void {
		this.steamTimer?.remove(false);
		this.steamTimer = undefined;
		this.hideTimer = undefined;
		this.cup.setVisible(false);
		this.drinking = false;
		this.station.setBusy(false);
	}

	private placeCup(): void {
		const pose = this.avatar.pose();
		this.cup.setPosition(Math.round(pose.x), Math.round(pose.y - this.headHeight - CUP_GAP));
	}
}
