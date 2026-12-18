/**
 * The light table: shapes of red, green and blue light (circles, squares stretched into rectangles, hearts) on a dark
 * wall, kept in this browser's localStorage so they survive a reload, like the embroidery. Where shapes overlap their
 * light adds up: red and green make yellow, green and blue cyan, blue and red magenta, all three white. A missing or
 * broken record falls back to the three circles of the first visit; a browser that refuses storage only loses the
 * keeping.
 */

/** The wall, in its own units: the editor scales it to the screen, the map's light table shrinks it onto its panel. */
export const WALL = { width: 480, height: 270 };
/** A shape's width and height, in wall units. */
export const SIZE = { min: 24, max: 400, start: 140 };
/** How many shapes fit on the wall at once. */
export const MAX_SHAPES = 30;

/** The lights, in panel order. Labels are user-facing (pt-BR); `channel` is the RGB channel it lights. */
export const LIGHTS = [
	{ id: 'red', label: 'vermelha', color: '#FF0000', channel: 0 },
	{ id: 'green', label: 'verde', color: '#00FF00', channel: 1 },
	{ id: 'blue', label: 'azul', color: '#0000FF', channel: 2 },
] as const;

/**
 * The shapes, in panel order. Labels are user-facing (pt-BR). Only the square `stretches`: its width and height change
 * apart, making a rectangle; the circle and the heart grow and shrink evenly.
 */
export const SHAPES = [
	{ id: 'circle', label: 'círculo', stretches: false },
	{ id: 'square', label: 'quadrado', stretches: true },
	{ id: 'heart', label: 'coração', stretches: false },
] as const;

export type LightId = (typeof LIGHTS)[number]['id'];
export type ShapeKind = (typeof SHAPES)[number]['id'];
/** A shape of light: its centre, and the width and height of the box around it, in wall units. */
export type LightShape = { light: LightId; kind: ShapeKind; x: number; y: number; w: number; h: number };

const LIGHT_KEY = 'betakit.light.v1';
const LIGHT_IDS = new Set<string>(LIGHTS.map((light) => light.id));
const SHAPE_IDS = new Set<string>(SHAPES.map((shape) => shape.id));

/** A heart filling the box from -1 to 1 on both axes, its point at the bottom: cubic curves from that point. */
const HEART: [number, number][][] = [
	[[-0.6, 0.55], [-1, 0.2], [-1, -0.35]],
	[[-1, -0.75], [-0.7, -1], [-0.45, -1]],
	[[-0.2, -1], [-0.05, -0.85], [0, -0.65]],
	[[0.05, -0.85], [0.2, -1], [0.45, -1]],
	[[0.7, -1], [1, -0.75], [1, -0.35]],
	[[1, 0.2], [0.6, 0.55], [0, 1]],
];

/** The first visit's wall: three circles overlapping in the middle, showing every mix at once. */
export function sampleShapes(): LightShape[] {
	const cx = WALL.width / 2;
	const cy = WALL.height / 2;
	const size = SIZE.start;
	return [
		{ light: 'red', kind: 'circle', x: cx - 40, y: cy + 22, w: size, h: size },
		{ light: 'green', kind: 'circle', x: cx + 40, y: cy + 22, w: size, h: size },
		{ light: 'blue', kind: 'circle', x: cx, y: cy - 46, w: size, h: size },
	];
}

/** The shape's outline as SVG path data in wall units; a canvas `Path2D` takes it too. */
export function shapePath(shape: LightShape): string {
	const { x, y } = shape;
	const rx = shape.w / 2;
	const ry = shape.h / 2;

	if (shape.kind === 'square') {
		return `M${x - rx} ${y - ry}H${x + rx}V${y + ry}H${x - rx}Z`;
	}

	if (shape.kind === 'circle') {
		return `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`;
	}

	const point = ([px, py]: [number, number]): string => `${x + px * rx} ${y + py * ry}`;
	return `M${point([0, 1])}${HEART.map((curve) => `C${curve.map(point).join(' ')}`).join('')}Z`;
}

