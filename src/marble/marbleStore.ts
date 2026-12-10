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
] as const;

/**
 * The colours a ramp can be painted, red first (the one a ramp gets unless another is chosen). Names are user-facing
 * (pt-BR); `fill` is the bar, `top` its light top line, `map` the colour on the map's small pegboard. No purple: on the
 * map it marks the furniture that answers.
 */
export const RAIL_COLORS = [
	{ kind: 'vermelho', name: 'vermelho', fill: '#E2363A', top: '#F28A8C', map: 0xe2363a },
	{ kind: 'amarelo', name: 'amarelo', fill: '#FAD01D', top: '#FDE88A', map: 0xfad01d },
	{ kind: 'azul', name: 'azul', fill: '#0254FF', top: '#8FB3FF', map: 0x4d86ff },
	{ kind: 'verde', name: 'verde', fill: '#2A9D4B', top: '#8EE08A', map: 0x3fbf62 },
	{ kind: 'rosa', name: 'rosa', fill: '#FF8FC7', top: '#FFC8E3', map: 0xff8fc7 },
	{ kind: 'cinza', name: 'cinza', fill: '#9A98A6', top: '#CBC9D3', map: 0xa9a7b4 },
] as const;

/**
 * The bells' notes, each shown only by its colour (the note's name never shows): dó, ré, mi, sol and lá, rising like a
 * rainbow. `frequency` is the note in Hz (C5 to A5), `light` the bell's shine, `map` its colour on the map. No purple, as
 * for the ramps.
 */
export const BELL_NOTES = [
	{ kind: 'do', color: 'vermelho', fill: '#E2363A', light: '#F28A8C', map: 0xe2363a, frequency: 523.25 },
	{ kind: 're', color: 'laranja', fill: '#FF8A1F', light: '#FFC08A', map: 0xff8a1f, frequency: 587.33 },
	{ kind: 'mi', color: 'amarelo', fill: '#FAD01D', light: '#FDE88A', map: 0xfad01d, frequency: 659.25 },
	{ kind: 'sol', color: 'verde', fill: '#2A9D4B', light: '#8EE08A', map: 0x3fbf62, frequency: 783.99 },
	{ kind: 'la', color: 'azul', fill: '#0254FF', light: '#8FB3FF', map: 0x4d86ff, frequency: 880 },
] as const;

export type BellNote = (typeof BELL_NOTES)[number]['kind'];
/** Bells kept before they had notes were yellow: they ring mi. */
export const DEFAULT_NOTE: BellNote = 'mi';

export function bellNote(kind: BellNote | undefined): (typeof BELL_NOTES)[number] {
	return BELL_NOTES.find((note) => note.kind === kind) ?? BELL_NOTES[2];
}

export type PieceKind = (typeof PIECES)[number]['kind'];
export type RailColor = (typeof RAIL_COLORS)[number]['kind'];
export type Hole = { column: number; row: number };
export type Rail = { from: Hole; to: Hole; color: RailColor };
/** A piece on a hole, turned `turn` × 45° clockwise; a bell also has its note. */
export type Piece = { kind: PieceKind; column: number; row: number; turn: number; note?: BellNote };
/** The rails, the pieces, and the column the marble is dropped above. */
export type MarbleRun = { rails: Rail[]; pieces: Piece[]; start: number };

/** The most rails and pieces kept, so a runaway record stays small. */
export const MAX_ITEMS = 80;

const MARBLE_KEY = 'betakit.marble.v1';

export function railColor(kind: RailColor): (typeof RAIL_COLORS)[number] {
	return RAIL_COLORS.find((color) => color.kind === kind) ?? RAIL_COLORS[0];
}

export function emptyRun(): MarbleRun {
	return { rails: [], pieces: [], start: 1 };
}

/**
 * The run the board opens with the first time, chosen by the owner: a yellow ramp from the top left, an orange bell (ré),
 * a tilted trampoline on the right, a blue bell (lá), a green ramp back to the left, a funnel and a cup under it. Dropped
 * above the first column, the marble rings both bells, bounces on the trampoline and lands in the cup in about 6 s.
 */
export function sampleRun(): MarbleRun {
	return {
		rails: [
			{ from: { column: 0, row: 0 }, to: { column: 6, row: 3 }, color: 'amarelo' },
			{ from: { column: 5, row: 12 }, to: { column: 10, row: 9 }, color: 'verde' },
		],
		pieces: [
			{ kind: 'sino', column: 8, row: 5, turn: 0, note: 're' },
			{ kind: 'trampolim', column: 12, row: 6, turn: 7 },
			{ kind: 'sino', column: 5, row: 9, turn: 0, note: 'la' },
			{ kind: 'funil', column: 3, row: 14, turn: 0 },
			{ kind: 'copinho', column: 3, row: 17, turn: 0 },
		],
		start: 0,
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

	const { from, to, color } = value as Partial<Rail>;
	// Ramps kept before they had colours, or when they could be wood, take the first colour.
	return isHole(from) && isHole(to) && (from.column !== to.column || from.row !== to.row) && (color === undefined || (color as string) === 'madeira' || RAIL_COLORS.some((entry) => entry.kind === color));
}

function isPiece(value: unknown): value is Piece {
	if (!isHole(value)) {
		return false;
	}

	const { kind, turn, note } = value as Partial<Piece>;
	return (
		PIECES.some((piece) => piece.kind === kind) &&
		Number.isInteger(turn) &&
		(turn as number) >= 0 &&
		(turn as number) < 8 &&
		(note === undefined || BELL_NOTES.some((entry) => entry.kind === note))
	);
}

export function readRun(): MarbleRun | null {
	try {
		const raw = localStorage.getItem(MARBLE_KEY);

		if (!raw) {
			return null;
		}

		const stored = JSON.parse(raw) as { version?: unknown; rails?: unknown; pieces?: unknown; start?: unknown };

		// Pegs (`cavilha`) left the box: runs kept with them keep everything else.
		if (Array.isArray(stored.pieces)) {
			stored.pieces = stored.pieces.filter((piece) => (piece as Partial<{ kind: unknown }> | null)?.kind !== 'cavilha');
		}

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
			rails: stored.rails.map(({ from, to, color }) => ({ from: { column: from.column, row: from.row }, to: { column: to.column, row: to.row }, color: RAIL_COLORS.some((entry) => entry.kind === color) ? color : RAIL_COLORS[0].kind })),
			pieces: stored.pieces.map(({ kind, column, row, turn, note }) => (kind === 'sino' ? { kind, column, row, turn, note: note ?? DEFAULT_NOTE } : { kind, column, row, turn })),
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
