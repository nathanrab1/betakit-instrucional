import { interactiveFocus, type AvatarPresence } from './avatarPresence';

const GID_MASK = 0x1fffffff;
/** Feet within this many world pixels beside a station's tile, and in front of it, count as "at the station". */
const REACH_SIDE = 24;
const REACH_FRONT = 48;
/** A tap on a station walks the avatar to this distance in front of its tile. */
const STAND_DISTANCE = 16;

export type StationRect = {
	x: number;
	y: number;
	width: number;
	height: number;
};

export type StationState = {
	/** The avatar stands in front of the station and did not just walk there from a tap. */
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
 * Furniture the participant uses from the front, below its tile. Standing there offers an action that the
 * page's button, the E key, or a tap on the tile starts; the action turns the avatar toward the tile first.
 * While `busy`, a new start is ignored.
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

		this.avatar.setDestination(this.rect.x + this.rect.width / 2, this.rect.y + this.rect.height + STAND_DISTANCE);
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

	update(): void {
		if (this.removed) {
			return;
		}

		const pose = this.avatar.pose();
		const { rect } = this;
		this.near =
			pose.x >= rect.x - REACH_SIDE &&
			pose.x <= rect.x + rect.width + REACH_SIDE &&
			pose.y >= rect.y + rect.height &&
			pose.y <= rect.y + rect.height + REACH_FRONT;

		if (this.walking && !this.avatar.hasDestination()) {
			this.walking = false;
			this.start();
		}

		this.publish();
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		window.removeEventListener('keydown', this.onKeyDown);
	}

	private faceStation(): void {
		const pose = this.avatar.pose();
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
