/**
 * The marble run built on the pegboard in the laser room, kept in this browser's localStorage so it survives a reload,
 * like the paintings and the notes: the rails, each between two holes, and the pieces, each on a hole and turned in
 * steps of 45°. A missing, broken or out-of-shape record counts as none, and a browser that refuses storage only loses
 * the keeping. It also keeps the column the marble is dropped above.
 */

/** The pegboard's holes, across and down. */
export const COLUMNS = 14;
export const ROWS = 18;

/** The pieces in the box, in its order. Names are user-facing (pt-BR). */
export const PIECES = [
	{ kind: 'funil', name: 'funil' },
	{ kind: 'copinho', name: 'copinho' },
	{ kind: 'sino', name: 'sino' },
	{ kind: 'xilofone', name: 'xilofone' },
	{ kind: 'trampolim', name: 'trampolim' },
	{ kind: 'cavilha', name: 'cavilha' },
] as const;

export type PieceKind = (typeof PIECES)[number]['kind'];
export type Hole = { column: number; row: number };
export type Rail = { from: Hole; to: Hole };
/** A piece on a hole, turned `turn` × 45° clockwise. */
export type Piece = { kind: PieceKind; column: number; row: number; turn: number };
/** The rails, the pieces, and the column the marble is dropped above. */
export type MarbleRun = { rails: Rail[]; pieces: Piece[]; start: number };

/** The most rails and pieces kept, so a runaway record stays small. */
export const MAX_ITEMS = 80;

const MARBLE_KEY = 'betakit.marble.v1';

export function emptyRun(): MarbleRun {
	return { rails: [], pieces: [], start: 1 };
}

/**
 * A small run the first time, so the board does not open bare and its marble reaches the cup: a rail down to the right
 * into an upright stop, a long rail back to the left, another stop, and a cup under it.
 */
export function sampleRun(): MarbleRun {
	return {
		rails: [
			{ from: { column: 1, row: 2 }, to: { column: 10, row: 4 } },
			{ from: { column: 12, row: 2 }, to: { column: 12, row: 7 } },
			{ from: { column: 12, row: 7 }, to: { column: 3, row: 10 } },
			{ from: { column: 1, row: 8 }, to: { column: 1, row: 13 } },
		],
		pieces: [{ kind: 'copinho', column: 2, row: 14, turn: 0 }],
		start: 2,
	};
}

function isHole(value: unknown): value is Hole {
	if (typeof value !== 'object' || value === null) {
		return false;
	}

	const { column, row } = value as Partial<Hole>;
	return Number.isInteger(column) && Number.isInteger(row) && (column as number) >= 0 && (column as number) < COLUMNS && (row as number) >= 0 && (row as number) < ROWS;
}

function isRail(value: unknown): value is Rail {
	if (typeof value !== 'object' || value === null) {
		return false;
	}

	const { from, to } = value as Partial<Rail>;
	return isHole(from) && isHole(to) && (from.column !== to.column || from.row !== to.row);
}

function isPiece(value: unknown): value is Piece {
	if (!isHole(value)) {
		return false;
	}

	const { kind, turn } = value as Partial<Piece>;
	return PIECES.some((piece) => piece.kind === kind) && Number.isInteger(turn) && (turn as number) >= 0 && (turn as number) < 8;
}

export function readRun(): MarbleRun | null {
	try {
		const raw = localStorage.getItem(MARBLE_KEY);

		if (!raw) {
			return null;
		}

		const stored = JSON.parse(raw) as { version?: unknown; rails?: unknown; pieces?: unknown; start?: unknown };

		if (
			stored.version !== 1 ||
			!Array.isArray(stored.rails) ||
			!Array.isArray(stored.pieces) ||
			stored.rails.length + stored.pieces.length > MAX_ITEMS ||
			!stored.rails.every(isRail) ||
			!stored.pieces.every(isPiece)
		) {
			return null;
		}

		return {
			rails: stored.rails.map(({ from, to }) => ({ from: { column: from.column, row: from.row }, to: { column: to.column, row: to.row } })),
			pieces: stored.pieces.map(({ kind, column, row, turn }) => ({ kind, column, row, turn })),
			// Runs kept before the drop point could be moved drop above the second column.
			start: Number.isInteger(stored.start) && (stored.start as number) >= 0 && (stored.start as number) < COLUMNS ? (stored.start as number) : 1,
		};
	} catch {
		return null;
	}
}

export function writeRun(run: MarbleRun): void {
	try {
		localStorage.setItem(MARBLE_KEY, JSON.stringify({ version: 1, ...run }));
	} catch {
		// Storage refused: the run lasts only while the page is open.
	}
}