const finite = (entry: unknown): entry is number => typeof entry === 'number' && Number.isFinite(entry);
const sized = (entry: unknown): entry is number => finite(entry) && entry >= SIZE.min && entry <= SIZE.max;

function readShape(value: unknown, version: number): LightShape | null {
	if (typeof value !== 'object' || value === null) {
		return null;
	}

	const shape = value as Record<string, unknown>;

	if (typeof shape.light !== 'string' || !LIGHT_IDS.has(shape.light) || !finite(shape.x) || !finite(shape.y)) {
		return null;
	}

	const light = shape.light as LightId;

	// The first light table kept only circles, by radius.
	if (version === 1) {
		return finite(shape.r) && sized(shape.r * 2) ? { light, kind: 'circle', x: shape.x, y: shape.y, w: shape.r * 2, h: shape.r * 2 } : null;
	}

	if (typeof shape.kind !== 'string' || !SHAPE_IDS.has(shape.kind) || !sized(shape.w) || !sized(shape.h)) {
		return null;
	}

	return { light, kind: shape.kind as ShapeKind, x: shape.x, y: shape.y, w: shape.w, h: shape.h };
}

export function readLight(): LightShape[] | null {
	try {
		const raw = localStorage.getItem(LIGHT_KEY);

		if (!raw) {
			return null;
		}

		const stored = JSON.parse(raw) as { version?: unknown; shapes?: unknown; circles?: unknown };
		const version = stored.version === 1 || stored.version === 2 ? stored.version : 0;
		const list = version === 1 ? stored.circles : stored.shapes;

		if (!version || !Array.isArray(list) || list.length > MAX_SHAPES) {
			return null;
		}

		const shapes = list.map((entry) => readShape(entry, version));
		return shapes.every((shape) => shape !== null) ? (shapes as LightShape[]) : null;
	} catch {
		return null;
	}
}

export function writeLight(shapes: readonly LightShape[]): void {
	try {
		const kept = shapes.map(({ light, kind, x, y, w, h }) => ({
			light,
			kind,
			x: Math.round(x),
			y: Math.round(y),
			w: Math.round(w),
			h: Math.round(h),
		}));
		localStorage.setItem(LIGHT_KEY, JSON.stringify({ version: 2, shapes: kept }));
	} catch {
		// Storage refused: the wall stays as it is only until the page is closed.
	}
}

/**
 * Draws the wall's light into a canvas of any size, the wall fitted to cover it (cropped at the sides or the top and
 * bottom when the shapes differ), pixel by pixel with no soft edges, for the map's pixel art: black, and a pixel takes
 * a light's channel when its centre is inside one of that light's shapes.
 */
export function drawLightPixels(context: CanvasRenderingContext2D, width: number, height: number, shapes: readonly LightShape[]): void {
	const scale = Math.max(width / WALL.width, height / WALL.height);
	const offsetX = (width - WALL.width * scale) / 2;
	const offsetY = (height - WALL.height * scale) / 2;
	const channels = new Map<string, number>(LIGHTS.map((light) => [light.id, light.channel]));
	const paths = shapes.map((shape) => ({ channel: channels.get(shape.light) ?? 0, path: new Path2D(shapePath(shape)) }));
	const image = context.createImageData(width, height);
	context.save();
	context.setTransform(1, 0, 0, 1, 0, 0);

	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const index = (y * width + x) * 4;
			const wallX = (x + 0.5 - offsetX) / scale;
			const wallY = (y + 0.5 - offsetY) / scale;

			for (const { channel, path } of paths) {
				if (context.isPointInPath(path, wallX, wallY)) {
					image.data[index + channel] = 255;
				}
			}

			image.data[index + 3] = 255;
		}
	}

	context.restore();
	context.putImageData(image, 0, 0);
}
