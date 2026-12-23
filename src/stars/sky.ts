/**
 * The telescope's night sky (`/telescopio/`): a fixed field of stars, the same every time, so a constellation kept as
 * pairs of star numbers is drawn again exactly where it was made. Drawn in logical pixels on a `PixelCanvas`.
 */

import type { PixelCanvas } from '../games/canvas';

export const WIDTH = 320;
export const HEIGHT = 240;
/** How many stars can be joined, how close together they may be, and how far from one a tap still picks it. */
const STAR_COUNT = 48;
const STAR_GAP = 17;
const MARGIN = 12;
export const PICK = 9;

export type Star = { x: number; y: number; size: 1 | 2 | 3 };
/** A line between two stars, by their numbers in `STARS`. */
export type Line = readonly [number, number];

const SKY_TOP = '#0F1738';
const SKY_LOW = '#26336E';
const DUST = '#5A6496';
const STAR = '#FAE27A';
const STAR_CORE = '#FFFFFF';
const DRAWING = '#FAD01D';
const KEPT = '#9B6BE0';

/** A small seeded random generator, so the sky is the same in every browser. */
function seeded(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 2 ** 32;
	};
}

function makeStars(): Star[] {
	const random = seeded(20261223);
	const stars: Star[] = [];
	let tries = 0;

	while (stars.length < STAR_COUNT && tries < 5000) {
		tries += 1;
		const x = Math.round(MARGIN + random() * (WIDTH - 2 * MARGIN));
		const y = Math.round(MARGIN + random() * (HEIGHT - 2 * MARGIN));

		if (stars.every((star) => Math.hypot(star.x - x, star.y - y) >= STAR_GAP)) {
			const roll = random();
			stars.push({ x, y, size: roll < 0.2 ? 3 : roll < 0.6 ? 2 : 1 });
		}
	}

	return stars;
}

export const STARS: readonly Star[] = makeStars();

/** The faint dust between the stars, which cannot be picked. */
const DUST_POINTS = (() => {
	const random = seeded(7);
	return Array.from({ length: 110 }, () => ({ x: Math.floor(random() * WIDTH), y: Math.floor(random() * HEIGHT) }));
})();

/** The star nearest a point, if one is within `PICK` px of it. */
export function starAt(x: number, y: number): number | null {
	let best: number | null = null;
	let distance = PICK;

	STARS.forEach((star, index) => {
		const d = Math.hypot(star.x - x, star.y - y);

		if (d <= distance) {
			distance = d;
			best = index;
		}
	});

	return best;
}

/** Where a constellation's name is written: just above its highest star. */
export function labelSpot(lines: readonly Line[]): { x: number; y: number } | null {
	const used = [...new Set(lines.flat())].map((index) => STARS[index]);

	if (used.length === 0) {
		return null;
	}

	const top = used.reduce((best, star) => (star.y < best.y ? star : best));
	const x = used.reduce((sum, star) => sum + star.x, 0) / used.length;
	return { x: Math.max(40, Math.min(WIDTH - 40, x)), y: Math.max(8, top.y - 9) };
}

function line(view: PixelCanvas, a: Star, b: Star, color: string): void {
	const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);

	for (let k = 0; k <= steps; k += 1) {
		view.rect(a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps, 1, 1, color);
	}
}

function drawStar(view: PixelCanvas, star: Star, twinkle: number): void {
	const { x, y } = star;
	const size = star.size + (twinkle > 0.92 ? 1 : 0);

	if (size >= 2) {
		view.rect(x - size + 1, y, size * 2 - 1, 1, STAR);
		view.rect(x, y - size + 1, 1, size * 2 - 1, STAR);
	}

	view.rect(x, y, 1, 1, size >= 2 ? STAR_CORE : STAR);
}

export type SkyState = {
	/** The constellations kept, with their names, and the one being drawn. */
	kept: readonly { name: string; lines: readonly Line[] }[];
	lines: readonly Line[];
	/** The star the next line starts from, the star under the pointer, and the kept constellation picked in the list. */
	pen: number | null;
	hover: number | null;
	picked: number | null;
	clock: number;
};

export function drawSky(view: PixelCanvas, state: SkyState): void {
	const g = view.context;

	for (let y = 0; y < HEIGHT; y += 4) {
		const t = y / HEIGHT;
		const a = Number.parseInt(SKY_TOP.slice(1), 16);
		const b = Number.parseInt(SKY_LOW.slice(1), 16);
		const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
		g.fillStyle = `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
		g.fillRect(0, y, WIDTH, 4);
	}

	for (const point of DUST_POINTS) {
		view.rect(point.x, point.y, 1, 1, DUST);
	}

	state.kept.forEach((constellation, index) => {
		const color = index === state.picked ? DRAWING : KEPT;

		for (const [a, b] of constellation.lines) {
			line(view, STARS[a], STARS[b], color);
		}
	});

	for (const [a, b] of state.lines) {
		line(view, STARS[a], STARS[b], DRAWING);
	}

	STARS.forEach((star, index) => {
		drawStar(view, star, (Math.sin(state.clock * 1.7 + index * 2.3) + 1) / 2);
	});

	// The star the pen is on, ringed in yellow; the one under the pointer, ringed in white.
	for (const [index, color] of [
		[state.hover, '#FFFFFF'],
		[state.pen, DRAWING],
	] as const) {
		if (index === null) {
			continue;
		}

		const star = STARS[index];
		g.strokeStyle = color;
		g.lineWidth = 1;
		g.beginPath();
		g.arc(star.x + 0.5, star.y + 0.5, 6, 0, Math.PI * 2);
		g.stroke();
	}

	state.kept.forEach((constellation, index) => {
		const spot = labelSpot(constellation.lines);

		if (spot) {
			view.text(constellation.name, spot.x, spot.y, index === state.picked ? DRAWING : '#D9CCF5', 7);
		}
	});
}
