/**
 * The cross-stitch embroidery, kept in this browser's localStorage so it survives a reload, like the paintings and the
 * beat: one thread colour index per cell, or -1 for bare fabric. A missing, broken or out-of-shape record counts as
 * none, and a browser that refuses storage only loses the keeping.
 */

/**
 * The fabric, in stitches across and down: the size of the print on the front of the T-shirt the avatar wears from
 * the mannequin (`src/embroidery/wornShirt.ts`) at most, so every stitch shows there one map pixel to one stitch. A
 * record kept from the 9-column fabric loses its two side columns; any other shape falls back to the heart.
 */
export const COLUMNS = 7;
/** The previous fabric width, whose records are trimmed to fit rather than dropped. */
const LEGACY_COLUMNS = 9;
export const ROWS = 6;

/** The threads, in palette order. Names are user-facing (pt-BR). */
export const THREADS = [
	{ name: 'vermelho', color: '#E2363A' },
	{ name: 'laranja', color: '#F28A2E' },
	{ name: 'amarelo', color: '#FAD01D' },
	{ name: 'verde', color: '#2A9D4B' },
	{ name: 'azul', color: '#0254FF' },
	{ name: 'roxo', color: '#6D18FF' },
	{ name: 'rosa', color: '#F07AB0' },
	{ name: 'preto', color: '#0D0E12' },
	{ name: 'branco', color: '#FFFFFF' },
] as const;

const EMBROIDERY_KEY = 'betakit.embroidery.v1';

export type StoredEmbroidery = { version: 1; cells: number[] };

export function emptyCells(): number[] {
	return Array.from({ length: COLUMNS * ROWS }, () => -1);
}

/** A small red heart in the middle of the fabric, shown the first time so the page does not open blank. */
export function sampleCells(): number[] {
	const cells = emptyCells();
	const heart = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
	const left = Math.floor((COLUMNS - heart[0].length) / 2);
	const top = Math.floor((ROWS - heart.length) / 2);

	heart.forEach((line, row) => {
		[...line].forEach((mark, column) => {
			if (mark === 'X') {
				cells[(top + row) * COLUMNS + left + column] = 0;
			}
		});
	});

	return cells;
}

export function readEmbroidery(): number[] | null {
	try {
		const raw = localStorage.getItem(EMBROIDERY_KEY);

		if (!raw) {
			return null;
		}

		const stored = JSON.parse(raw) as Partial<StoredEmbroidery>;
		let { cells } = stored;

		if (Array.isArray(cells) && cells.length === LEGACY_COLUMNS * ROWS) {
			const trim = (LEGACY_COLUMNS - COLUMNS) / 2;
			cells = cells.filter((_, index) => {
				const column = index % LEGACY_COLUMNS;
				return column >= trim && column < LEGACY_COLUMNS - trim;
			});
		}

		if (
			stored.version !== 1 ||
			!Array.isArray(cells) ||
			cells.length !== COLUMNS * ROWS ||
			!cells.every((cell) => Number.isInteger(cell) && cell >= -1 && cell < THREADS.length)
		) {
			return null;
		}

		return cells;
	} catch {
		return null;
	}
}

export function writeEmbroidery(cells: number[]): void {
	const stored: StoredEmbroidery = { version: 1, cells };

	try {
		localStorage.setItem(EMBROIDERY_KEY, JSON.stringify(stored));
	} catch {
		// Storage refused: the embroidery lasts only while the page is open.
	}
}
