import type Phaser from 'phaser';
import { hasActions, planFor, readProgram, timeline, type Hat, type LampItem } from '../lamp/lampProgram';
import type { AvatarPresence } from './avatarPresence';
import { Station, type StationRect, type StationState } from './station';
import type { StationHighlight } from './stationHighlight';

/**
 * The programmable floor lamps, one in each finished room (design 2 of `design/eletronica/propostas/1-abajur.png`,
 * places in `2-abajures-lugares.png`): a tall lamp with a wide white shade, painted into the tileset by
 * `design/eletronica/abajur.py`, off in tiles 336–337 and on in tiles 338–339, whose near-white shade is tinted with
 * the colour the lamp lights. The scene lifts both looks into images sorted against the avatar and shows one.
 *
 * Each lamp is a station used from any side: "programar o abajur" keeps the avatar still and opens the block editor
 * (`/abajur/?abajur=<room>`) in a dialog. A lamp does nothing by itself: when day or night comes (the day/night switch),
 * it runs its own program (`lampProgram.ts`), turning on in the colour its blocks mix, or off. It also runs the program
 * for the time it is when the map opens and when the editor closes (a program saved in the editor takes effect then).
 * When on, a round light of its colour spreads around it, stronger at night, cut at its room's walls.
 */
export const LAMP_OFF_TILE = 336;
export const LAMP_ON_TILE = 338;
/** In pixels from the lamp's top tile, the line through its foot: an avatar whose feet are above it is behind. */
export const LAMP_BASE = 62;
/** In pixels from the top tile's top, where the yellow marker's tip points: just above the shade. */
export const LAMP_MARKER_TOP = 2;
/**
 * The light's centre, in pixels from the lamp's top-left corner (the shade's mouth), its reach, its opacity at the
 * centre, and the even steps it fades out in towards its edge, so the fade reads as a gradient.
 */
const LIGHT_CENTER = { x: 16, y: 22 };
const LIGHT_RADIUS = 46;
const LIGHT_PEAK = 0.56;
const LIGHT_SHADES = 40;
/** How strong the light is by day and at night. */
const DAY_LIGHT = 0.35;
const NIGHT_LIGHT = 1;

/**
 * Every lamp on the map: the world rectangle (one tile by two) below each Furniture tile that is the lamp's top, off.
 * The map places the lamps off; the tile number is the tileset's own (`LAMP_OFF_TILE`), past the furniture firstgid.
 */
export function findProgrammableLamps(data: unknown): StationRect[] {
	const map = data as {
		width?: number;
		tilewidth?: number;
		tileheight?: number;
		layers?: { name?: string; type?: string; data?: number[] }[];
		tilesets?: { firstgid?: number; source?: string; name?: string }[];
	};
	const furniture = map.tilesets?.find((tileset) => (tileset.source ?? tileset.name ?? '').includes('furniture'));
	const layer = map.layers?.find((entry) => entry.name === 'Furniture' && entry.type === 'tilelayer');

	if (!furniture?.firstgid || !layer?.data || !map.width || !map.tilewidth || !map.tileheight) {
		return [];
	}

	const gid = furniture.firstgid + LAMP_OFF_TILE;
	const { width, tilewidth, tileheight } = map;
	return layer.data.flatMap((value, index) =>
		(value & 0x1fffffff) === gid ? [{ x: (index % width) * tilewidth, y: Math.floor(index / width) * tileheight, width: tilewidth, height: tileheight * 2 }] : [],
	);
}

/** Draws the light round (cx, cy) in `color`, fading out to its edge, row by row, each row cut at the room's walls. */
function drawLight(g: Phaser.GameObjects.Graphics, cx: number, cy: number, room: StationRect | null, color: number): void {
	const left = room ? room.x : -Infinity;
	const right = room ? room.x + room.width : Infinity;
	const top = room ? room.y : -Infinity;
	const bottom = room ? room.y + room.height : Infinity;
	const alphaAt = (dx: number, dy: number) => {
		const t = Math.max(0, 1 - Math.hypot(dx + 0.5, dy + 0.5) / LIGHT_RADIUS);
		return Math.round(t * t * (3 - 2 * t) * LIGHT_SHADES) / LIGHT_SHADES;
	};
	g.clear();

	for (let dy = -LIGHT_RADIUS; dy < LIGHT_RADIUS; dy += 1) {
		const y = cy + dy;

		if (y < top || y >= bottom) {
			continue;
		}

		const from = Math.max(left - cx, -LIGHT_RADIUS);
		const to = Math.min(right - cx, LIGHT_RADIUS);
		let start = from;
		let alpha = alphaAt(start, dy);

		for (let dx = from + 1; dx <= to; dx += 1) {
			const next = dx < to ? alphaAt(dx, dy) : -1;

			if (next !== alpha) {
				if (alpha > 0) {
					g.fillStyle(color, alpha * LIGHT_PEAK);
					g.fillRect(cx + start, y, dx - start, 1);
				}

				start = dx;
				alpha = next;
			}
		}
	}
}

