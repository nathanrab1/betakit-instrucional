/**
 * Inside the map, each station app runs in a dialog's frame, which stays loaded after the first opening so the app
 * reopens at once. A closed dialog hides its frame but does not stop it: its animation frames go on as often as the
 * map's. So the map tells the frame, with this message, whenever its dialog shows or hides, and an app that animates
 * pauses while hidden instead of drawing unseen.
 */
export const FRAME_SHOWN_MESSAGE = 'betakit:frame-shown';

export type FrameShownMessage = { type: typeof FRAME_SHOWN_MESSAGE; shown: boolean };

export function frameShownMessage(shown: boolean): FrameShownMessage {
	return { type: FRAME_SHOWN_MESSAGE, shown };
}

/**
 * Calls `listener` each time the map shows or hides the frame this page runs in. Outside the map it is never called,
 * so the page then counts as always shown. Returns a function that stops listening.
 */
export function onFrameShown(listener: (shown: boolean) => void): () => void {
	const onMessage = (event: MessageEvent): void => {
		if (window.parent === window || event.source !== window.parent || event.origin !== window.location.origin) {
			return;
		}

		const data: unknown = event.data;

		if (
			typeof data === 'object' &&
			data !== null &&
			(data as Record<string, unknown>).type === FRAME_SHOWN_MESSAGE &&
			typeof (data as Record<string, unknown>).shown === 'boolean'
		) {
			listener((data as FrameShownMessage).shown);
		}
	};

	window.addEventListener('message', onMessage);
	return () => window.removeEventListener('message', onMessage);
}
