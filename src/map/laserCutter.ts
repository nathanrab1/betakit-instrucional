import Phaser from 'phaser';
import type { LaserCut } from '../laser/cutMessage';
import { findItemTile, type StationRect } from './station';

/** Values of the `item` tile property that mark the laser cutter (its top-left part) and the exhaust fan. */
const LASER_CUTTER_ITEM = 'laser_cutter';
const EXHAUST_FAN_ITEM = 'exhaust_fan';

/** The glass bed inside the laser cutter drawing, in pixels from its top-left tile, inside its ink border. */
const BED = { x: 15, y: 15, width: 45, height: 31 };
/** The cut lines fit inside the wood sheet with this margin. */
const SHEET_MARGIN = 2;
const CUT_MS = 6000;
/** After the cut, the finished lines stay for a moment, then fade. */
const HOLD_MS = 600;
const FADE_MS = 800;
/** The fan keeps turning, and the smoke keeps coming, a little after the laser stops. */
const FAN_AFTER_MS = 1200;
const SMOKE_AFTER_MS = 600;
const REDUCED_SHOW_MS = 2500;

const FAN_FRAMES = 12;
const FAN_FRAME_MS = 50;
/** The blades: a circle around the fan tile's centre. The square housing around it stays still. */
const FAN_RADIUS = 10;
const FAN_TEXTURE = 'laser-exhaust-fan';

const SMOKE_EVERY_MS = 220;
const SMOKE_LIFE_MS = 1800;
/** World pixels per second: the smoke drifts right, along the grass, and slightly up. */
const SMOKE_DRIFT_X = 18;
const SMOKE_DRIFT_Y = -4;

const BURN = 0x5a2d0c;
/** The plywood sheet laid on the glass bed for a cut: wood, a darker edge and a few grain lines. */
const WOOD = 0xe2b97f;
const WOOD_EDGE = 0xb98a4e;
const WOOD_GRAIN = 0xcfa265;
/** Grain lines as [x, y, width] in pixels from the bed's top-left corner. */
const GRAIN: [number, number, number][] = [
	[3, 4, 14],
	[21, 6, 18],
	[5, 11, 22],
	[29, 14, 12],
	[2, 19, 16],
	[19, 22, 20],
	[7, 27, 18],
];
const BEAM = 0xff2b2b;
const BEAM_GLOW = 0xff5050;
const SMOKE_FILL = 0xe4e4e8;
const SMOKE_EDGE = 0x9a9aa2;
/** Above the tile layers and the avatar, below the room labels. */
const SMOKE_DEPTH = 999;

type Puff = { born: number; x: number; y: number };

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Pixels of the cut lines in cutting order, mapped from bed millimetres onto the machine's bed. */
function cutPixels(cut: LaserCut, machine: StationRect): [number, number][] {
	const width = BED.width - SHEET_MARGIN * 2;
	const height = BED.height - SHEET_MARGIN * 2;
	const scale = Math.min(width / cut.width, height / cut.height);
	const left = machine.x + BED.x + SHEET_MARGIN + (width - cut.width * scale) / 2;
	const top = machine.y + BED.y + SHEET_MARGIN + (height - cut.height * scale) / 2;
	const pixels: [number, number][] = [];
	const seen = new Set<string>();

	const add = (x: number, y: number): void => {
		const px = Math.floor(left + x * scale);
		const py = Math.floor(top + y * scale);
		const key = `${px},${py}`;

		if (!seen.has(key)) {
			seen.add(key);
			pixels.push([px, py]);
		}
	};

	for (const path of cut.paths) {
		for (let index = 1; index < path.length; index += 1) {
			const [x0, y0] = path[index - 1];
			const [x1, y1] = path[index];
			const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * scale * 2));

			for (let step = 0; step <= steps; step += 1) {
				add(x0 + ((x1 - x0) * step) / steps, y0 + ((y1 - y0) * step) / steps);
			}
		}
	}

	return pixels;
}

