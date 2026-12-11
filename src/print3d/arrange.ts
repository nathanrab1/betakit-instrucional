/** The footprint of a piece on the bed, in millimetres. */
export type Footprint = { width: number; depth: number };
export type Spot = { x: number; y: number };

/** Candidate positions are tried on this grid, in millimetres, laid from the bed's centre. */
const STEP = 1;

/**
 * Lays the pieces on a square bed, in order, each as close to the bed's centre as it can stand: the first in the
 * middle, the next ones around it, toward the edges. Every piece keeps `margin` from the edges and `gap` from the
 * others. A piece that no longer fits gets null, and the ones after it are still tried.
 */
export function arrangeFromCentre(pieces: Footprint[], side: number, margin: number, gap: number): (Spot | null)[] {
	const centre = side / 2;
	const taken: { x: number; y: number; width: number; depth: number }[] = [];

	return pieces.map((piece) => {
		const low = { x: margin, y: margin };
		const high = { x: side - margin - piece.width, y: side - margin - piece.depth };

		if (high.x < low.x || high.y < low.y) {
			return null;
		}

		// The grid passes through the spot that centres the piece, so a lone piece sits exactly in the middle.
		const xs = gridAround(centre - piece.width / 2, low.x, high.x);
		const ys = gridAround(centre - piece.depth / 2, low.y, high.y);
		let best: Spot | null = null;
		let bestDistance = Infinity;

		for (const y of ys) {
			const dy = y + piece.depth / 2 - centre;

			for (const x of xs) {
				const dx = x + piece.width / 2 - centre;
				// A hair of preference for the front and the left, so equal spots are chosen the same way every time.
				const distance = dx * dx + dy * dy + (x + y) * 1e-6;

				if (distance >= bestDistance) {
					continue;
				}

				const clear = taken.every(
					(other) =>
						x + piece.width + gap <= other.x ||
						other.x + other.width + gap <= x ||
						y + piece.depth + gap <= other.y ||
						other.y + other.depth + gap <= y,
				);

				if (clear) {
					best = { x, y };
					bestDistance = distance;
				}
			}
		}

		if (best) {
			taken.push({ ...best, width: piece.width, depth: piece.depth });
		}

		return best;
	});
}

/** Every grid value from `low` to `high` that lies a whole number of steps from `start`. */
function gridAround(start: number, low: number, high: number): number[] {
	const values: number[] = [];
	const first = start - Math.floor((start - low) / STEP) * STEP;

	for (let value = first; value <= high + 1e-9; value += STEP) {
		values.push(value);
	}

	return values;
}
