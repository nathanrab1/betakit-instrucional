import { interactiveFocus, type AvatarPresence } from './avatarPresence';

const GID_MASK = 0x1fffffff;
/** Feet within this many world pixels beside a station's tile, and in front of it, count as "at the station". */
const REACH_SIDE = 24;
const REACH_FRONT = 48;
/**
 * A front station also counts feet this far up into its tile's lower edge: a collision box may stop short of the tile's
 * foot, so an avatar pressed right against it stands a few pixels above that line (the feet's box is 8 px tall).
 */
const REACH_INTO = 10;
/** A station used from every side counts feet up to one tile away beside it and above it. */
const REACH_AROUND = 32;
/** A tap on a station walks the avatar to this distance in front of its tile, or beside it. */
const STAND_DISTANCE = 16;
/** Behind the tile, the feet stop closer, because the footprint extends upward from them. */
const STAND_BACK = 8;

export type StationRect = {
	x: number;
	y: number;
	width: number;
	height: number;
};

/** `front`: used only from below its tile, like a counter against a wall. `around`: used from any side. */
export type StationReach = 'front' | 'around';

export type StationState = {
	/** The avatar stands at the station and did not just walk there from a tap. */
	near: boolean;
	/** The station's action is running; a new one cannot start. */
	busy: boolean;
};

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function itemGid(tilesets: unknown[], item: string): number {
	for (const tileset of tilesets) {
		if (!isRecord(tileset) || typeof tileset.firstgid !== 'number' || !Array.isArray(tileset.tiles)) {
			continue;
		}

		for (const tile of tileset.tiles) {
			if (!isRecord(tile) || typeof tile.id !== 'number' || !Array.isArray(tile.properties)) {
				continue;
			}

			const marked = tile.properties.some(
				(property) => isRecord(property) && property.name === 'item' && property.value === item,
			);

			if (marked) {
				return tileset.firstgid + tile.id;
			}
		}
	}

	return 0;
}

function itemGids(tilesets: unknown[], items: readonly string[]): Set<number> {
	const gids = new Set<number>();

	for (const tileset of tilesets) {
		if (!isRecord(tileset) || typeof tileset.firstgid !== 'number' || !Array.isArray(tileset.tiles)) {
			continue;
		}

		for (const tile of tileset.tiles) {
			if (!isRecord(tile) || typeof tile.id !== 'number' || !Array.isArray(tile.properties)) {
				continue;
			}

			const marked = tile.properties.some(
				(property) => isRecord(property) && property.name === 'item' && items.includes(String(property.value)),
			);

			if (marked) {
				gids.add(tileset.firstgid + tile.id);
			}
		}
	}

	return gids;
}

/**
 * Widens a tile rectangle to the right over the neighbouring tiles whose `item` is one of `items`, so that
 * a station covers a whole piece of furniture drawn across several tiles.
 */
export function widenOverItems(data: unknown, rect: StationRect, items: readonly string[]): StationRect {
	if (!isRecord(data) || !Array.isArray(data.layers) || !Array.isArray(data.tilesets)) {
		return rect;
	}

	const { width, tilewidth, tileheight } = data;

	if (typeof width !== 'number' || typeof tilewidth !== 'number' || typeof tileheight !== 'number') {
		return rect;
	}

	const gids = itemGids(data.tilesets, items);
	const layers = data.layers.filter(
		(layer): layer is Json & { data: unknown[] } =>
			isRecord(layer) && layer.type === 'tilelayer' && layer.visible !== false && Array.isArray(layer.data),
	);
	const row = Math.floor(rect.y / tileheight);
	let column = Math.floor((rect.x + rect.width) / tilewidth);
	let widened = rect.width;

	while (
		column < width &&
		layers.some((layer) => {
			const value = layer.data[row * width + column];
			return typeof value === 'number' && gids.has(value & GID_MASK);
		})
	) {
		widened += tilewidth;
		column += 1;
	}

	return { ...rect, width: widened };
}

