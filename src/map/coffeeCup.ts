/**
 * The coffee cup shown big over the map while the participant drinks: pixel art on a 32 × 32 grid, redrawn on
 * every frame so the cup can tilt smoothly. Shapes are drawn, then pixelated: alpha thresholded, colours snapped
 * to a small palette, and an ink outline added around the cup. The steam keeps its own colour and no outline.
 */

export const CUP_GRID = 32;

const INK = '#0D0E12';
const WHITE = '#FFFFFF';
const SHADE = '#C9C5D1';
const COFFEE = '#7A4A2A';
const SHINE = '#A8704A';
const EMPTY = '#E9E2D2';
const STEAM = '#D9D6DE';
const PALETTE = [WHITE, SHADE, COFFEE, SHINE, EMPTY, STEAM];
/** Rows of coffee seen in the mouth of the full cup. */
const COFFEE_DEPTH = 2.2;

export type CupPose = {
	/** Degrees, negative tilts the rim to the left, toward the drinker. */
	tilt: number;
	/** Coffee left, 0–1. */
	level: number;
	/** Steam opacity, 0–1; 0 hides it. */
	steam: number;
};

/**
 * The drinking sequence over `progress` (0–1): full and steaming, tilting to drink while the coffee goes down,
 * then back upright and empty.
 */
export function cupPose(progress: number): CupPose {
	const ease = (value: number) => value * value * (3 - 2 * value);
	const span = (from: number, to: number) => Math.min(1, Math.max(0, (progress - from) / (to - from)));

	if (progress < 0.35) {
		return { tilt: 0, level: 1, steam: 1 };
	}

	if (progress < 0.55) {
		const k = ease(span(0.35, 0.55));
		return { tilt: -50 * k, level: 1 - 0.5 * k, steam: 1 - k };
	}

	if (progress < 0.75) {
		return { tilt: -50, level: 0.5 * (1 - span(0.55, 0.75)), steam: 0 };
	}

	if (progress < 0.85) {
		return { tilt: -50 * (1 - ease(span(0.75, 0.85))), level: 0, steam: 0 };
	}

	return { tilt: 0, level: 0, steam: 0 };
}

function rgb(hex: string): [number, number, number] {
	return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

const PALETTE_RGB = PALETTE.map(rgb);
const STEAM_INDEX = PALETTE.indexOf(STEAM);
const INK_RGB = rgb(INK);

/** Draws the cup in `pose` on a 32 × 32 context; `time` (seconds) sways the steam. */
export function drawCup(context: CanvasRenderingContext2D, pose: CupPose, time: number): void {
	const n = CUP_GRID;
	context.clearRect(0, 0, n, n);
	context.save();
	context.translate(15, 25);
	context.rotate((pose.tilt * Math.PI) / 180);
	// Handle, then the body with a rounded bottom and a gray shade on its right.
	context.strokeStyle = WHITE;
	context.lineWidth = 2.4;
	context.beginPath();
	context.arc(8, -7, 3.6, -Math.PI / 2, Math.PI / 2);
	context.stroke();
	context.fillStyle = WHITE;
	context.beginPath();
	context.moveTo(-8, -13);
	context.lineTo(8, -13);
	context.lineTo(7.5, -3);
	context.quadraticCurveTo(7, 2, 2, 2);
	context.lineTo(-2, 2);
	context.quadraticCurveTo(-7, 2, -7.5, -3);
	context.closePath();
	context.fill();
	context.fillStyle = SHADE;
	context.fillRect(4.5, -12, 3, 13);

	// The coffee in the mouth of the cup runs out from the top down: tilted to drink, the rim on the left is
	// the low end, so the coffee shrinks toward it from the handle side, leaving the cup's inside behind.
	context.fillStyle = EMPTY;
	context.fillRect(-7, -13, 14, COFFEE_DEPTH);

	if (pose.level > 0) {
		context.fillStyle = COFFEE;
		context.fillRect(-7, -13, 14 * pose.level, COFFEE_DEPTH);
		context.fillStyle = SHINE;
		context.fillRect(-4, -13, Math.min(3, Math.max(0, 14 * pose.level - 3)), 1);
	}

	context.restore();

	if (pose.steam > 0) {
		context.globalAlpha = pose.steam;
		context.strokeStyle = STEAM;
		context.lineWidth = 1.2;

		for (const [x, phase] of [[11, 0], [15, 1.4], [19, 0.6]]) {
			context.beginPath();

			for (let y = 0; y <= 7; y += 1) {
				const px = x + Math.sin(y / 1.6 + time * 4 + phase);
				const py = 8 - y;

				if (y === 0) {
					context.moveTo(px, py);
				} else {
					context.lineTo(px, py);
				}
			}

			context.stroke();
		}

		context.globalAlpha = 1;
	}

	// Pixelate: drop faint pixels, snap colours to the palette, then outline the cup in ink.
	const image = context.getImageData(0, 0, n, n);
	const data = image.data;
	const cup = new Uint8Array(n * n);
	const steam = new Uint8Array(n * n);

	for (let index = 0; index < n * n; index += 1) {
		const k = index * 4;

		if (data[k + 3] < 110) {
			data[k + 3] = 0;
			continue;
		}

		let best = 0;
		let bestDistance = Infinity;

		PALETTE_RGB.forEach(([r, g, b], p) => {
			const distance = (data[k] - r) ** 2 + (data[k + 1] - g) ** 2 + (data[k + 2] - b) ** 2;

			if (distance < bestDistance) {
				bestDistance = distance;
				best = p;
			}
		});

		[data[k], data[k + 1], data[k + 2]] = PALETTE_RGB[best];
		data[k + 3] = 255;

		if (best === STEAM_INDEX) {
			steam[index] = 1;
		} else {
			cup[index] = 1;
		}
	}

	for (let y = 0; y < n; y += 1) {
		for (let x = 0; x < n; x += 1) {
			const index = y * n + x;

			if (cup[index] || steam[index]) {
				continue;
			}

			const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
				const nx = x + dx;
				const ny = y + dy;
				return nx >= 0 && ny >= 0 && nx < n && ny < n && cup[ny * n + nx] === 1;
			});

			if (touches) {
				const k = index * 4;
				[data[k], data[k + 1], data[k + 2]] = INK_RGB;
				data[k + 3] = 255;
			}
		}
	}

	context.putImageData(image, 0, 0);
}
