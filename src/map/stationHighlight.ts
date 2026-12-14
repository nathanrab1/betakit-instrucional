import Phaser from 'phaser';
import type { StationRect } from './station';

/** How far the item's colours move toward white while the avatar is close enough to use it. */
const LIGHTEN = 0.2;
/** Pixels at or below this level on every channel are the ink outline, which stays dark. */
const INK_LEVEL = 40;
/** The marker floats this many world pixels above the item and bobs this far over one period. */
const MARKER_GAP = 3;
const BOB = 3;
const BOB_MS = 1200;
const MARKER_DEPTH = 1001;
const MARKER_TEXTURE = 'station-marker';
/** The tile layers an item's lightened copy is taken from, bottom first. */
const HIGHLIGHT_LAYERS = ['Furniture', 'Foreground'];

/** A yellow chevron pointing down, with an ink outline. */
const MARKER_ART = [
	'AAAAAAAAAA',
	'AYYYYYYYYA',
	'.AYYYYYYA.',
	'..AYYYYA..',
	'...AYYA...',
	'....AA....',
];

export type HighlightRegion = { x: number; y: number; width: number; height: number };

/**
 * Draws an item's tiles from the Furniture and Foreground layers into `context`, its top-left at (0, 0): every row of
 * the item, so a tall item such as the easel comes whole, and an item drawn partly on the Foreground layer, such as the
 * garden tree's canopy, too. Returns whether any tile was drawn.
 */
export function drawItemTiles(map: Phaser.Tilemaps.Tilemap, rect: StationRect, context: CanvasRenderingContext2D): boolean {
	let drawn = false;

	for (let y = 0; y < rect.height; y += map.tileHeight) {
		for (let x = 0; x < rect.width; x += map.tileWidth) {
			for (const layer of HIGHLIGHT_LAYERS) {
				if (!map.getLayer(layer)) {
					continue;
				}

				const tile = map.getTileAtWorldXY(rect.x + x + 1, rect.y + y + 1, false, undefined, layer);
				const tileset = tile?.tileset;
				const coordinates = tile && tileset ? (tileset.getTileTextureCoordinates(tile.index) as { x: number; y: number } | null) : null;
				const source = tileset?.image?.getSourceImage() as CanvasImageSource | undefined;

				if (!tileset || !coordinates || !source) {
					continue;
				}

				context.drawImage(source, coordinates.x, coordinates.y, tileset.tileWidth, tileset.tileHeight, x, y, tileset.tileWidth, tileset.tileHeight);
				drawn = true;
			}
		}
	}

	return drawn;
}

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cssColor(token: string, fallback: string): string {
	const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
	return raw.startsWith('#') ? raw : fallback;
}

function createMarkerTexture(scene: Phaser.Scene): void {
	if (scene.textures.exists(MARKER_TEXTURE)) {
		return;
	}

	const texture = scene.textures.createCanvas(MARKER_TEXTURE, MARKER_ART[0].length, MARKER_ART.length);

	if (!texture) {
		return;
	}

	const context = texture.getContext();
	const colors: Record<string, string> = {
		A: cssColor('--color-ink', '#0D0E12'),
		Y: cssColor('--color-yellow', '#FAD01D'),
	};

	MARKER_ART.forEach((row, y) => {
		[...row].forEach((cell, x) => {
			const color = colors[cell];

			if (color) {
				context.fillStyle = color;
				context.fillRect(x, y, 1, 1);
			}
		});
	});

	texture.refresh();
}

/**
 * Marks an interactive item while the avatar is close enough to use it: the item's drawing lightens (within
 * `region`, outline kept dark) and a yellow marker bobs above it. Hidden otherwise.
 */
export class StationHighlight {
	private readonly lit: Phaser.GameObjects.Image | null = null;
	/** Further strips of the lightened copy, made by `split`. */
	private strips: Phaser.GameObjects.Image[] = [];
	private readonly marker: Phaser.GameObjects.Image;
	private markerY: number;
	private active = false;
	private removed = false;

