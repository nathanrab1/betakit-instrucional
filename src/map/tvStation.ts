import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemTile, widenOverItems, type StationRect, type StationState } from './station';

/** Value of the `item` tile property that marks the sofa in front of the TV. */
export const TV_SOFA_ITEM = 'tv_sofa';
/** Value of the `item` tile property of the TV, its rack and the video game. */
export const TV_SET_ITEM = 'tv_retro';

/** Where the seated avatar's feet go, from the sofa's top-left: centred, behind the backrest. */
const SEAT = { x: 48, y: 26 };
/** The backrest and the armrest fronts, drawn over the seated avatar, start this far down the sofa. */
const BACKREST_TOP = 12;
/** On standing up, the avatar's feet return this far below the sofa. */
const STAND_DISTANCE = 16;
const OVERLAY_TEXTURE = 'tv-sofa-backrest';
/** Where the avatar walks before sitting, from the sofa's top-left: in the strip between the TV rack and the sofa. */
const APPROACH = { x: 48, y: -4 };
/** How close, in world pixels, the feet must stop to that spot to sit; a walk cut short sits nowhere. */
const APPROACH_SLACK = 3;
/** The sitting move, in milliseconds: a look at the sofa, the turn to the TV, and the move back into the seat. */
const LOOK_MS = 180;
const TURN_MS = 160;
const SETTLE_MS = 420;
/** After settling, the seated avatar waits this long before the video game screen opens. */
const SEATED_PAUSE_MS = 250;

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The whole sofa: its first tile widened over the sofa tiles beside it. */
export function findTvSofa(data: unknown): StationRect | null {
	const first = findItemTile(data, TV_SOFA_ITEM);
	return first ? widenOverItems(data, first, [TV_SOFA_ITEM]) : null;
}

/** The whole corner, from the top of the TV's row down to the bottom of the sofa, as wide as the sofa. */
export function tvCornerArea(screen: StationRect, sofa: StationRect): StationRect {
	return { x: sofa.x, y: screen.y, width: sofa.width, height: sofa.y + sofa.height - screen.y };
}

/** The TV itself, for its highlight: the two tiles of the set's middle row that hold the TV body. */
export function findTvScreen(data: unknown): StationRect | null {
	const first = findItemTile(data, TV_SET_ITEM);
	return first ? { x: first.x, y: first.y + first.height, width: first.width * 2, height: first.height } : null;
}

/**
 * The TV corner in the Sala / Cozinha. Anywhere around the corner (`area`, the TV with its rack and the sofa),
 * behind the TV included, "jogar videogame" seats the avatar on the sofa, facing the TV,
 * and reports `busy`, while the page shows the video game screen. `standUp` ends the session: the avatar
 * stands below the sofa, facing down, and can walk again. While seated, the backrest is drawn over the avatar.
 */
