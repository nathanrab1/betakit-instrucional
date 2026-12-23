/**
 * The bubble archery game's sounds, made by the browser with no audio files: the bow's twang when an arrow leaves,
 * a small wet pop for each bubble, a rising tune when a round is cleared and a falling one when the arrows run out.
 */

let context: AudioContext | null = null;

/** Opens the audio; call it from a tap, a click or a key, which browsers require. */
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

export function twang(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	tone(196, now, 0.16, 0.12, 'triangle', 150);
	tone(392, now, 0.05, 0.05, 'square', 300);
}

export function pop(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	const pitch = 900 + Math.random() * 500;
	tone(pitch, now, 0.07, 0.16, 'sine', pitch / 3);
}

export function cleared(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	[523, 659, 784, 1047].forEach((frequency, index) => tone(frequency, now + index * 0.1, 0.18, 0.12, 'triangle'));
}

export function emptied(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	[523, 440, 349, 262].forEach((frequency, index) => tone(frequency, now + index * 0.12, 0.2, 0.15, 'triangle'));
}
