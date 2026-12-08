/**
 * The last beat, kept in this browser's localStorage so it survives a reload, like the paintings: which cells are on
 * and the BPM. A missing, broken or out-of-range record counts as none, and a browser that refuses storage only
 * loses the keeping.
 */
import { BPM_MAX, BPM_MIN, DRUMS, STEPS } from './drums';

const BEAT_KEY = 'betakit.beat.v1';

export type StoredBeat = { version: 1; bpm: number; grid: boolean[][] };

export function readBeat(): { bpm: number; grid: boolean[][] } | null {
	try {
		const raw = localStorage.getItem(BEAT_KEY);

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
			grid.length !== DRUMS.length ||
			!grid.every((row) => Array.isArray(row) && row.length === STEPS && row.every((cell) => typeof cell === 'boolean'))
		) {
			return null;
		}

		return { bpm, grid };
	} catch {
		return null;
	}
}

export function writeBeat(bpm: number, grid: boolean[][]): void {
	const beat: StoredBeat = { version: 1, bpm, grid };

	try {
		localStorage.setItem(BEAT_KEY, JSON.stringify(beat));
	} catch {
		// Storage refused: the beat lasts only while the page is open.
	}
}
