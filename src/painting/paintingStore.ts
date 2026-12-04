import { HANG_SLOTS, isPaintingThumbnail } from './paintingMessage';

/**
 * The paintings kept in this browser's localStorage so they survive a reload: the ones hung on the
 * Criatividade wall, and the painting in progress left on the easel. This is the only permanent storage in the
 * app, approved by the owner for these paintings alone. Each is an 18 × 24 PNG data URL, one pixel per square.
 *
 * The wall is a JSON array with one painting or null per spot; hanging on a spot replaces the one stored there,
 * and nothing removes them. The easel holds at most one painting, cleared when it is hung or wiped blank.
 */
const WALL_KEY = 'betakit.wall-paintings.v1';
const EASEL_KEY = 'betakit.easel-painting.v1';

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

/** The painting in progress left on the easel, or null for a blank canvas. */
export function loadEasel(): string | null {
	try {
		const stored = localStorage.getItem(EASEL_KEY);
		return isPaintingThumbnail(stored) ? stored : null;
	} catch {
		return null;
	}
}

/** Stores the painting in progress on the easel; null clears it. Returns false when the browser refuses. */
export function saveEasel(image: string | null): boolean {
	try {
		if (image === null) {
			localStorage.removeItem(EASEL_KEY);
			return true;
		}

		if (!isPaintingThumbnail(image)) {
			return false;
		}

		localStorage.setItem(EASEL_KEY, image);
		return true;
	} catch {
		return false;
	}
}
