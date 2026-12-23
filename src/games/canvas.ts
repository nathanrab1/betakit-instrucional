/** Shared drawing for the video game screen: brand colours, a crisp scaled canvas and a frame loop. */

import { onFrameShown } from '../lib/frameShown';

export type Palette = {
	ink: string;
	paper: string;
	white: string;
	yellow: string;
	gold: string;
	blue: string;
	purple: string;
	gray: string;
	red: string;
	green: string;
	light: string;
};

function token(name: string, fallback: string): string {
	const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	return raw.startsWith('#') ? raw : fallback;
}

export function palette(): Palette {
	return {
		ink: token('--color-ink', '#0D0E12'),
		paper: token('--color-paper', '#EEEADE'),
		white: token('--color-white', '#FFFFFF'),
		yellow: token('--color-yellow', '#FAD01D'),
		gold: token('--color-gold', '#E8C223'),
		blue: token('--color-blue', '#0254FF'),
		purple: token('--color-purple', '#6D18FF'),
		gray: token('--color-gray', '#3E3C44'),
		// Material colours for game pieces, as the tilesets use them: an apple red and a leaf green.
		red: '#E2363A',
		green: '#2A9D4B',
		// A light gray for marks on the white fields: the cobrinha checkerboard and the bate-bola net.
		light: '#E8E7EC',
	};
}

/** Mixes a #RRGGBB colour toward white by `amount` (0–1). */
export function lighten(hex: string, amount: number): string {
	const value = Number.parseInt(hex.slice(1), 16);
	const channel = (shift: number) => {
		const c = (value >> shift) & 255;
		return Math.round(c + (255 - c) * amount);
	};
	return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

/**
 * A canvas drawn in logical pixels and scaled to fill its parent: by whole steps when it can, so the pixel
 * art stays crisp. Below two steps, such as on a phone, whole steps would leave up to half the space empty, so it
 * fills its parent exactly and draws at the screen's own resolution, where an uneven pixel is too small to see.
 * `rect` draws in logical pixels; `toLogical` turns a pointer position into them.
 */
export class PixelCanvas {
	readonly context: CanvasRenderingContext2D;
	private scale = 1;

	constructor(
		readonly canvas: HTMLCanvasElement,
		readonly width: number,
		readonly height: number,
		/** Fill the parent exactly at any size, not only by whole steps: for a drawing that need not stay crisp, such as the telescope's sky. */
		private readonly fill = false,
	) {
		const context = canvas.getContext('2d');

		if (!context) {
			throw new Error('Canvas 2D is not available.');
		}

		this.context = context;
		this.fit();
	}

	fit(): void {
		const parent = this.canvas.parentElement;
		// Leave room for the canvas border and hard shadow drawn around it.
		const room = 16;
		const available = parent ? Math.min((parent.clientWidth - room) / this.width, (parent.clientHeight - room) / this.height) : 1;
		const whole = available >= 2 && !this.fill;
		const shown = whole ? Math.floor(available) : Math.max(0.25, available);
		this.scale = whole ? shown : shown * (window.devicePixelRatio || 1);
		this.canvas.width = Math.round(this.width * this.scale);
		this.canvas.height = Math.round(this.height * this.scale);
		this.canvas.style.width = `${this.width * shown}px`;
		this.canvas.style.height = `${this.height * shown}px`;
		this.context.setTransform(this.scale, 0, 0, this.scale, 0, 0);
		this.context.imageSmoothingEnabled = false;
	}

	rect(x: number, y: number, width: number, height: number, color: string): void {
		this.context.fillStyle = color;
		this.context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
	}

	/** A filled box with a 1 px ink outline. */
	box(x: number, y: number, width: number, height: number, fill: string, ink: string): void {
		this.rect(x, y, width, height, ink);
		this.rect(x + 1, y + 1, width - 2, height - 2, fill);
	}

	clear(color: string): void {
		this.rect(0, 0, this.width, this.height, color);
	}

	text(value: string, x: number, y: number, color: string, size = 10, align: CanvasTextAlign = 'center'): void {
		this.context.fillStyle = color;
		this.context.font = `bold ${size}px sans-serif`;
		this.context.textAlign = align;
		this.context.textBaseline = 'middle';
		this.context.fillText(value, x, y);
	}

	toLogical(clientX: number, clientY: number): { x: number; y: number } {
		const bounds = this.canvas.getBoundingClientRect();
		return {
			x: ((clientX - bounds.left) / bounds.width) * this.width,
			y: ((clientY - bounds.top) / bounds.height) * this.height,
		};
	}
}

/**
 * Calls `frame` with the seconds since the previous frame (at most 0.05) until stopped. While the map hides the TV's
 * dialog (`onFrameShown`) no frame runs, so the game waits, paused, until the dialog opens again.
 */
export function loop(frame: (seconds: number) => void): () => void {
	let last = performance.now();
	let handle = 0;
	let running = true;
	let shown = true;

	const tick = (now: number) => {
		if (!running || !shown) {
			return;
		}

		const seconds = Math.min(0.05, (now - last) / 1000);
		last = now;
		frame(seconds);
		handle = requestAnimationFrame(tick);
	};

	const stopListening = onFrameShown((value) => {
		if (value === shown) {
			return;
		}

		shown = value;
		cancelAnimationFrame(handle);

		if (shown && running) {
			last = performance.now();
			handle = requestAnimationFrame(tick);
		}
	});

	handle = requestAnimationFrame(tick);
	return () => {
		running = false;
		cancelAnimationFrame(handle);
		stopListening();
	};
}

/** One number on the scoreboard above a game, shown in a yellow box under its name. */
export type ScoreItem = {
	label: string;
	value: string | number;
	/** A setting rather than a count, such as the level: a white box with the value in smaller type. */
	setting?: boolean;
	/** Shows “×” before this box, for a match: “você × computador”. */
	versus?: boolean;
};

/** What a game reports to the screen around it. */
export type GameHost = {
	/** The scoreboard shown above the game. */
	score: (items: ScoreItem[]) => void;
	/** The round ended: the screen shows `message` and offers to play again. */
	over: (message: string) => void;
};

export interface Game {
	/** Starts a new round from the beginning, at `level` for a game that has levels. */
	start(level?: string): void;
	/** Handles a key press during play; returns true when the key was used. */
	key(event: KeyboardEvent): boolean;
	/** Redraws at the new size of the canvas's parent. */
	resize(): void;
	destroy(): void;
}
