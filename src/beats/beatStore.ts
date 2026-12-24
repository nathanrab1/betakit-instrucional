/**
 * The last beat and the last melody, each kept in this browser's localStorage so it survives a reload, like the
 * paintings: which cells are on and the BPM. A missing, broken or out-of-range record counts as none, and a browser that refuses storage only
 * loses the keeping.
 */
import { BPM_MAX, BPM_MIN, STEPS } from './drums';

/** Where the beat and the melody are kept. */
export const BEAT_KEY = 'betakit.beat.v1';
export const MELODY_KEY = 'betakit.melody.v1';

export type StoredBeat = { version: 1; bpm: number; grid: boolean[][] };

/** Reads the record under `key`, with `rows` rows of 16 steps. */
export function readBeat(key: string, rows: number): { bpm: number; grid: boolean[][] } | null {
	try {
		const raw = localStorage.getItem(key);

		if (!raw) {
			return null;
		}

		const beat = JSON.parse(raw) as Partial<StoredBeat>;
		const { bpm, grid } = beat;

		if (
			beat.version !== 1 ||
			typeof bpm !== 'number' ||
			!Number.isInteger(bpm) ||
			bpm < BPM_MIN ||
			bpm > BPM_MAX ||
			!Array.isArray(grid) ||
			grid.length !== rows ||
			!grid.every((row) => Array.isArray(row) && row.length === STEPS && row.every((cell) => typeof cell === 'boolean'))
		) {
			return null;
		}

		return { bpm, grid };
	} catch {
		return null;
	}
}

export function writeBeat(key: string, bpm: number, grid: boolean[][]): void {
	const beat: StoredBeat = { version: 1, bpm, grid };

	try {
		localStorage.setItem(key, JSON.stringify(beat));
	} catch {
		// Storage refused: the beat or melody lasts only while the page is open.
	}
}
