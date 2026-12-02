/**
 * The message the laser bed app sends to the makerspace when it runs inside the laser computer and a cut file
 * has just been saved. The map plays the cut on the laser cutter.
 */
export const LASER_CUT_MESSAGE = 'betakit:laser-cut';

/** The bed size and the cut lines, closed polylines in bed millimetres, in cutting order. */
export type LaserCut = {
	width: number;
	height: number;
	paths: [number, number][][];
};

export type LaserCutMessage = LaserCut & { type: typeof LASER_CUT_MESSAGE };

/** Upper bounds that keep a malformed message from stalling the map. */
const MAX_PATHS = 500;
const MAX_POINTS = 20000;

function finite(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

/** The cut in a received message, or null when the message is not a well-formed laser cut. */
export function readLaserCut(data: unknown): LaserCut | null {
	if (typeof data !== 'object' || data === null) {
		return null;
	}

	const message = data as Record<string, unknown>;

	if (message.type !== LASER_CUT_MESSAGE || !finite(message.width) || !finite(message.height)) {
		return null;
	}

	if (message.width <= 0 || message.height <= 0 || !Array.isArray(message.paths) || message.paths.length > MAX_PATHS) {
		return null;
	}

	const paths: [number, number][][] = [];
	let points = 0;

	for (const path of message.paths) {
		if (!Array.isArray(path)) {
			return null;
		}

		const line: [number, number][] = [];

		for (const point of path) {
			if (!Array.isArray(point) || point.length !== 2 || !finite(point[0]) || !finite(point[1])) {
				return null;
			}

			line.push([point[0], point[1]]);
		}

		points += line.length;

		if (points > MAX_POINTS) {
			return null;
		}

		paths.push(line);
	}

	return { width: message.width, height: message.height, paths };
}