/** Copies the fan tile's blades into a strip of frames, each turned 30° further, pixel by pixel. */
function createFanFrames(scene: Phaser.Scene, tile: Phaser.Tilemaps.Tile): boolean {
	if (scene.textures.exists(FAN_TEXTURE)) {
		return true;
	}

	const tileset = tile.tileset;
	const coordinates = tileset?.getTileTextureCoordinates(tile.index) as { x: number; y: number } | null;
	const source = tileset?.image?.getSourceImage() as CanvasImageSource | undefined;

	if (!tileset || !coordinates || !source) {
		return false;
	}

	const size = tileset.tileWidth;
	const read = document.createElement('canvas');
	read.width = size;
	read.height = size;
	const readContext = read.getContext('2d');

	if (!readContext) {
		return false;
	}

	readContext.drawImage(source, coordinates.x, coordinates.y, size, size, 0, 0, size, size);
	const pixels = readContext.getImageData(0, 0, size, size).data;
	const texture = scene.textures.createCanvas(FAN_TEXTURE, size * FAN_FRAMES, size);

	if (!texture) {
		return false;
	}

	const context = texture.getContext();
	const frame = context.createImageData(size, size);
	const center = size / 2 - 0.5;

	for (let index = 0; index < FAN_FRAMES; index += 1) {
		const angle = (index * Math.PI * 2) / FAN_FRAMES;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		frame.data.fill(0);

		for (let y = 0; y < size; y += 1) {
			for (let x = 0; x < size; x += 1) {
				const dx = x - center;
				const dy = y - center;

				if (dx * dx + dy * dy > FAN_RADIUS * FAN_RADIUS) {
					continue;
				}

				// Nearest source pixel, turned back by the frame's angle, so the frames stay crisp.
				const sx = Math.round(center + dx * cos + dy * sin);
				const sy = Math.round(center - dx * sin + dy * cos);
				const from = (sy * size + sx) * 4;
				const to = (y * size + x) * 4;

				for (let channel = 0; channel < 4; channel += 1) {
					frame.data[to + channel] = pixels[from + channel];
				}
			}
		}

		context.putImageData(frame, index * size, 0);
		texture.add(index, 0, index * size, 0, size, size);
	}

	texture.refresh();
	return true;
}

/**
 * `started` while a show waits for its first frame: the dialog it comes from has just closed and the map, asleep under
 * it (`setCovered`), wakes with its clock moved on, so the show starts from the first frame's time instead of the
 * clock read at once.
 */
const STARTING = -2;

/**
 * The laser cutter at work, after the laser computer saves a cut file: a plywood sheet covers the glass bed,
 * a red beam point traces the cut lines on it and leaves them burnt in, the exhaust fan outside turns, and smoke drifts out of it.
 * The sheet and the finished lines fade away together. Reduced motion shows the sheet with the finished lines
 * only, without the beam, fan or smoke.
 */
export class LaserCutter {
	private readonly beam: Phaser.GameObjects.Graphics;
	private readonly smoke: Phaser.GameObjects.Graphics;
	private readonly fan: Phaser.GameObjects.Image | null = null;
	private pixels: [number, number][] = [];
	private started = -1;
	private reduced = false;
	private puffs: Puff[] = [];
	private nextPuff = 0;
	private removed = false;

	static create(scene: Phaser.Scene, map: Phaser.Tilemaps.Tilemap, mapData: unknown, depth: number): LaserCutter | null {
		const machine = findItemTile(mapData, LASER_CUTTER_ITEM);

		if (!machine) {
			return null;
		}

		const fanRect = findItemTile(mapData, EXHAUST_FAN_ITEM);
		const fanTile = fanRect ? map.getTileAtWorldXY(fanRect.x, fanRect.y, false, undefined, 'Furniture') : null;
		return new LaserCutter(scene, machine, fanRect, fanTile, depth);
	}

