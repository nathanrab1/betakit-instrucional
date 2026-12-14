import type Phaser from 'phaser';

/**
 * The "mapa" window's pictures: the whole map drawn from its tile layers, and one symbol per place. Indoor rooms use
 * the drawing on their corner painting, cut out of its white canvas; Criatividade (a watercolour palette) and the
 * garden (a small tree) have no corner painting, so the game draws theirs in the same pixel style.
 */

/** Where a corner painting's white canvas sits inside its 2 × 2 tile group, in map pixels from the top-left tile. */
const CANVAS_IN_PAINTING = { x: 23, y: 10, width: 18, height: 24 };
/** The size of every symbol, as the paintings' canvas. */
export const MINI_ICON_SIZE = { width: CANVAS_IN_PAINTING.width, height: CANVAS_IN_PAINTING.height };

const INK = '#0D0E12';

/** The tile layers left out of the "mapa" window's picture: every object, so each room shows only its symbol. */
export const OBJECT_LAYERS = ['Furniture', 'Foreground'];

/**
 * Draws the visible tile layers of the map, over its paper colour, at one map pixel per canvas pixel; the layers named
 * in `skip` are left out.
 */
export function drawMiniMap(map: Phaser.Tilemaps.Tilemap, background: string, skip: readonly string[] = []): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = map.width * map.tileWidth;
	canvas.height = map.height * map.tileHeight;
	const context = canvas.getContext('2d');

	if (!context) {
		return canvas;
	}

	context.imageSmoothingEnabled = false;
	context.fillStyle = background;
	context.fillRect(0, 0, canvas.width, canvas.height);

	for (const layer of map.layers) {
		if (layer.visible === false || skip.includes(layer.name)) {
			continue;
		}

		context.globalAlpha = layer.alpha ?? 1;

		for (const row of layer.data) {
			for (const tile of row) {
				if (!tile || tile.index < 0 || !tile.tileset) {
					continue;
				}

				const tileset = tile.tileset;
				const at = tileset.getTileTextureCoordinates(tile.index) as { x: number; y: number } | null;
				const source = tileset.image?.getSourceImage() as CanvasImageSource | undefined;

				if (!at || !source) {
					continue;
				}

				// The map uses no flipped or turned tiles (prepare-map would be the place to catch them).
				context.drawImage(
					source,
					at.x,
					at.y,
					tileset.tileWidth,
					tileset.tileHeight,
					tile.pixelX,
					tile.pixelY + map.tileHeight - tileset.tileHeight,
					tileset.tileWidth,
					tileset.tileHeight,
				);
			}
		}
	}

	context.globalAlpha = 1;
	return canvas;
}

/**
 * Cuts a corner painting's drawing out of the drawn map: its canvas, with the white around the drawing made clear.
 * Only white reached from the canvas edge goes, so white inside the drawing (a cup, a page) stays.
 */
export function cutPaintingIcon(miniMap: HTMLCanvasElement, paintingTopLeft: { x: number; y: number }): HTMLCanvasElement {
	const { width, height } = CANVAS_IN_PAINTING;
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d');

	if (!context) {
		return canvas;
	}

	context.drawImage(
		miniMap,
		paintingTopLeft.x + CANVAS_IN_PAINTING.x,
		paintingTopLeft.y + CANVAS_IN_PAINTING.y,
		width,
		height,
		0,
		0,
		width,
		height,
	);
	const image = context.getImageData(0, 0, width, height);
	const pixels = image.data;
	const white = (index: number) => pixels[index] > 240 && pixels[index + 1] > 240 && pixels[index + 2] > 240;
	const queue: number[] = [];

	for (let x = 0; x < width; x += 1) {
		queue.push(x, x + (height - 1) * width);
	}

	for (let y = 0; y < height; y += 1) {
		queue.push(y * width, width - 1 + y * width);
	}

	while (queue.length > 0) {
		const at = queue.pop() as number;
		const index = at * 4;

		if (pixels[index + 3] === 0 || !white(index)) {
			continue;
		}

		pixels[index + 3] = 0;
		const x = at % width;
		const y = Math.floor(at / width);

		if (x > 0) queue.push(at - 1);
		if (x < width - 1) queue.push(at + 1);
		if (y > 0) queue.push(at - width);
		if (y < height - 1) queue.push(at + width);
	}

	context.putImageData(image, 0, 0);
	return canvas;
}