/** World rectangle around every visible tile, on any layer, whose tileset properties give it this `item` value. */
export function findItemArea(data: unknown, item: string): StationRect | null {
	if (!isRecord(data) || !Array.isArray(data.layers) || !Array.isArray(data.tilesets)) {
		return null;
	}

	const { width, tilewidth, tileheight } = data;

	if (typeof width !== 'number' || typeof tilewidth !== 'number' || typeof tileheight !== 'number') {
		return null;
	}

	const gids = itemGids(data.tilesets, [item]);
	let left = Infinity;
	let top = Infinity;
	let right = -Infinity;
	let bottom = -Infinity;

	for (const layer of data.layers) {
		if (!isRecord(layer) || layer.type !== 'tilelayer' || layer.visible === false || !Array.isArray(layer.data)) {
			continue;
		}

		layer.data.forEach((value, index) => {
			if (typeof value !== 'number' || !gids.has(value & GID_MASK)) {
				return;
			}

			const column = index % width;
			const row = Math.floor(index / width);
			left = Math.min(left, column);
			top = Math.min(top, row);
			right = Math.max(right, column + 1);
			bottom = Math.max(bottom, row + 1);
		});
	}

	return Number.isFinite(left)
		? { x: left * tilewidth, y: top * tileheight, width: (right - left) * tilewidth, height: (bottom - top) * tileheight }
		: null;
}

/** World rectangle of the first visible tile whose tileset properties give it this `item` value. */
export function findItemTile(data: unknown, item: string): StationRect | null {
	if (!isRecord(data) || !Array.isArray(data.layers) || !Array.isArray(data.tilesets)) {
		return null;
	}

	const { width, tilewidth, tileheight } = data;

	if (typeof width !== 'number' || typeof tilewidth !== 'number' || typeof tileheight !== 'number') {
		return null;
	}

	const gid = itemGid(data.tilesets, item);

	if (gid === 0) {
		return null;
	}

	for (const layer of data.layers) {
		if (!isRecord(layer) || layer.type !== 'tilelayer' || layer.visible === false || !Array.isArray(layer.data)) {
			continue;
		}

		const index = layer.data.findIndex((value) => typeof value === 'number' && (value & GID_MASK) === gid);

		if (index >= 0) {
			return {
				x: (index % width) * tilewidth,
				y: Math.floor(index / width) * tileheight,
				width: tilewidth,
				height: tileheight,
			};
		}
	}

	return null;
}

function portraitViewport(): boolean {
	return window.matchMedia('(orientation: portrait)').matches;
}

/**
 * Furniture the participant uses from the front, below its tile, or with `around` from any side. Standing
 * there offers an action that the page's button, the E key, or a tap on the tile starts; the action turns
 * the avatar toward the tile first. While `busy`, a new start is ignored.
 */
export class Station {
	private near = false;
	private busy = false;
	private walking = false;
	private removed = false;
	private published = '';

	constructor(
		private readonly avatar: AvatarPresence,
		readonly rect: StationRect,
		private readonly act: () => void,
		private readonly onChange: (state: StationState) => void,
		private readonly reach: StationReach = 'front',
		/** For an `around` station: how far beside and above its tile the feet still reach it. */
		private readonly aroundDistance: number = REACH_AROUND,
		/** How far below its tile the feet still reach it. */
		private readonly frontDistance: number = REACH_FRONT,
	) {
		window.addEventListener('keydown', this.onKeyDown);
	}

	get isBusy(): boolean {
		return this.busy;
	}

	hits(x: number, y: number): boolean {
		const { rect } = this;
		return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
	}

	/** A tap on the tile: start when already there, otherwise walk up to it and start on arrival. */
	request(): void {
		if (this.removed || this.busy) {
			return;
		}

		if (this.near) {
			this.start();
			return;
		}

		const spot = this.standingSpot();
		this.avatar.setDestination(spot.x, spot.y);
		this.walking = this.avatar.hasDestination();
		this.publish();
	}

	/** The page's action button and the E key. */
	start(): void {
		if (this.removed || this.busy || !this.near) {
			return;
		}

		this.walking = false;
		this.faceStation();
		this.act();
		this.publish();
	}

	setBusy(busy: boolean): void {
		if (this.removed) {
			return;
		}

		this.busy = busy;
		this.publish();
	}

