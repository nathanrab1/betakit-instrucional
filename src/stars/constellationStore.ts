/**
 * The constellations the participant made in the telescope, kept in this browser's localStorage so they stay in its
 * sky, like the paintings and the beat: each a name and its lines, as pairs of star numbers. A missing or broken record
 * counts as none, entries that do not fit the sky are left out, and a browser that refuses storage only loses the
 * keeping.
 */
import { STARS, type Line } from './sky';

const KEY = 'betakit.constellations.v1';
/** At most this many are kept, and a name is at most this long. */
export const MAX_KEPT = 12;
export const MAX_NAME = 24;

export type Constellation = { name: string; lines: Line[] };
type Stored = { version: 1; constellations: Constellation[] };

function valid(entry: unknown): entry is Constellation {
	if (!entry || typeof entry !== 'object') {
		return false;
	}

	const { name, lines } = entry as Partial<Constellation>;
	return (
		typeof name === 'string' &&
		name.length > 0 &&
		name.length <= MAX_NAME &&
		Array.isArray(lines) &&
		lines.length > 0 &&
		lines.every(
			(line) =>
				Array.isArray(line) &&
				line.length === 2 &&
				line.every((index) => Number.isInteger(index) && index >= 0 && index < STARS.length) &&
				line[0] !== line[1],
		)
	);
}

export function readConstellations(): Constellation[] {
	try {
		const raw = localStorage.getItem(KEY);

		if (!raw) {
			return [];
		}

		const stored = JSON.parse(raw) as Partial<Stored>;

		if (stored.version !== 1 || !Array.isArray(stored.constellations)) {
			return [];
		}

		return stored.constellations.filter(valid).slice(0, MAX_KEPT);
	} catch {
		return [];
	}
}

export function writeConstellations(constellations: Constellation[]): void {
	const stored: Stored = { version: 1, constellations };

	try {
		localStorage.setItem(KEY, JSON.stringify(stored));
	} catch {
		// Storage refused: the constellations last only while the page is open.
	}
}
