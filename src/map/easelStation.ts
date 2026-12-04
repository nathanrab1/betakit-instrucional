import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemTile, type StationRect, type StationState } from './station';

/** Value of the `item` tile property that marks the easel (its top tile). */
export const EASEL_ITEM = 'easel';
/** Spots on the wall a painting can hang on. */
export const WALL_SLOTS = 4;

/**
 * The canvas on the easel drawing, in pixels from the easel's top-left. It is always painted white, over the
 * tile art's sketch, and shows only a painting in progress that has not been hung.
 */
const EASEL_CANVAS = { x: 5, y: 9, width: 22, height: 28 };
/** The pixel art painting, 18 × 24 squares, shows one pixel per square, centred on that canvas. */
const PAINTING = { width: 18, height: 24 };
/** A hung frame: outer size, and the painting inside its ink and wood border, again one pixel per square. */
const FRAME = { width: PAINTING.width + 8, height: PAINTING.height + 8, border: 4 };
/**
 * Frames hang on the gray gallery wall under the room's top wall line (map tiles 22–29), 2 tiles apart,
 * starting 8 tiles left of the easel. An empty spot shows its nail.
 */
const SLOT_SPACING = 64;
const SLOT_START = -256;
const FRAME_TOP = 6;
const NAIL = { size: 3, top: 18 };

const INK = 0x0d0e12;
const WOOD = 0xc8894a;
const WHITE = 0xffffff;

/** The easel's area: its top tile and the tile below it. */
export function findEasel(data: unknown): StationRect | null {
	const top = findItemTile(data, EASEL_ITEM);
	return top ? { x: top.x, y: top.y, width: top.width, height: top.height * 2 } : null;
}

/**
 * The easel in the Criatividade room. Around it, “pintar” opens the painting editor: the avatar waits while
 * it is open. The painting in progress shows small on the easel's canvas, and a painting hung from the editor
 * shows in a frame at one of four spots on the wall above, to the left of the paint table.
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
		private readonly depth: number,
		onChange: (state: StationState) => void,
	) {
		this.blank = scene.add.rectangle(easel.x + EASEL_CANVAS.x, easel.y + EASEL_CANVAS.y, EASEL_CANVAS.width, EASEL_CANVAS.height, WHITE);
		this.blank.setOrigin(0, 0);
		this.blank.setDepth(depth);
		const nails = scene.add.graphics();
		nails.fillStyle(INK, 1);

		for (let slot = 0; slot < WALL_SLOTS; slot += 1) {
			nails.fillRect(easel.x + SLOT_START + slot * SLOT_SPACING - 1, easel.y + NAIL.top, NAIL.size, NAIL.size);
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

	update(): void {
		if (!this.removed) {
			this.station.update();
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
		if (this.removed || slot < 0 || slot >= WALL_SLOTS) {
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

			const centerX = this.easel.x + SLOT_START + slot * SLOT_SPACING;
			const left = centerX - FRAME.width / 2;
			const top = this.easel.y + FRAME_TOP;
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
