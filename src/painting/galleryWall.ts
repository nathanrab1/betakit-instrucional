/**
 * The gray gallery wall in the Criatividade room and where paintings hang on it, shared by the map, which hangs
 * the frames, and the painting editor, which draws the same wall when the participant picks a spot. Distances
 * are map pixels from the wall's top-left corner (its `gallery_wall` tiles, furniture tiles 212–217).
 */

/** Value of the `item` tile property of the gallery wall's tiles. */
export const GALLERY_WALL_ITEM = 'gallery_wall';

/** The pixel art painting, 18 × 24 squares, shows one pixel per square. */
export const PAINTING = { width: 18, height: 24 };
/** A hung frame: outer size, and the painting inside its ink and wood border, again one pixel per square. */
export const FRAME = { width: PAINTING.width + 8, height: PAINTING.height + 8, border: 4 };
/** The frames' top edge, below the room's top wall line. */
export const FRAME_TOP = 6;
/** An empty spot shows its nail. */
export const NAIL = { size: 3, top: 18 };
/** Spots are 2 tiles apart; the first is centred one tile in from the wall's left edge. */
const SLOT_FIRST = 32;
const SLOT_SPACING = 64;

export const FRAME_COLORS = { ink: '#0D0E12', wood: '#C8894A', shadow: 'rgba(13, 14, 18, 0.22)' };

/** The horizontal centre of a spot, from the wall's left edge. */
export function slotCenter(slot: number): number {
	return SLOT_FIRST + slot * SLOT_SPACING;
}

/** Draws a frame with its painting, its top-left at `left`, `top`, at one canvas pixel per map pixel. */
export function drawFrame(context: CanvasRenderingContext2D, left: number, top: number, painting: CanvasImageSource): void {
	context.fillStyle = FRAME_COLORS.shadow;
	context.fillRect(left + 2, top + 2, FRAME.width, FRAME.height);
	context.fillStyle = FRAME_COLORS.ink;
	context.fillRect(left, top, FRAME.width, FRAME.height);
	context.fillStyle = FRAME_COLORS.wood;
	context.fillRect(left + 1, top + 1, FRAME.width - 2, FRAME.height - 2);
	context.fillStyle = FRAME_COLORS.ink;
	const inner = FRAME.border - 1;
	context.fillRect(left + inner, top + inner, FRAME.width - inner * 2, FRAME.height - inner * 2);
	context.drawImage(painting, left + FRAME.border, top + FRAME.border, PAINTING.width, PAINTING.height);
}

type TileLayer = { type: string; name: string; data: number[] };
type Tileset = { firstgid: number; image: string; columns: number; tiles?: { id: number; properties?: { name: string; value: unknown }[] }[] };
type MapData = { width: number; tilewidth: number; tileheight: number; layers: TileLayer[]; tilesets: Tileset[] };

/** The wall's tiles in the runtime map: the tileset image to read and each tile's place on the wall. */
export type GalleryWallTiles = {
	image: string;
	columns: number;
	tileSize: number;
	width: number;
	height: number;
	cells: { x: number; y: number; tile: number }[];
};

/** Finds the gallery wall's tiles in the runtime map JSON; `image` is relative to the map file. */
export function readGalleryWall(data: unknown): GalleryWallTiles | null {
	const map = data as MapData;

	if (!map || !Array.isArray(map.layers) || !Array.isArray(map.tilesets) || map.tilewidth !== map.tileheight) {
		return null;
	}

	for (const tileset of map.tilesets) {
		const ids = new Set(
			(tileset.tiles ?? [])
				.filter((tile) => tile.properties?.some((property) => property.name === 'item' && property.value === GALLERY_WALL_ITEM))
				.map((tile) => tile.id),
		);

		if (ids.size === 0) {
			continue;
		}

		const found: { column: number; row: number; tile: number }[] = [];

		for (const layer of map.layers) {
			if (layer.type !== 'tilelayer' || !Array.isArray(layer.data)) {
				continue;
			}

			layer.data.forEach((gid, index) => {
				const tile = (gid & 0x1fffffff) - tileset.firstgid;

				if (ids.has(tile)) {
					found.push({ column: index % map.width, row: Math.floor(index / map.width), tile });
				}
			});
		}

		if (found.length === 0) {
			return null;
		}

		const left = Math.min(...found.map((cell) => cell.column));
		const top = Math.min(...found.map((cell) => cell.row));
		const size = map.tilewidth;
		return {
			image: tileset.image,
			columns: tileset.columns,
			tileSize: size,
			width: (Math.max(...found.map((cell) => cell.column)) - left + 1) * size,
			height: (Math.max(...found.map((cell) => cell.row)) - top + 1) * size,
			cells: found.map((cell) => ({ x: (cell.column - left) * size, y: (cell.row - top) * size, tile: cell.tile })),
		};
	}

	return null;
}
