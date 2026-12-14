/**
 * The balance game's sounds, made by the browser with no audio files: a soft knock of wood when a piece touches
 * another, louder for a harder touch, a small pop when a piece settles and the next one comes, and a falling tune
 * when a piece touches the floor.
 */

let context: AudioContext | null = null;
let lastKnock = -1;

/** Opens the audio; call it from a tap or a click, which browsers require. */
export function wakeSound(): void {
	context ??= new AudioContext();
	void context.resume();
}

function tone(frequency: number, start: number, length: number, volume: number, type: OscillatorType = 'sine', glide?: number): void {
	if (!context) {
		return;
	}

	const oscillator = context.createOscillator();
	const gain = context.createGain();
	oscillator.type = type;
	oscillator.frequency.setValueAtTime(frequency, start);

	if (glide) {
		oscillator.frequency.exponentialRampToValueAtTime(glide, start + length);
	}

	gain.gain.setValueAtTime(volume, start);
	gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
	oscillator.connect(gain).connect(context.destination);
	oscillator.start(start);
	oscillator.stop(start + length);
}

/** A knock of wood; `strength` 0–1. Knocks closer than 70 ms make one, so a piece settling does not buzz. */
export function knock(strength: number): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;

	if (now - lastKnock < 0.07) {
		return;
	}

	lastKnock = now;
	const volume = 0.05 + 0.25 * Math.min(1, strength);
	tone(220 + Math.random() * 60, now, 0.09, volume, 'triangle', 140);
	tone(900 + Math.random() * 200, now, 0.03, volume * 0.3, 'square');
}

/** A piece came to rest on the stack. */
export function settled(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	tone(660, now, 0.08, 0.12);
	tone(990, now + 0.06, 0.12, 0.1);
}

/** A piece touched the floor: the round is over. */
export function fell(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	[523, 440, 349, 262].forEach((frequency, index) => tone(frequency, now + index * 0.12, 0.2, 0.15, 'triangle'));
}
