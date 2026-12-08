/**
 * Inside the map, the beat maker runs in a dialog's frame. Closing the dialog sends it this message, so the beat
 * stops instead of playing on behind the map.
 */
export const BEATS_STOP_MESSAGE = 'betakit:beats-stop';

export type BeatsStopMessage = { type: typeof BEATS_STOP_MESSAGE };

/** Whether a received message asks the beat maker to stop. */
export function isBeatsStop(data: unknown): boolean {
	return typeof data === 'object' && data !== null && (data as Record<string, unknown>).type === BEATS_STOP_MESSAGE;
}