	private constructor(
		private readonly scene: Phaser.Scene,
		private readonly machine: StationRect,
		private readonly fanRect: StationRect | null,
		fanTile: Phaser.Tilemaps.Tile | null,
		depth: number,
	) {
		this.beam = scene.add.graphics();
		this.beam.setDepth(depth);
		this.smoke = scene.add.graphics();
		this.smoke.setDepth(SMOKE_DEPTH);

		if (fanRect && fanTile && createFanFrames(scene, fanTile)) {
			this.fan = scene.add.image(fanRect.x, fanRect.y, FAN_TEXTURE, 0);
			this.fan.setOrigin(0, 0);
			this.fan.setDepth(depth);
			this.fan.setVisible(false);
		}

		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/** Starts the cut, or starts it again from the beginning when a new file arrives during one. */
	cut(cut: LaserCut): void {
		if (this.removed) {
			return;
		}

		this.pixels = cutPixels(cut, this.machine);
		this.reduced = reducedMotion();
		this.started = STARTING;
		this.puffs = [];
		this.beam.setAlpha(1);
	}

	update(time: number): void {
		if (this.removed || this.started === -1) {
			return;
		}

		if (this.started === STARTING) {
			this.started = time;
			this.nextPuff = time;
		}

		const elapsed = time - this.started;

		if (this.reduced) {
			this.drawBeam(this.pixels.length, false);

			if (elapsed >= REDUCED_SHOW_MS) {
				this.stop();
			}

			return;
		}

		const cutting = elapsed < CUT_MS;
		const progress = Math.min(1, elapsed / CUT_MS);
		this.drawBeam(Math.ceil(progress * this.pixels.length), cutting);
		const fading = elapsed - CUT_MS - HOLD_MS;
		this.beam.setAlpha(fading > 0 ? Math.max(0, 1 - fading / FADE_MS) : 1);
		this.turnFan(time, elapsed < CUT_MS + FAN_AFTER_MS);
		this.updateSmoke(time, elapsed < CUT_MS + SMOKE_AFTER_MS);

		if (fading >= FADE_MS && elapsed >= CUT_MS + FAN_AFTER_MS && this.puffs.length === 0) {
			this.stop();
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.beam.destroy();
		this.smoke.destroy();
		this.fan?.destroy();
	}

	/** Whether a cut is playing: the map then keeps its full frame rate. */
	get playing(): boolean {
		return !this.removed && this.started !== -1;
	}

	private stop(): void {
		this.started = -1;
		this.beam.clear();
		this.smoke.clear();
		this.puffs = [];
		this.fan?.setVisible(false);
	}

	/** The sheet, the burnt line up to `count` pixels, and the beam point at its end while the laser runs. */
	private drawBeam(count: number, beamOn: boolean): void {
		const graphics = this.beam;
		graphics.clear();
		this.drawSheet(graphics);
		graphics.fillStyle(BURN, 1);

		for (let index = 0; index < count; index += 1) {
			const [x, y] = this.pixels[index];
			graphics.fillRect(x, y, 1, 1);
		}

		if (!beamOn || count === 0) {
			return;
		}

		const [x, y] = this.pixels[count - 1];
		graphics.fillStyle(BEAM_GLOW, 0.55);
		graphics.fillRect(x - 2, y - 2, 5, 5);
		graphics.fillStyle(BEAM, 1);
		graphics.fillRect(x - 1, y - 1, 3, 3);
		graphics.fillStyle(0xffffff, 1);
		graphics.fillRect(x, y, 1, 1);
	}

	private drawSheet(graphics: Phaser.GameObjects.Graphics): void {
		const x = this.machine.x + BED.x;
		const y = this.machine.y + BED.y;
		graphics.fillStyle(WOOD_EDGE, 1);
		graphics.fillRect(x, y, BED.width, BED.height);
		graphics.fillStyle(WOOD, 1);
		graphics.fillRect(x + 1, y + 1, BED.width - 2, BED.height - 2);
		graphics.fillStyle(WOOD_GRAIN, 1);

		for (const [gx, gy, width] of GRAIN) {
			graphics.fillRect(x + gx, y + gy, width, 1);
		}
	}

	private turnFan(time: number, turning: boolean): void {
		if (!this.fan) {
			return;
		}

		this.fan.setVisible(turning);

		if (turning) {
			this.fan.setFrame(Math.floor(time / FAN_FRAME_MS) % FAN_FRAMES);
		}
	}

	private updateSmoke(time: number, blowing: boolean): void {
		const fan = this.fanRect;

		if (!fan) {
			return;
		}

		if (blowing) {
			while (this.nextPuff <= time) {
				this.puffs.push({ born: this.nextPuff, x: fan.x + fan.width / 2 + 4, y: fan.y + fan.height / 2 - 4 });
				this.nextPuff += SMOKE_EVERY_MS;
			}
		}

		this.puffs = this.puffs.filter((puff) => time - puff.born < SMOKE_LIFE_MS);
		const graphics = this.smoke;
		graphics.clear();

		for (const puff of this.puffs) {
			const age = (time - puff.born) / SMOKE_LIFE_MS;
			const seconds = (time - puff.born) / 1000;
			const x = Math.round(puff.x + SMOKE_DRIFT_X * seconds);
			const y = Math.round(puff.y + SMOKE_DRIFT_Y * seconds);
			const radius = Math.round(2 + age * 4);
			const alpha = 0.85 * (1 - age);
			graphics.fillStyle(SMOKE_EDGE, alpha);
			graphics.fillCircle(x, y, radius + 1);
			graphics.fillStyle(SMOKE_FILL, alpha);
			graphics.fillCircle(x, y, radius);
		}
	}
}
