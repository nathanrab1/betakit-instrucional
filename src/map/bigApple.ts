/**
 * The apple shown big over the map while the participant eats one from the garden tree, like the coffee cup:
 * pixel art on a 32 × 32 grid. It takes four bites, in order: top left, bottom left, top right, bottom right.
 * Each bite is a round cut that shows the cream flesh, outlined in ink like the rest of the apple.
 */

export const APPLE_GRID = 32;

const INK = '#0D0E12';
const RED = '#E2363A';
const SHINE = '#FF9A9A';
const SHADE = '#B02428';
const FLESH = '#F6EBC8';
const STEM = '#7A4E24';
const LEAF = '#5CC46E';
const LEAF_SHADE = '#2A9D4B';

/** When each bite is taken, as a share of the eating time. */
export const BITE_TIMES = [0.16, 0.36, 0.56, 0.76] as const;

/** Bites in order: top left, bottom left, top right, bottom right. Each is a round cut just past the apple's edge. */
const BITES: readonly [number, number][] = [
	[4.8, 12.4],
	[5.2, 25.4],
	[27.2, 12.4],
	[26.8, 25.4],
];
const BITE_RADIUS = 5.4;
/** How wide the flesh shows along a bite's edge, in grid pixels. */
const FLESH_WIDTH = 1.7;

type Circle = [number, number, number];

function inApple(x: number, y: number): boolean {
	const body = ((x - 16) / 11.6) ** 2 + ((y - 18.6) / 10.6) ** 2 <= 1;
	const topDip = Math.hypot(x - 16, y - 7.4) < 3.1;
	const bottomDip = Math.hypot(x - 16, y - 30.4) < 2;
	return body && !topDip && !bottomDip;
}

/** How many bites have been taken at `progress` (0–1) of the eating time. */
export function bitesAt(progress: number): number {
	return BITE_TIMES.filter((time) => progress >= time).length;
}

export function drawApple(context: CanvasRenderingContext2D, bites: number): void {
	const size = APPLE_GRID;
	const cuts: Circle[] = BITES.slice(0, bites).map(([x, y]) => [x, y, BITE_RADIUS]);
	const cells: (string | null)[] = new Array(size * size).fill(null);
	const set = (x: number, y: number, color: string) => {
		if (x >= 0 && y >= 0 && x < size && y < size) {
			cells[y * size + x] = color;
		}
	};

	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			const px = x + 0.5;
			const py = y + 0.5;

			if (!inApple(px, py)) {
				continue;
			}

			const gap = cuts.length > 0 ? Math.min(...cuts.map(([cx, cy, r]) => Math.hypot(px - cx, py - cy) - r)) : Infinity;

			if (gap < 0) {
				continue;
			}

			if (gap < FLESH_WIDTH) {
				set(x, y, FLESH);
			} else if (Math.hypot(px - 10.5, py - 13) < 2.6) {
				set(x, y, SHINE);
			} else if (px - 16 + (py - 18.6) > 13) {
				set(x, y, SHADE);
			} else {
				set(x, y, RED);
			}
		}
	}

	// The stem leans right from the top dip, with a leaf beside it.
	for (const [x, y] of [[15, 9], [15, 8], [16, 7], [16, 6], [16, 5], [17, 4]]) {
		set(x, y, STEM);
	}

	for (let y = 2; y < 9; y += 1) {
		for (let x = 17; x < 27; x += 1) {
			const u = (x + 0.5 - 21.5) * Math.cos(0.45) + (y + 0.5 - 5.4) * Math.sin(0.45);
			const v = -(x + 0.5 - 21.5) * Math.sin(0.45) + (y + 0.5 - 5.4) * Math.cos(0.45);

			if ((u / 4.2) ** 2 + (v / 1.9) ** 2 <= 1) {
				set(x, y, v > 0.3 ? LEAF_SHADE : LEAF);
			}
		}
	}

	context.clearRect(0, 0, size, size);

	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			let color = cells[y * size + x];

			if (!color) {
				const filled = [
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1],
				].some(([dx, dy]) => {
					const nx = x + dx;
					const ny = y + dy;
					return nx >= 0 && ny >= 0 && nx < size && ny < size && cells[ny * size + nx] !== null;
				});
				color = filled ? INK : null;
			}

			if (color) {
				context.fillStyle = color;
				context.fillRect(x, y, 1, 1);
			}
		}
	}
}
