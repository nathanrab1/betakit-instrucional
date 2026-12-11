import Phaser from 'phaser';
import type { PrintJob } from '../print3d/printMessage';
import { findItemTile, type StationRect } from './station';

/** Value of the `item` tile property that marks the 3D printer (2 × 2 tiles, its top-left part found first). The tileset's older printer, never placed, keeps `printer_3d`. */
const PRINTER_ITEM = 'closed_printer';

/**
 * Places inside the printer drawing, in pixels from its top-left tile (see `design/impressao3d/propostas/impressora.html`,
 * option 3): the glass behind the door, the gantry line, the print head with its nozzle, the yellow piece drawn on the
 * bed, and the room where printed pieces grow, whose last row sits on the bed.
 */
const GLASS = 0xcfe0f5;
/** The glass's light reflection stripe, white at 70% over the glass, where the moving gantry uncovers it. */
const GLASS_SHINE = 0xf1f6fc;
const SHINE = { x: 15, y: 12, width: 3, height: 18 };
const INK = 0x0d0e12;
const PURPLE = 0x6d18ff;
/** The gantry spans the glass; it rides one pixel under the head's top, up and down with it. */
const GANTRY = { x: 14, y: 14, width: 30 };
const HEAD = { x: 25, y: 13, width: 9, height: 7 };
const NOZZLE = { dx: 3, y: 20, width: 2, height: 2 };
const DRAWN_PIECE = { x: 26, y: 28, width: 7, height: 6 };
const AREA = { x: 14, bottom: 33 };
/** The head's left edge stays inside the glass. */
const HEAD_MIN_X = 14;
const HEAD_MAX_X = 35;

const PRINT_MS = 6000;
/** Before printing the head goes down to the bed and over the first layer's start; after, it goes back up. */
const MOVE_MS = 500;
/** After the print, the pieces stay for a moment, then fade. */
const HOLD_MS = 600;
const FADE_MS = 800;
const REDUCED_SHOW_MS = 2500;

type Layer = { row: number; from: number; to: number };

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * `started` while a show waits for its first frame: the dialog it comes from has just closed and the map, asleep under
 * it (`setCovered`), wakes with its clock moved on, so the show starts from the first frame's time instead of the
 * clock read at once.
 */
const STARTING = -2;

/** The 3D printer in the Impressão 3D room: the head goes back and forth and the pieces grow, layer by layer. */
export class Printer3d {
	private readonly graphics: Phaser.GameObjects.Graphics;
	private job: PrintJob | null = null;
	private colours: number[] = [];
	private layers: Layer[] = [];
	private started = -1;
	private reduced = false;
	private removed = false;

	static create(scene: Phaser.Scene, mapData: unknown, depth: number): Printer3d | null {
		const printer = findItemTile(mapData, PRINTER_ITEM);
		return printer ? new Printer3d(scene, printer, depth) : null;
	}

