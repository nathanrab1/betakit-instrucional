/**
 * The notes pinned on the cork board in the Sala / Cozinha, kept in this browser's localStorage so they survive a
 * reload, like the paintings and the embroidery: each note's colour, text and place on the cork, the last one on top.
 * A missing, broken or out-of-shape record counts as none, and a browser that refuses storage only loses the keeping.
 */

/** The post-it colours, in palette order. Names are user-facing (pt-BR). */
export const NOTE_COLORS = [
	{ name: 'amarelo', color: '#FAD01D' },
	{ name: 'rosa', color: '#FF8FC7' },
	{ name: 'azul', color: '#8FB3FF' },
	{ name: 'verde', color: '#8EE08A' },
] as const;

/** The longest note, in characters, and the most notes the board holds. */
export const NOTE_LENGTH = 60;
export const MAX_NOTES = 10;

/** A post-it's side on the map's board, in map pixels. */
export const NOTE_SIZE = 9;

/** The cork inside the purple frame, in map pixels: notes are placed on it, from its top-left. */
export const CORK = { width: 50, height: 44 };

/** Where the cork starts, in pixels from the top-left of the board's tiles (the board's frame is 4 px). */
export const CORK_ON_BOARD = { x: 14, y: 12 };

/** Where a new note goes: the first of these places with no note on it, else the middle. */
export const NOTE_SPOTS = [
	{ x: 2, y: 2 },
	{ x: 14, y: 4 },
	{ x: 27, y: 1 },
	{ x: 39, y: 4 },
	{ x: 4, y: 18 },
	{ x: 17, y: 21 },
	{ x: 30, y: 17 },
	{ x: 41, y: 23 },
	{ x: 8, y: 33 },
	{ x: 26, y: 34 },
] as const;

/** A note: its colour index, its text and its top-left on the cork, in whole map pixels. */
export type Note = { color: number; text: string; x: number; y: number };
export type StoredNotes = { version: 1; notes: Note[] };

const NOTES_KEY = 'betakit.notes.v1';

/** The farthest a note's top-left goes, so it stays on the cork. */
export const NOTE_LIMIT = { x: CORK.width - NOTE_SIZE, y: CORK.height - NOTE_SIZE };

export function clampNote(x: number, y: number): { x: number; y: number } {
	return {
		x: Math.min(NOTE_LIMIT.x, Math.max(0, Math.round(x))),
		y: Math.min(NOTE_LIMIT.y, Math.max(0, Math.round(y))),
	};
}

/** One yellow note the first time, so the board does not open bare. */
export function sampleNotes(): Note[] {
	return [{ color: 0, text: 'Bem-vindo! Deixe aqui o seu recado.', ...NOTE_SPOTS[0] }];
}

/** A place for a new note: the first spot that no note covers. */
export function freeSpot(notes: readonly Note[]): { x: number; y: number } {
	const spot = NOTE_SPOTS.find((place) => notes.every((note) => Math.abs(note.x - place.x) >= NOTE_SIZE || Math.abs(note.y - place.y) >= NOTE_SIZE));
	return spot ? { ...spot } : clampNote(NOTE_LIMIT.x / 2, NOTE_LIMIT.y / 2);
}

function isText(color: unknown, text: unknown): boolean {
	return (
		Number.isInteger(color) &&
		(color as number) >= 0 &&
		(color as number) < NOTE_COLORS.length &&
		typeof text === 'string' &&
		text.trim().length > 0 &&
		text.length <= NOTE_LENGTH
	);
}

function isPlace(x: unknown, y: unknown): boolean {
	return Number.isInteger(x) && Number.isInteger(y) && (x as number) >= 0 && (y as number) >= 0 && (x as number) <= NOTE_LIMIT.x && (y as number) <= NOTE_LIMIT.y;
}

export function readNotes(): Note[] | null {
	try {
		const raw = localStorage.getItem(NOTES_KEY);

		if (!raw) {
			return null;
		}

		const stored = JSON.parse(raw) as { version?: unknown; notes?: unknown };

		if (stored.version !== 1 || !Array.isArray(stored.notes) || stored.notes.length > MAX_NOTES) {
			return null;
		}

		const notes: Note[] = [];

		for (const [index, entry] of stored.notes.entries()) {
			// The first notes had no place: one entry per spot, a note or null.
			if (entry === null) {
				continue;
			}

			const { color, text, x, y } = entry as Partial<Note>;

			if (!isText(color, text)) {
				return null;
			}

			const place = isPlace(x, y) ? { x: x as number, y: y as number } : NOTE_SPOTS[index];
			notes.push({ color: color as number, text: text as string, x: place.x, y: place.y });
		}

		return notes;
	} catch {
		return null;
	}
}

export function writeNotes(notes: Note[]): void {
	const stored: StoredNotes = { version: 1, notes };

	try {
		localStorage.setItem(NOTES_KEY, JSON.stringify(stored));
	} catch {
		// Storage refused: the notes last only while the page is open.
	}
}
