/**
 * The marble run's sounds, made by the browser with no audio files: the bells, each on its note, the xylophone's four notes, the
 * trampoline's boing, a soft knock of wood and a little tune when the marble lands in a cup.
 */

import type { Sound } from './marblePhysics';
import { bellNote } from './marbleStore';

/** The xylophone's bars, high to low as they step down: C6, G5, E5, C5. */
const BARS = [1047, 784, 659, 523];

/** A bell's partials, as [ratio to the note, volume, seconds to die away]. */
const BELL_PARTIALS: [number, number, number][] = [
	[0.5, 0.1, 2.2],
	[1, 0.22, 1.8],
	[1.2, 0.07, 1.1],
	[1.5, 0.05, 0.9],
	[2, 0.09, 0.8],
	[2.67, 0.04, 0.5],
	[3.01, 0.03, 0.35],
	[4.17, 0.02, 0.2],
];

let context: AudioContext | null = null;
/** When each kind of sound last played, so a marble rolling along a rail does not buzz. */
const last = new Map<string, number>();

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

export function playSound(sound: Sound): void {
	if (!context) {
		return;
	}

	const key = sound.kind === 'xilofone' ? `xilofone-${sound.bar}` : sound.kind === 'sino' ? `sino-${sound.note}` : sound.kind;
	const now = context.currentTime;

	if (now - (last.get(key) ?? -1) < (sound.kind === 'madeira' ? 0.12 : 0.08)) {
		return;
	}

	last.set(key, now);

	if (sound.kind === 'sino') {
		// A bell on its note: the note itself, the hum an octave under it that lasts longest, and a bell's own partials
		// over it (a minor third, a fifth, the octave and higher), the higher ones dying sooner, as a real bell's do.
		const frequency = bellNote(sound.note).frequency;

		for (const [ratio, volume, length] of BELL_PARTIALS) {
			tone(frequency * ratio, now, length, volume);
		}
	} else if (sound.kind === 'xilofone') {
		const frequency = BARS[sound.bar] ?? BARS[0];
		tone(frequency, now, 0.5, 0.3);
		tone(frequency * 4, now, 0.08, 0.05);
	} else if (sound.kind === 'trampolim') {
		tone(220, now, 0.3, 0.25, 'triangle', 90);
	} else {
		tone(320, now, 0.05, 0.06, 'triangle');
	}
}

/** A little rising tune: the marble has landed in a cup. */
export function playArrival(): void {
	if (!context) {
		return;
	}

	const now = context.currentTime;
	tone(784, now, 0.18, 0.2);
	tone(1047, now + 0.12, 0.35, 0.2);
}