	/**
	 * `rivals` are stations whose reach can overlap this one's: where both reach the avatar, only the closer one
	 * counts as near, so one place never lights up two pieces of furniture or starts both with E. With `enabled`
	 * false it does not count as near at all, as for the house cat beside a piece of furniture.
	 */
	update(rivals: readonly Station[] = [], enabled = true): void {
		if (this.removed) {
			return;
		}

		const distance = this.distance();
		this.near =
			enabled &&
			this.inReach() &&
			!rivals.some((rival, index) => {
				if (rival === this || rival.removed || !rival.inReach()) {
					return false;
				}

				// At the same distance, the one listed first wins.
				const other = rival.distance();
				return other < distance || (other === distance && index < rivals.indexOf(this));
			});

		if (this.walking && !this.avatar.hasDestination()) {
			this.walking = false;
			this.start();
		}

		this.publish();
	}

	/** Whether the avatar stands where this station could be used, whether or not a rival answers there. */
	reaches(): boolean {
		return !this.removed && this.inReach();
	}

	/** Whether the avatar's feet are in the ring of places around the tile from which it can be used. */
	private inReach(): boolean {
		const pose = this.avatar.pose();
		const { rect } = this;
		// Collisions keep the feet out of the tile itself, so the box around it is the ring of places beside it.
		const around = this.reach === 'around';
		const side = around ? this.aroundDistance : REACH_SIDE;
		const top = around ? rect.y - this.aroundDistance : rect.y + rect.height - REACH_INTO;
		return (
			pose.x >= rect.x - side &&
			pose.x <= rect.x + rect.width + side &&
			pose.y >= top &&
			pose.y <= rect.y + rect.height + this.frontDistance
		);
	}

	/** How far the avatar's feet are from the tile's nearest edge (0 inside it). */
	private distance(): number {
		const pose = this.avatar.pose();
		const { rect } = this;
		const dx = Math.max(rect.x - pose.x, 0, pose.x - (rect.x + rect.width));
		const dy = Math.max(rect.y - pose.y, 0, pose.y - (rect.y + rect.height));
		return Math.hypot(dx, dy);
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		window.removeEventListener('keydown', this.onKeyDown);
	}

	/** Where a tap sends the avatar: in front of the tile, or for an `around` station the nearest of its four sides. */
	private standingSpot(): { x: number; y: number } {
		const { rect } = this;
		const centerX = rect.x + rect.width / 2;
		const front = { x: centerX, y: rect.y + rect.height + STAND_DISTANCE };

		if (this.reach === 'front') {
			return front;
		}

		// Beside the tile, the feet stand level with its lower part, so the footprint stays alongside it.
		const sideY = rect.y + rect.height * 0.75;
		const spots = [
			front,
			{ x: centerX, y: rect.y - STAND_BACK },
			{ x: rect.x - STAND_DISTANCE, y: sideY },
			{ x: rect.x + rect.width + STAND_DISTANCE, y: sideY },
		];
		const pose = this.avatar.pose();
		const distance = (spot: { x: number; y: number }) => (spot.x - pose.x) ** 2 + (spot.y - pose.y) ** 2;
		return spots.reduce((best, spot) => (distance(spot) < distance(best) ? spot : best));
	}

	private faceStation(): void {
		const pose = this.avatar.pose();
		const { rect } = this;

		if (this.reach === 'around') {
			// Face the side the avatar stands at; beside a wide piece of furniture its centre can be far off.
			if (pose.x < rect.x) {
				this.avatar.face('right');
			} else if (pose.x > rect.x + rect.width) {
				this.avatar.face('left');
			} else {
				this.avatar.face(pose.y <= rect.y ? 'down' : 'up');
			}

			return;
		}

		const dx = this.rect.x + this.rect.width / 2 - pose.x;
		const dy = this.rect.y + this.rect.height / 2 - pose.y;

		if (Math.abs(dx) > Math.abs(dy)) {
			this.avatar.face(dx < 0 ? 'left' : 'right');
		} else {
			this.avatar.face(dy < 0 ? 'up' : 'down');
		}
	}

	/** Reports changes only. While a tap is still walking the avatar over, it does not count as near yet. */
	private publish(): void {
		const state = { near: this.near && !this.walking, busy: this.busy };
		const key = `${state.near}:${state.busy}`;

		if (key === this.published) {
			return;
		}

		this.published = key;
		this.onChange(state);
	}

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (event.code !== 'KeyE' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) {
			return;
		}

		if (!this.near || this.busy || interactiveFocus() || portraitViewport() || document.visibilityState !== 'visible') {
			return;
		}

		event.preventDefault();
		this.start();
	};
}