/** One of a lamp's two looks: its image and its lightened copy. */
export type LampLook = { image: Phaser.GameObjects.Image; glow: StationHighlight };

export class ProgrammableLamp {
	readonly station: Station;
	private on = false;
	/** The colour lit last, or null before the first time it lights. */
	private color: number | null = null;
	private state: StationState = { near: false, busy: false };
	private readonly light: Phaser.GameObjects.Graphics;
	private readonly steps: Phaser.Time.TimerEvent[] = [];

	constructor(
		private readonly scene: Phaser.Scene,
		/** The lamp's name, its room's: its program is kept under it. */
		readonly id: string,
		private readonly area: StationRect,
		private readonly avatar: AvatarPresence,
		private readonly looks: { off: LampLook; on: LampLook },
		/** Above the night's dark, so the light shows through it. */
		lightDepth: number,
		/** The room's bounds: the light is cut at its walls. */
		private readonly room: StationRect | null,
		/** Whether it is night now, and how dark (0 to 1). */
		private readonly night: () => { isNight: boolean; darkness: number },
		onChange: (state: StationState) => void,
	) {
		this.light = scene.add.graphics().setDepth(lightDepth).setVisible(false);
		this.station = new Station(
			avatar,
			area,
			() => {
				this.station.setBusy(true);
				avatar.suspend();
			},
			(state) => {
				this.state = state;
				this.show();
				onChange(state);
			},
			'around',
		);
		this.show();
		this.run(this.night().isNight ? 'night' : 'day');
		scene.events.once('shutdown', () => this.destroy());
	}

	get isOn(): boolean {
		return this.on;
	}

	/** Whether the lamp has a program that does something: a “quando” with an action under it. */
	get programmed(): boolean {
		const program = readProgram(this.id);
		return hasActions(planFor(program, 'day')) || hasActions(planFor(program, 'night'));
	}

	/** Runs the stacks under `hat` (see `timeline`): their blocks once, then the inside of “repetir sempre” until the next run. */
	run(hat: Hat): void {
		this.cancel();
		const { once, loop } = planFor(readProgram(this.id), hat);
		const round = (): void => {
			this.cancel();
			this.play(loop, loop[0], round);
		};
		this.play(once, loop[0], loop.length > 0 ? round : null);
	}

	/** The editor's dialog closed: the avatar can walk again, and the lamp runs its program for the time it is now. */
	close(): void {
		if (!this.station.isBusy) {
			return;
		}

		this.station.setBusy(false);
		this.avatar.resume();
		this.run(this.night().isNight ? 'night' : 'day');
	}

	/** Sorted against the avatar like the other furniture: both looks and their lightened copies. */
	setDepth(depth: number): void {
		for (const look of [this.looks.off, this.looks.on]) {
			look.image.setDepth(depth);
			look.glow.setDepth(depth + 0.002);
		}
	}

	/** `enabled` false while other furniture within reach answers instead. */
	update(rivals: readonly Station[] = [], enabled = true): void {
		this.station.update(rivals, enabled);
		const { darkness } = this.night();
		this.light.setVisible(this.on).setAlpha(DAY_LIGHT + (NIGHT_LIGHT - DAY_LIGHT) * darkness);
	}

	destroy(): void {
		this.cancel();
		this.station.destroy();
		this.light.destroy();
	}

	/** Tints the lit shade and redraws the light in `color`. */
	private setColor(color: number): void {
		if (color === this.color) {
			return;
		}

		this.color = color;
		this.looks.on.image.setTint(color);
		drawLight(this.light, this.area.x + LIGHT_CENTER.x, this.area.y + LIGHT_CENTER.y, this.room, color);
	}

	/** Plays `items` in time, then calls `done` (if any). */
	private play(items: readonly LampItem[], following: LampItem | undefined, done: (() => void) | null): void {
		const { steps, duration } = timeline(items, following);

		for (const { at, step } of steps) {
			this.steps.push(
				this.scene.time.delayedCall(at, () => {
					this.on = step.on;

					if (step.on) {
						this.setColor(step.color);
					}

					this.show();
				}),
			);
		}

		if (done) {
			this.steps.push(this.scene.time.delayedCall(duration, done));
		}
	}

	private cancel(): void {
		for (const step of this.steps) {
			step.remove(false);
		}

		this.steps.length = 0;
	}

	/** Shows the look the lamp has now, lightened while the avatar is near and the editor is closed. */
	private show(): void {
		const lit = this.state.near && !this.state.busy;
		this.looks.off.image.setVisible(!this.on);
		this.looks.on.image.setVisible(this.on);
		this.looks.off.glow.setActive(lit && !this.on);
		this.looks.on.glow.setActive(lit && this.on);
	}
}
