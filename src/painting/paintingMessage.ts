/**
 * Messages the painting editor sends to the makerspace when it runs inside the easel's dialog: the painting
 * in progress, for the easel's canvas, and a painting to hang on the wall.
 */
export const PAINTING_MESSAGE = 'betakit:painting';
export const HANG_MESSAGE = 'betakit:hang-painting';

/** The four spots on the Criatividade wall. */
export const HANG_SLOTS = 4;

export type PaintingMessage = { type: typeof PAINTING_MESSAGE; image: string | null };
export type HangMessage = { type: typeof HANG_MESSAGE; slot: number; image: string };

/** A small PNG thumbnail is far below this; a larger value is not a thumbnail from the editor. */
const MAX_IMAGE_LENGTH = 200_000;

/** A PNG data URL of thumbnail size, as the editor makes for the easel and the wall. */
export function isPaintingThumbnail(value: unknown): value is string {
	return typeof value === 'string' && value.startsWith('data:image/png;base64,') && value.length <= MAX_IMAGE_LENGTH;
}

export function readPaintingMessage(data: unknown): PaintingMessage | HangMessage | null {
	if (typeof data !== 'object' || data === null) {
		return null;
	}

	const message = data as Record<string, unknown>;

	if (message.type === PAINTING_MESSAGE && (message.image === null || isPaintingThumbnail(message.image))) {
		return { type: PAINTING_MESSAGE, image: message.image };
	}

	if (
		message.type === HANG_MESSAGE &&
		isPaintingThumbnail(message.image) &&
		typeof message.slot === 'number' &&
		Number.isInteger(message.slot) &&
		message.slot >= 0 &&
		message.slot < HANG_SLOTS
	) {
		return { type: HANG_MESSAGE, slot: message.slot, image: message.image };
	}

	return null;
}