type Shape = { inside: (x: number, y: number) => boolean; color: string; outline: boolean };

function rect(left: number, top: number, width: number, height: number): Shape['inside'] {
	return (x, y) => x >= left && x < left + width && y >= top && y < top + height;
}

function circle(cx: number, cy: number, radius: number): Shape['inside'] {
	return (x, y) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius * radius;
}

function either(...parts: Shape['inside'][]): Shape['inside'] {
	return (x, y) => parts.some((inside) => inside(x, y));
}

/** Paints shapes back to front on a symbol-sized canvas; an outlined shape gets a 1 px ink edge, as the paintings do. */
function paint(shapes: Shape[]): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = MINI_ICON_SIZE.width;
	canvas.height = MINI_ICON_SIZE.height;
	const context = canvas.getContext('2d');

	if (!context) {
		return canvas;
	}

	for (const shape of shapes) {
		for (let y = 0; y < canvas.height; y += 1) {
			for (let x = 0; x < canvas.width; x += 1) {
				if (!shape.inside(x, y)) {
					continue;
				}

				const edge =
					shape.outline &&
					(!shape.inside(x - 1, y) || !shape.inside(x + 1, y) || !shape.inside(x, y - 1) || !shape.inside(x, y + 1));
				context.fillStyle = edge ? INK : shape.color;
				context.fillRect(x, y, 1, 1);
			}
		}
	}

	return canvas;
}

/** The garden's symbol: a small leafy tree, a cloud of round tufts with a few red apples, on a strip of grass. */
export function drawTreeIcon(): HTMLCanvasElement {
	return paint([
		{ inside: rect(2, 20, 14, 3), color: '#2E9E57', outline: true },
		{ inside: rect(7, 13, 4, 9), color: '#A0683C', outline: true },
		{
			inside: either(circle(9, 6, 5.5), circle(4.5, 10, 4.5), circle(13.5, 10, 4.5), circle(9, 12, 4.5)),
			color: '#2E9E57',
			outline: true,
		},
		{ inside: either(circle(7.5, 4.5, 1.6), circle(3.5, 9, 1.2), circle(12, 8.5, 1.2)), color: '#5CC46E', outline: false },
		{ inside: either(rect(10, 4, 2, 2), rect(5, 12, 2, 2), rect(13, 12, 2, 2)), color: '#E2363A', outline: false },
	]);
}

/** Criatividade's symbol: a watercolour box with six pans and a mixing well, and a brush beside it. */
export function drawPaletteIcon(): HTMLCanvasElement {
	const pans = ['#E2363A', '#FAD01D', '#0254FF', '#2E9E57', '#6D18FF', '#E07A4E'];
	return paint([
		{ inside: rect(0, 1, 13, 22), color: '#FFFFFF', outline: true },
		...pans.map((color, index) => ({
			inside: rect(index % 2 === 0 ? 2 : 7, 3 + Math.floor(index / 2) * 5, 4, 4),
			color,
			outline: false,
		})),
		{ inside: rect(2, 18, 9, 3), color: '#C9CCD3', outline: false },
		{ inside: rect(3, 19, 4, 1), color: '#0254FF', outline: false },
		// The brush: one outlined shape, a pointed tip at the top, then its blue bristles and grey ferrule inside.
		{ inside: (x, y) => x >= 14 && x < 18 && y >= 1 && y < 23 && (y > 2 || x === 15 || x === 16), color: '#FAD01D', outline: true },
		{ inside: rect(15, 2, 2, 5), color: '#0254FF', outline: false },
		{ inside: rect(15, 7, 2, 2), color: '#B4B4C7', outline: false },
	]);
}
