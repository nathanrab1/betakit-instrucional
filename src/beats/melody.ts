/**
 * The melody maker's notes: one octave of the C major scale, dó to dó, chosen by the owner (option 1 of
 * `design/batidas/propostas/1-melodia-opcoes.png`). The notes are a Rhodes electric piano with tremolo (`note`), made
 * like the drums (`SampleKit`): sampled at 8 kHz and packed as BRR, so they keep the kit's 16-bit grain.
 */
import { SampleKit, type Piece } from './drums';

export type Note = { id: string; name: string; color: string; frequency: number; groove: number[] };

/**
 * The notes top to bottom, from the high dó to the low one, each in its own colour. `groove` lists the steps on when
 * the melody maker first opens in a browser: the owner's melody.
 */
export const NOTES: Note[] = [
	{ id: 'do-agudo', name: 'dó', color: '#E2363A', frequency: 523.25, groove: [6, 11, 12, 13] },
	{ id: 'si', name: 'si', color: '#D63AAF', frequency: 493.88, groove: [9, 14] },
	{ id: 'la', name: 'lá', color: '#6D18FF', frequency: 440, groove: [5, 15] },
	{ id: 'sol', name: 'sol', color: '#0254FF', frequency: 392, groove: [3, 7] },
	{ id: 'fa', name: 'fá', color: '#2A9D4B', frequency: 349.23, groove: [4] },
	{ id: 'mi', name: 'mi', color: '#FAD01D', frequency: 329.63, groove: [2] },
	{ id: 're', name: 'ré', color: '#F47B20', frequency: 293.66, groove: [] },
	{ id: 'do', name: 'dó', color: '#E2363A', frequency: 261.63, groove: [0] },
];

/** How long a note rings before it has faded out, in seconds. */
const RING = 1.55;
/** The tremolo: how fast the volume sways (Hz) and how deep (a fraction of the volume). */
const TREMOLO_HZ = 5;
const TREMOLO_DEPTH = 0.35;

/**
 * One FM pair: a sine at `frequency` whose pitch is wobbled by a second sine at `ratio` × the frequency. The wobble's
 * depth, which is the brightness, falls from `index` to `indexEnd` by `indexTime`, while the pair fades in over
 * `attack` and out by `decay`. The wobbling sine stays under the sample rate's limit, or a high one would fold back.
 */
function fm(
	context: OfflineAudioContext,
	out: AudioNode,
	frequency: number,
	ratio: number,
	index: number,
	indexEnd: number,
	indexTime: number,
	level: number,
	attack: number,
	decay: number,
): void {
	const carrier = context.createOscillator();
	const modulator = context.createOscillator();
	const depth = context.createGain();
	const gain = context.createGain();
	const wobble = Math.min(frequency * ratio, context.sampleRate * 0.45);
	carrier.frequency.value = frequency;
	modulator.frequency.value = wobble;
	depth.gain.setValueAtTime(index * wobble, 0);
	depth.gain.exponentialRampToValueAtTime(Math.max(0.001, indexEnd * wobble), indexTime);
	modulator.connect(depth).connect(carrier.frequency);
	gain.gain.setValueAtTime(0.0001, 0);
	gain.gain.exponentialRampToValueAtTime(level, attack);
	gain.gain.exponentialRampToValueAtTime(0.0001, decay);
	carrier.connect(gain).connect(out);
	carrier.start(0);
	modulator.start(0);
	carrier.stop(decay);
	modulator.stop(decay);
}

/**
 * A Rhodes electric piano with tremolo, chosen by the owner (option 3 of `design/batidas/propostas/piano-opcoes.html`):
 * a 1:1 FM body, bright at the strike and warm after, a short metallic tine on top, and the volume swaying like the
 * piano's amplifier.
 */
function note(frequency: number): Piece {
	return {
		seconds: RING + 0.05,
		render: (context) => {
			const tremolo = context.createGain();
			const sway = context.createOscillator();
			const amount = context.createGain();
			tremolo.gain.value = 1 - TREMOLO_DEPTH;
			sway.frequency.value = TREMOLO_HZ;
			amount.gain.value = TREMOLO_DEPTH;
			sway.connect(amount).connect(tremolo.gain);
			sway.start(0);
			tremolo.connect(context.destination);
			fm(context, tremolo, frequency, 1, 1.4, 0.2, 0.4, 1, 0.004, RING);
			fm(context, tremolo, frequency, 14, 0.7, 0.01, 0.05, 0.15, 0.001, 0.12);
		},
	};
}

/** The melody's notes, in `NOTES` order. */
export class NoteKit extends SampleKit {
	constructor(context?: AudioContext) {
		super(NOTES.map((entry) => note(entry.frequency)), context);
	}
}
