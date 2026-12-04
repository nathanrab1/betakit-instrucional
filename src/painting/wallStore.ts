import { HANG_SLOTS, isPaintingThumbnail } from './paintingMessage';

/**
 * The paintings hung on the Criatividade wall, kept in this browser's localStorage so they survive a reload.
 * This is the only permanent storage in the app, approved by the owner for the wall paintings alone: the
 * painting in progress on the easel is not kept. The value is a JSON array with one PNG data URL or null per
 * wall spot. Hanging a painting on a spot replaces the one stored there; nothing removes them.
 */
const WALL_KEY = 'betakit.wall-paintings.v1';

export type WallPaintings = (string | null)[];

function empty(): WallPaintings {
	return new Array(HANG_SLOTS).fill(null);
}

/** The stored wall, one entry per spot; anything unreadable or invalid counts as an empty spot. */
export function loadWall(): WallPaintings {
	try {
		const raw = localStorage.getItem(WALL_KEY);
		const stored: unknown = raw ? JSON.parse(raw) : null;

		if (!Array.isArray(stored)) {
			return empty();
		}

		return empty().map((_, slot) => (isPaintingThumbnail(stored[slot]) ? stored[slot] : null));
	} catch {
		return empty();
	}
}

/** Stores a painting on a wall spot. Returns false when the browser refuses to store it. */
export function saveWallPainting(slot: number, image: string): boolean {
	if (!Number.isInteger(slot) || slot < 0 || slot >= HANG_SLOTS || !isPaintingThumbnail(image)) {
		return false;
	}

	const wall = loadWall();
	wall[slot] = image;

	try {
		localStorage.setItem(WALL_KEY, JSON.stringify(wall));
		return true;
	} catch {
		return false;
	}
}
