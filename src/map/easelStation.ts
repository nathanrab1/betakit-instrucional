import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemTile, type StationRect, type StationState } from './station';
import { FRAME, FRAME_TOP, GALLERY_WALL_ITEM, NAIL, PAINTING, slotCenter } from '../painting/galleryWall';

/** Value of the `item` tile property that marks the easel (its top tile). */
export const EASEL_ITEM = 'easel';
/** Spots on the wall a painting can hang on. */
export const WALL_SLOTS = 4;

/**
 * The canvas on the easel drawing, in pixels from the easel's top-left. It is always painted white, over the
 * tile art's sketch, and shows only a painting in progress that has not been hung.
 */
const EASEL_CANVAS = { x: 5, y: 9, width: 22, height: 28 };
const INK = 0x0d0e12;
const WOOD = 0xc8894a;
const WHITE = 0xffffff;

/** The gray gallery wall's top-left tile, where frames hang (`src/painting/galleryWall.ts`). */
export function findGalleryWall(data: unknown): StationRect | null {
	return findItemTile(data, GALLERY_WALL_ITEM);
}

/** The easel's area: its top tile and the tile below it. */
export function findEasel(data: unknown): StationRect | null {
	const top = findItemTile(data, EASEL_ITEM);
	return top ? { x: top.x, y: top.y, width: top.width, height: top.height * 2 } : null;
}

/**
 * The easel in the Criatividade room. Around it, “pintar” opens the painting editor: the avatar waits while
 * it is open. The painting in progress shows small on the easel's canvas, and a painting hung from the editor
 * shows in a frame at one of four spots on the gray gallery wall, to the left of the easel.
 */
export class EaselStation {
	readonly station: Station;
	private readonly blank: Phaser.GameObjects.Rectangle;
	private picture: Phaser.GameObjects.Image | null = null;
	private readonly frames: Phaser.GameObjects.Container[] = [];
	private readonly nails: Phaser.GameObjects.Graphics;
	private textures = 0;
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly easel: StationRect,
		private readonly avatar: AvatarPresence,
		private readonly wall: StationRect | null,
		private readonly depth: number,
		onChange: (state: StationState) => void,
	) {
		this.blank = scene.add.rectangle(easel.x + EASEL_CANVAS.x, easel.y + EASEL_CANVAS.y, EASEL_CANVAS.width, EASEL_CANVAS.height, WHITE);
		this.blank.setOrigin(0, 0);
		this.blank.setDepth(depth);
		const nails = scene.add.graphics();
		nails.fillStyle(INK, 1);

		for (let slot = 0; wall && slot < WALL_SLOTS; slot += 1) {
			nails.fillRect(wall.x + slotCenter(slot) - 1, wall.y + NAIL.top, NAIL.size, NAIL.size);
		}

		nails.setDepth(depth - 0.01);
		this.nails = nails;
		this.station = new Station(
			avatar,
			easel,
			() => {
				this.station.setBusy(true);
				avatar.suspend();
			},
			onChange,
			'around',
		);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/** `rivals`: stations whose reach can overlap the easel's; only the closer one answers (see `Station.update`). */
	update(rivals: readonly Station[] = []): void {
		if (!this.removed) {
			this.station.update(rivals);
		}
	}

	/** Ends a painting session: the avatar can walk again. */
	close(): void {
		if (this.removed || !this.station.isBusy) {
			return;
		}

		this.station.setBusy(false);
		this.avatar.resume();
	}

	/** Shows the painting in progress on the easel's canvas; null shows a blank canvas. */
	setPainting(image: string | null): void {
		if (this.removed) {
			return;
		}

		if (!image) {
			this.picture?.setVisible(false);
			return;
		}

		this.load(image, (key) => {
			const x = EASEL_CANVAS.x + (EASEL_CANVAS.width - PAINTING.width) / 2;
			const y = EASEL_CANVAS.y + (EASEL_CANVAS.height - PAINTING.height) / 2;

			if (!this.picture) {
				this.picture = this.scene.add.image(this.easel.x + x, this.easel.y + y, key);
				this.picture.setOrigin(0, 0);
				this.picture.setDepth(this.depth + 0.01);
			} else {
				const old = this.picture.texture.key;
				this.picture.setTexture(key);
				this.forget(old);
			}

			this.picture.setDisplaySize(PAINTING.width, PAINTING.height);
			this.picture.setVisible(true);
		});
	}

	/** Hangs a painting in a frame at a wall spot, replacing whatever hung there. */
	hang(slot: number, image: string): void {
		const wall = this.wall;

		if (this.removed || !wall || slot < 0 || slot >= WALL_SLOTS) {
			return;
		}

		this.load(image, (key) => {
			const previous = this.frames[slot];

			if (previous) {
				const old = (previous.list.find((item) => item instanceof Phaser.GameObjects.Image) as Phaser.GameObjects.Image | undefined)?.texture.key;
				previous.destroy();

				if (old) {
					this.forget(old);
				}
			}

			const left = wall.x + slotCenter(slot) - FRAME.width / 2;
			const top = wall.y + FRAME_TOP;
			const frame = this.scene.add.graphics();
			frame.fillStyle(INK, 0.22);
			frame.fillRect(2, 2, FRAME.width, FRAME.height);
			frame.fillStyle(INK, 1);
			frame.fillRect(0, 0, FRAME.width, FRAME.height);
			frame.fillStyle(WOOD, 1);
			frame.fillRect(1, 1, FRAME.width - 2, FRAME.height - 2);
			frame.fillStyle(INK, 1);
			frame.fillRect(FRAME.border - 1, FRAME.border - 1, FRAME.width - (FRAME.border - 1) * 2, FRAME.height - (FRAME.border - 1) * 2);
			const picture = this.scene.add.image(FRAME.border, FRAME.border, key);
			picture.setOrigin(0, 0);
			picture.setDisplaySize(FRAME.width - FRAME.border * 2, FRAME.height - FRAME.border * 2);
			const container = this.scene.add.container(left, top, [frame, picture]);
			container.setDepth(this.depth);
			this.frames[slot] = container;
		});
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.blank.destroy();
		this.nails.destroy();
		this.picture?.destroy();
		this.frames.forEach((frame) => frame?.destroy());
	}

	/** Adds a PNG data URL as a new texture and calls `ready` with its key once it has loaded. */
	private load(image: string, ready: (key: string) => void): void {
		this.textures += 1;
		const key = `easel-painting-${this.textures}`;
		this.scene.textures.once(`addtexture-${key}`, () => {
			if (!this.removed) {
				ready(key);
			}
		});
		this.scene.textures.addBase64(key, image);
	}

	private forget(key: string): void {
		if (this.scene.textures.exists(key)) {
			this.scene.textures.remove(key);
		}
	}
}
