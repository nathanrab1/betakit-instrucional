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
	private removed = false;

	constructor(
		scene: Phaser.Scene,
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

	update(): void {
		if (!this.removed) {
			this.station.update();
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
		this.station.destroy();
		this.backrest?.destroy();
	}

	private sit(): void {
		this.seated = true;
		this.station.setBusy(true);
		this.avatar.suspend();
		this.avatar.place(this.sofa.x + SEAT.x, this.sofa.y + SEAT.y, 'up');
		this.backrest?.setVisible(true);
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