	private constructor(
		private readonly scene: Phaser.Scene,
		private readonly printer: StationRect,
		depth: number,
	) {
		this.graphics = scene.add.graphics();
		this.graphics.setDepth(depth);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/** Starts the print, or starts it again from the bed when a new file arrives during one. */
	print(job: PrintJob): void {
		if (this.removed) {
			return;
		}

		this.job = job;
		this.colours = job.palette.map((hex) => Number.parseInt(hex.slice(1), 16));
		this.layers = [];

		// Layers from the bed up, each from its first to its last filled pixel; empty rows are skipped.
		for (let row = job.height - 1; row >= 0; row -= 1) {
			let from = -1;
			let to = -1;

			for (let column = 0; column < job.width; column += 1) {
				if (job.pixels[row * job.width + column] > 0) {
					from = from < 0 ? column : from;
					to = column;
				}
			}

			if (from >= 0) {
				this.layers.push({ row, from, to });
			}
		}

		this.reduced = reducedMotion();
		this.started = STARTING;
		this.graphics.setAlpha(1);
	}

	update(time: number): void {
		if (this.removed || this.started === -1 || !this.job) {
			return;
		}

		if (this.started === STARTING) {
			this.started = time;
		}

		const elapsed = time - this.started;
		const rest = { x: HEAD.x, y: HEAD.y };

		if (this.reduced || this.layers.length === 0) {
			this.draw(this.layers.length, null, rest);

			if (elapsed >= REDUCED_SHOW_MS) {
				this.stop();
			}

			return;
		}

		const first = this.layers[0];

		if (elapsed < MOVE_MS) {
			this.draw(0, null, ease(rest, this.headOver(first, first.from), elapsed / MOVE_MS));
			return;
		}

		const printing = elapsed - MOVE_MS;

		if (printing < PRINT_MS) {
			// Each layer takes the same time; the head sweeps it left to right, then the next right to left.
			const progress = (printing / PRINT_MS) * this.layers.length;
			const index = Math.floor(progress);
			const layer = this.layers[index];
			const along = progress - index;
			const forward = index % 2 === 0;
			const span = layer.to - layer.from;
			const column = Math.round(forward ? layer.from + along * span : layer.to - along * span);
			this.draw(index, { column, forward }, this.headOver(layer, column));
			return;
		}

		const after = printing - PRINT_MS;
		const last = this.layers[this.layers.length - 1];
		const end = this.headOver(last, this.layers.length % 2 === 1 ? last.to : last.from);
		this.draw(this.layers.length, null, ease(end, rest, Math.min(1, after / MOVE_MS)));
		const fading = after - MOVE_MS - HOLD_MS;
		this.graphics.setAlpha(fading > 0 ? Math.max(0, 1 - fading / FADE_MS) : 1);

		if (fading >= FADE_MS) {
			this.stop();
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.graphics.destroy();
	}

	/** Whether a print is playing: the map then keeps its full frame rate. */
	get playing(): boolean {
		return !this.removed && this.started !== -1 && this.job !== null;
	}

	private stop(): void {
		this.started = -1;
		this.job = null;
		this.graphics.clear();
		this.graphics.setAlpha(1);
	}

	/** Where the head stands to print a layer's column: its nozzle just above that layer, inside the glass. */
	private headOver(layer: Layer, column: number): { x: number; y: number } {
		const job = this.job;
		const top = AREA.bottom - (job?.height ?? 0) + 1;
		const nozzleBottom = NOZZLE.y + NOZZLE.height - 1 - HEAD.y;
		return {
			x: Math.min(HEAD_MAX_X, Math.max(HEAD_MIN_X, AREA.x + column - NOZZLE.dx)),
			y: top + layer.row - 1 - nozzleBottom,
		};
	}

	/**
	 * The glass cleared of the piece, head and gantry drawn in the tiles, the finished layers below `done`, the layer
	 * being printed up to the nozzle (in the direction it sweeps), then the gantry and the head where `head` puts them.
	 */
	private draw(done: number, sweep: { column: number; forward: boolean } | null, head: { x: number; y: number }): void {
		const job = this.job;

		if (!job) {
			return;
		}

		const g = this.graphics;
		const ox = this.printer.x;
		const oy = this.printer.y;
		const left = AREA.x;
		const top = AREA.bottom - job.height + 1;
		g.clear();
		g.fillStyle(GLASS, 1);
		g.fillRect(ox + DRAWN_PIECE.x, oy + DRAWN_PIECE.y, DRAWN_PIECE.width, DRAWN_PIECE.height);
		g.fillRect(ox + HEAD.x, oy + HEAD.y, HEAD.width, NOZZLE.y + NOZZLE.height - HEAD.y);
		g.fillRect(ox + GANTRY.x, oy + GANTRY.y, GANTRY.width, 1);
		g.fillStyle(GLASS_SHINE, 1);
		g.fillRect(ox + SHINE.x, oy + GANTRY.y, SHINE.width, 1);

		const paint = (row: number, from: number, to: number): void => {
			for (let x = from; x <= to; x += 1) {
				const value = job.pixels[row * job.width + x];

				if (value > 0) {
					g.fillStyle(this.colours[value - 1] ?? INK, 1);
					g.fillRect(ox + left + x, oy + top + row, 1, 1);
				}
			}
		};

		for (let index = 0; index < Math.min(done, this.layers.length); index += 1) {
			const layer = this.layers[index];
			paint(layer.row, layer.from, layer.to);
		}

		if (sweep && done < this.layers.length) {
			const layer = this.layers[done];

			if (sweep.forward) {
				paint(layer.row, layer.from, sweep.column);
			} else {
				paint(layer.row, sweep.column, layer.to);
			}
		}

		const x = Math.round(head.x);
		const y = Math.round(head.y);
		g.fillStyle(INK, 1);
		g.fillRect(ox + GANTRY.x, oy + y + (GANTRY.y - HEAD.y), GANTRY.width, 1);
		g.fillRect(ox + x, oy + y, HEAD.width, HEAD.height);
		g.fillStyle(PURPLE, 1);
		g.fillRect(ox + x + 1, oy + y + 1, HEAD.width - 2, HEAD.height - 2);
		g.fillStyle(INK, 1);
		g.fillRect(ox + x + NOZZLE.dx, oy + y + (NOZZLE.y - HEAD.y), NOZZLE.width, NOZZLE.height);
	}
}

/** A smooth move from `from` to `to`, `t` going from 0 to 1. */
function ease(from: { x: number; y: number }, to: { x: number; y: number }, t: number): { x: number; y: number } {
	const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
	return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}