export class TvStation {
	readonly station: Station;
	private readonly backrest: Phaser.GameObjects.Image | null = null;
	private seated = false;
	/** The avatar is walking to the sofa, or sitting down: the screen opens once it is seated. */
	private approaching = false;
	private sitting = false;
	private readonly timers: Phaser.Time.TimerEvent[] = [];
	private settle: Phaser.Tweens.Tween | null = null;
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		map: Phaser.Tilemaps.Tilemap,
		private readonly sofa: StationRect,
		area: StationRect,
		private readonly avatar: AvatarPresence,
		overlayDepth: number,
		onChange: (state: StationState) => void,
	) {
		if (this.createBackrest(scene, map)) {
			this.backrest = scene.add.image(sofa.x, sofa.y + BACKREST_TOP, OVERLAY_TEXTURE);
			this.backrest.setOrigin(0, 0);
			this.backrest.setDepth(overlayDepth);
			this.backrest.setVisible(false);
		}

		this.station = new Station(avatar, area, () => this.sit(), onChange, 'around');
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	get isSeated(): boolean {
		return this.seated;
	}

	/** `rivals`: stations close by (the Sala's lamp); where both reach the avatar, only the closer one answers. */
	update(rivals: readonly Station[] = []): void {
		if (this.removed) {
			return;
		}

		this.station.update(rivals);

		if (!this.approaching || this.avatar.hasDestination()) {
			return;
		}

		// The walk ended: at the spot in front of the sofa the avatar sits down; cut short by a key or the joystick,
		// it does not.
		this.approaching = false;
		const pose = this.avatar.pose();
		const spot = this.approachSpot();

		if (Math.hypot(pose.x - spot.x, pose.y - spot.y) <= APPROACH_SLACK) {
			this.sitDown();
		}
	}

	standUp(): void {
		if (this.removed || !this.seated) {
			return;
		}

		this.seated = false;
		this.backrest?.setVisible(false);
		this.avatar.place(this.sofa.x + this.sofa.width / 2, this.sofa.y + this.sofa.height + STAND_DISTANCE, 'down');
		this.avatar.resume();
		this.station.setBusy(false);
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.clearTimers();
		this.station.destroy();
		this.backrest?.destroy();
	}

	/**
	 * “jogar videogame”: the avatar walks to the strip in front of the sofa, then sits down (`sitDown`), and only then
	 * the video game screen opens. Without a way there, it sits at once.
	 */
	private sit(): void {
		if (this.approaching || this.sitting || this.seated) {
			return;
		}

		const spot = this.approachSpot();
		const pose = this.avatar.pose();

		if (Math.hypot(pose.x - spot.x, pose.y - spot.y) <= APPROACH_SLACK) {
			this.sitDown();
			return;
		}

		this.avatar.setDestination(spot.x, spot.y);

		if (this.avatar.hasDestination()) {
			this.approaching = true;
			return;
		}

		this.seat();
	}

	/**
	 * In front of the sofa: a look down at it, the turn back to the TV, and a move back and down into the seat, the
	 * backrest drawn over the avatar from the start, so its legs disappear behind it as it sits. Then a short pause and
	 * the screen opens. Reduced motion sits at once.
	 */
	private sitDown(): void {
		this.sitting = true;
		this.avatar.suspend();

		if (reducedMotion()) {
			this.seat();
			return;
		}

		const from = this.avatar.pose();
		const seat = { x: this.sofa.x + SEAT.x, y: this.sofa.y + SEAT.y };
		this.avatar.face('down');
		this.later(LOOK_MS, () => {
			this.avatar.face('up');
			this.later(TURN_MS, () => {
				this.backrest?.setVisible(true);
				this.settle = this.scene.tweens.addCounter({
					from: 0,
					to: 1,
					duration: SETTLE_MS,
					ease: 'Sine.easeInOut',
					onUpdate: (tween) => {
						const t = tween.getValue() ?? 0;
						// A small lift halfway, as the avatar steps back onto the seat.
						const lift = Math.sin(t * Math.PI) * 3;
						this.avatar.place(from.x + (seat.x - from.x) * t, from.y + (seat.y - from.y) * t - lift, 'up');
					},
					onComplete: () => {
						this.settle = null;
						this.later(SEATED_PAUSE_MS, () => this.seat());
					},
				});
			});
		});
	}

	/** Seated: the avatar on the seat behind the backrest, facing the TV, and the station busy, which opens the screen. */
	private seat(): void {
		this.sitting = false;
		this.seated = true;
		this.station.setBusy(true);
		this.avatar.suspend();
		this.avatar.place(this.sofa.x + SEAT.x, this.sofa.y + SEAT.y, 'up');
		this.backrest?.setVisible(true);
	}

	private approachSpot(): { x: number; y: number } {
		return { x: this.sofa.x + APPROACH.x, y: this.sofa.y + APPROACH.y };
	}

	private later(ms: number, run: () => void): void {
		this.timers.push(
			this.scene.time.delayedCall(ms, () => {
				if (!this.removed) {
					run();
				}
			}),
		);
	}

	private clearTimers(): void {
		for (const timer of this.timers) {
			timer.remove(false);
		}

		this.timers.length = 0;
		this.settle?.remove();
		this.settle = null;
	}

	/** Copies the lower part of the sofa tiles, the backrest, into a texture drawn over the seated avatar. */
	private createBackrest(scene: Phaser.Scene, map: Phaser.Tilemaps.Tilemap): boolean {
		if (scene.textures.exists(OVERLAY_TEXTURE)) {
			return true;
		}

		const height = this.sofa.height - BACKREST_TOP;
		const texture = scene.textures.createCanvas(OVERLAY_TEXTURE, this.sofa.width, height);

		if (!texture) {
			return false;
		}

		const context = texture.getContext();

		for (let x = 0; x < this.sofa.width; x += map.tileWidth) {
			const tile = map.getTileAtWorldXY(this.sofa.x + x + 1, this.sofa.y + 1, false, undefined, 'Furniture');
			const tileset = tile?.tileset;
			const coordinates = tile && tileset ? (tileset.getTileTextureCoordinates(tile.index) as { x: number; y: number } | null) : null;
			const source = tileset?.image?.getSourceImage() as CanvasImageSource | undefined;

			if (!tileset || !coordinates || !source) {
				return false;
			}

			context.drawImage(source, coordinates.x, coordinates.y + BACKREST_TOP, tileset.tileWidth, height, x, 0, tileset.tileWidth, height);
		}

		texture.refresh();
		return true;
	}
}
