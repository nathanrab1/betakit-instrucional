/**
 * The kite game's sounds, made by the browser with no audio files: a creak while the line is nearly snapping, a sharp
 * twang when it snaps, a falling whistle when the kite falls and a short chime at each new level.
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

export function creak(): void {
	if (context) {
		tone(170 + Math.random() * 40, context.currentTime, 0.06, 0.06, 'sawtooth', 130);
	}
}

export function snap(): void {
	if (context) {
		const now = context.currentTime;
		tone(1400, now, 0.12, 0.14, 'square', 300);
		tone(220, now, 0.25, 0.1, 'triangle', 90);
	}
}

export function fall(): void {
	if (context) {
		tone(880, context.currentTime, 0.9, 0.1, 'sine', 160);
	}
}

export function levelUp(): void {
	if (context) {
		const now = context.currentTime;
		[659, 880].forEach((frequency, index) => tone(frequency, now + index * 0.09, 0.16, 0.1, 'triangle'));
	}
}
