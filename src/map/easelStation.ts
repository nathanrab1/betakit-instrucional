import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, findItemTile, type StationRect, type StationState } from './station';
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
/** A hung frame's wood while the avatar stands in front of it, lightened like other furniture there. */
const WOOD_LIT = 0xddaa78;

/** The gray gallery wall's tiles, where frames hang from its top-left corner (`src/painting/galleryWall.ts`). */
export function findGalleryWall(data: unknown): StationRect | null {
	return findItemArea(data, GALLERY_WALL_ITEM);
}

/** The easel's area: its top tile and the tile below it. */
export function findEasel(data: unknown): StationRect | null {
	const top = findItemTile(data, EASEL_ITEM);
	return top ? { x: top.x, y: top.y, width: top.width, height: top.height * 2 } : null;
}

/**
 * The easel in the Criatividade room. Around it, “pintar” opens the painting editor: the avatar waits while
 * it is open. The painting in progress shows small on the easel's canvas, and a painting hung from the editor
 * shows in a frame at one of four spots on the gray gallery wall, to the left of the easel. In front of a hung
 * frame, “ver quadro” shows that painting large (`viewers`): the avatar waits while it is shown.
 */
export class EaselStation {
	readonly station: Station;
	private readonly blank: Phaser.GameObjects.Rectangle;
	private picture: Phaser.GameObjects.Image | null = null;
	private readonly frames: Phaser.GameObjects.Container[] = [];
	/** Each frame's lightened wood, shown while the avatar stands in front of it. */
	private readonly litFrames: Phaser.GameObjects.Graphics[] = [];
	/** The hung paintings by spot, as PNG data URLs. */
	private readonly paintings: (string | null)[] = [];
	/** One station per spot, in front of its frame; it answers only while a painting hangs there. */
	readonly viewers: Station[] = [];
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
		onView: (slot: number, state: StationState) => void = () => {},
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

		for (let slot = 0; wall && slot < WALL_SLOTS; slot += 1) {
			const top = wall.y + FRAME_TOP;
			// From the frame down to the wall's foot, so the feet below the wall reach it, and a tap on the frame walks there.
			const rect = { x: wall.x + slotCenter(slot) - FRAME.width / 2, y: top, width: FRAME.width, height: wall.y + wall.height - top };
			const viewer: Station = new Station(
				avatar,
				rect,
				() => {
					viewer.setBusy(true);
					avatar.suspend();
				},
				(state) => onView(slot, state),
			);
			this.viewers.push(viewer);
			this.paintings.push(null);
		}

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
		if (this.removed) {
			return;
		}

		this.station.update(rivals);
		this.viewers.forEach((viewer, slot) => viewer.update(rivals, this.paintings[slot] !== null));
	}

	/** The frames' stations that have a painting: only these answer, and only these can be a rival's. */
	hungViewers(): Station[] {
		return this.viewers.filter((_, slot) => this.paintings[slot] !== null);
	}

	/** The painting hung at a spot, as a PNG data URL, or null. */
	painting(slot: number): string | null {
		return this.paintings[slot] ?? null;
	}

	/** Lightens a frame's wood while the avatar stands in front of it. */
	setFrameLit(slot: number, lit: boolean): void {
		this.litFrames[slot]?.setVisible(lit);
	}

	/** Puts the large painting away: the avatar can walk again. */
	closeView(): void {
		const viewer = this.viewers.find((station) => station.isBusy);

		if (this.removed || !viewer) {
			return;
		}

		viewer.setBusy(false);
		this.avatar.resume();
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

		this.paintings[slot] = image;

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
			// The lightened wood covers the frame's wood ring only, so the ink lines stay dark.
			const lit = this.scene.add.graphics();
			lit.fillStyle(WOOD_LIT, 1);
			lit.fillRect(1, 1, FRAME.width - 2, FRAME.border - 2);
			lit.fillRect(1, FRAME.height - FRAME.border + 1, FRAME.width - 2, FRAME.border - 2);
			lit.fillRect(1, FRAME.border - 1, FRAME.border - 2, FRAME.height - (FRAME.border - 1) * 2);
			lit.fillRect(FRAME.width - FRAME.border + 1, FRAME.border - 1, FRAME.border - 2, FRAME.height - (FRAME.border - 1) * 2);
			lit.setVisible(this.litFrames[slot]?.visible ?? false);
			this.litFrames[slot] = lit;
			const picture = this.scene.add.image(FRAME.border, FRAME.border, key);
			picture.setOrigin(0, 0);
			picture.setDisplaySize(FRAME.width - FRAME.border * 2, FRAME.height - FRAME.border * 2);
			const container = this.scene.add.container(left, top, [frame, lit, picture]);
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
		this.viewers.forEach((viewer) => viewer.destroy());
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