	constructor(
		scene: Phaser.Scene,
		map: Phaser.Tilemaps.Tilemap,
		rect: StationRect,
		depth: number,
		key: string,
		region: HighlightRegion = { x: 0, y: 0, width: rect.width, height: rect.height },
	) {
		const litKey = `station-lit-${key}`;

		if (this.createLitTexture(scene, map, rect, region, litKey)) {
			this.lit = scene.add.image(rect.x, rect.y, litKey);
			this.lit.setOrigin(0, 0);
			this.lit.setDepth(depth);
			this.lit.setVisible(false);
		}

		createMarkerTexture(scene);
		this.markerY = rect.y + region.y - MARKER_GAP;
		this.marker = scene.add.image(Math.round(rect.x + region.x + region.width / 2), this.markerY, MARKER_TEXTURE);
		this.marker.setOrigin(0.5, 1);
		this.marker.setDepth(MARKER_DEPTH);
		this.marker.setVisible(false);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	setActive(active: boolean): void {
		if (this.removed || active === this.active) {
			return;
		}

		this.active = active;
		this.lit?.setVisible(active);

		for (const strip of this.strips) {
			strip.setVisible(active);
		}

		this.marker.setVisible(active);
	}

	/** Moves the lightened copy to another depth, for an item drawn in front of or behind the avatar by turns. */
	setDepth(depth: number): void {
		this.lit?.setDepth(depth);

		for (const strip of this.strips) {
			strip.setDepth(depth);
		}

	}

	/**
	 * Cuts the lightened copy into upright strips (x and width in pixels from the item's left), for an item drawn as
	 * strips each sorted against the avatar on its own line. Returns them in order, for their depths to follow the item's.
	 */
	split(strips: { x: number; width: number }[]): Phaser.GameObjects.Image[] {
		const lit = this.lit;

		if (!lit || this.removed) {
			return [];
		}

		const images = strips.map((strip, index) => {
			const image = index === 0 ? lit : lit.scene.add.image(lit.x, lit.y, lit.texture.key).setOrigin(0, 0).setDepth(lit.depth).setVisible(this.active);
			image.setCrop(strip.x, 0, strip.width, lit.height);
			return image;
		});
		this.strips.push(...images.slice(1));
		return images;
	}

	/** Moves the marker so its tip sits just above (`x`, `top`), for an item that moves, such as the garden birds. */
	placeMarker(x: number, top: number): void {
		if (this.removed) {
			return;
		}

		this.markerY = Math.round(top - MARKER_GAP);
		this.marker.setPosition(Math.round(x), this.markerY);
	}

		update(time: number): void {
		if (this.removed || !this.active) {
			return;
		}

		// Whole-pixel steps keep the pixel art crisp; reduced motion keeps the marker still.
		const lift = reducedMotion() ? 0 : Math.round(((1 - Math.cos((time / BOB_MS) * Math.PI * 2)) / 2) * BOB);
		this.marker.setY(this.markerY - lift);
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.lit?.destroy();

		for (const strip of this.strips) {
			strip.destroy();
		}

		this.marker.destroy();
	}

	/** Copies the item's tiles from the Furniture and Foreground layers and lightens them inside `region`, outline excluded. */
	private createLitTexture(
		scene: Phaser.Scene,
		map: Phaser.Tilemaps.Tilemap,
		rect: StationRect,
		region: HighlightRegion,
		key: string,
	): boolean {
		if (scene.textures.exists(key)) {
			return true;
		}

		const canvas = document.createElement('canvas');
		canvas.width = rect.width;
		canvas.height = rect.height;
		const context = canvas.getContext('2d');

		if (!context) {
			return false;
		}

		const drawn = drawItemTiles(map, rect, context);

		if (!drawn) {
			return false;
		}

		const image = context.getImageData(region.x, region.y, region.width, region.height);
		const pixels = image.data;

		for (let index = 0; index < pixels.length; index += 4) {
			const ink = pixels[index] <= INK_LEVEL && pixels[index + 1] <= INK_LEVEL && pixels[index + 2] <= INK_LEVEL;

			if (pixels[index + 3] === 0 || ink) {
				continue;
			}

			for (let channel = 0; channel < 3; channel += 1) {
				pixels[index + channel] = Math.round(pixels[index + channel] + (255 - pixels[index + channel]) * LIGHTEN);
			}
		}

		// Only the lightened region is drawn over the item; the rest of the copy is cleared.
		context.clearRect(0, 0, rect.width, rect.height);
		context.putImageData(image, region.x, region.y);
		const texture = scene.textures.addCanvas(key, canvas);
		return texture !== null;
	}
}
