/**
 * The beat maker's drum kit: five pieces, their colours and starting groove, and a small sound engine.
 *
 * The sounds are made by the browser, with no audio files, like the drums of early 16-bit Super Nintendo-era
 * games: each piece is synthesised once in an offline context at 8 kHz, as those games' small drum samples were,
 * then packed the way that console stored its samples (BRR: blocks of 16 four-bit steps, each block with its own
 * scale and predictor) and unpacked again, which gives the grain. On playback the sound is softened further, as the
 * console's interpolation did: muffled and warm, with no echo.
 */
export type DrumId = 'bumbo' | 'caixa' | 'chimbal' | 'crash' | 'tom';

export type Drum = { id: DrumId; name: string; color: string; groove: number[] };

export const STEPS = 16;

/**
 * The pieces, top to bottom. The colours are the project palette's (the easel's red and green, the brand's yellow,
 * blue and purple). `groove` lists the steps on when the beat maker first opens in a browser: the owner's beat.
 */
export const DRUMS: Drum[] = [
	{ id: 'bumbo', name: 'Bumbo', color: '#E2363A', groove: [0, 4, 5, 8, 12] },
	{ id: 'caixa', name: 'Caixa', color: '#FAD01D', groove: [2, 6, 10, 13, 14] },
	{ id: 'chimbal', name: 'Chimbal', color: '#0254FF', groove: [0, 2, 4, 6, 8, 10, 12, 14] },
	{ id: 'crash', name: 'Crash', color: '#6D18FF', groove: [15] },
	{ id: 'tom', name: 'Tom', color: '#2A9D4B', groove: [] },
];

export const BPM_MIN = 40;
export const BPM_MAX = 200;
export const BPM_STEP = 5;
export const BPM_START = 60;

/** The rate the pieces are sampled at, and how many samples one BRR block holds. */
const RENDER_RATE = 8000;
const BRR_BLOCK = 16;
/** Where the playback lowpass softens the highs, like the console's interpolation. */
const SOFTEN_HZ = 3800;
/** The download's sample rate: plenty under the lowpass. And the fade at its very end, in seconds, against a click. */
const DOWNLOAD_RATE = 22050;
const DOWNLOAD_FADE = 0.05;

export type Render = (context: OfflineAudioContext, noise: AudioBuffer) => void;

/** One sound of a kit: how long it lasts and how it is made. */
export type Piece = { seconds: number; render: Render };

function noiseBuffer(context: BaseAudioContext, seconds: number): AudioBuffer {
	const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
	const data = buffer.getChannelData(0);

	for (let index = 0; index < data.length; index += 1) {
		data[index] = Math.random() * 2 - 1;
	}

	return buffer;
}

/** A pitched body: a wave that falls from one frequency to another while it fades out. */
export function body(context: OfflineAudioContext, type: OscillatorType, from: number, to: number, fall: number, level: number, decay: number): void {
	const oscillator = context.createOscillator();
	const gain = context.createGain();
	oscillator.type = type;
	oscillator.frequency.setValueAtTime(from, 0);
	oscillator.frequency.exponentialRampToValueAtTime(to, fall);
	gain.gain.setValueAtTime(level, 0);
	gain.gain.exponentialRampToValueAtTime(0.0001, decay);
	oscillator.connect(gain).connect(context.destination);
	oscillator.start(0);
	oscillator.stop(decay);
}

/** A burst of filtered noise that fades out; `q` narrows a bandpass. */
function hiss(
	context: OfflineAudioContext,
	noise: AudioBuffer,
	filter: BiquadFilterType,
	frequency: number,
	level: number,
	decay: number,
	attack = 0,
	q = 0.6,
): void {
	const source = context.createBufferSource();
	const shape = context.createBiquadFilter();
	const gain = context.createGain();
	source.buffer = noise;
	shape.type = filter;
	shape.frequency.value = frequency;
	shape.Q.value = q;

	if (attack > 0) {
		gain.gain.setValueAtTime(0.0001, 0);
		gain.gain.exponentialRampToValueAtTime(level, attack);
	} else {
		gain.gain.setValueAtTime(level, 0);
	}

	gain.gain.exponentialRampToValueAtTime(0.0001, decay);
	source.connect(shape).connect(gain).connect(context.destination);
	source.start(0);
	source.stop(decay);
}

const RENDERS: Record<DrumId, Piece> = {
	// The bumbo and tom sounds were swapped at the owner's request: the bumbo is the longer, warmer, higher bend.
	bumbo: {
		seconds: 0.5,
		render: (context, noise) => {
			body(context, 'sine', 155, 98, 0.25, 1, 0.45);
			hiss(context, noise, 'lowpass', 1200, 0.4, 0.02);
		},
	},
	// A snare: a tuned body and a burst of noise.
	caixa: {
		seconds: 0.35,
		render: (context, noise) => {
			body(context, 'triangle', 200, 175, 0.05, 0.7, 0.12);
			hiss(context, noise, 'bandpass', 2200, 1, 0.24);
		},
	},
	chimbal: {
		seconds: 0.1,
		render: (context, noise) => {
			hiss(context, noise, 'highpass', 3000, 0.9, 0.05);
		},
	},
	// The crash, chosen by the owner from six options ("8-bit"): a rough, shorter, drier hiss with a narrow
	// bright band on top, like an old video game's cymbal.
	crash: {
		seconds: 1,
		render: (context, noise) => {
			hiss(context, noise, 'highpass', 1800, 1, 0.9, 0.002);
			hiss(context, noise, 'bandpass', 3500, 0.5, 0.5, 0.002, 1.5);
		},
	},
	// The tom: a short, deep falling sine with a soft beater click.
	tom: {
		seconds: 0.45,
		render: (context, noise) => {
			body(context, 'sine', 120, 48, 0.08, 1, 0.4);
			hiss(context, noise, 'lowpass', 1800, 0.5, 0.012);
		},
	},
};

/** The console's four BRR predictors: the next sample guessed from the two before it. */
const PREDICTORS: ((previous: number, before: number) => number)[] = [
	() => 0,
	(previous) => (previous * 15) / 16,
	(previous, before) => (previous * 61) / 32 - (before * 15) / 16,
	(previous, before) => (previous * 115) / 64 - (before * 13) / 16,
];

/**
 * Normalises a rendered piece, then packs it as BRR and unpacks it: each block of 16 samples keeps only a four-bit
 * step per sample, scaled by a power of two and added to a predictor's guess, both chosen per block for the
 * smallest error. What is lost is the console's grain.
 */
function brr(buffer: AudioBuffer): AudioBuffer {
	const data = buffer.getChannelData(0);
	let peak = 0;

	for (const value of data) {
		peak = Math.max(peak, Math.abs(value));
	}

	const scale = peak > 0 ? (0.9 * 32767) / peak : 1;
	let previous = 0;
	let before = 0;

	for (let start = 0; start < data.length; start += BRR_BLOCK) {
		const end = Math.min(start + BRR_BLOCK, data.length);
		let best: { error: number; samples: number[] } | null = null;

		for (const predict of PREDICTORS) {
			for (let shift = 0; shift <= 12; shift += 1) {
				const step = 2 ** shift;
				const samples: number[] = [];
				let p1 = previous;
				let p2 = before;
				let error = 0;

				for (let index = start; index < end; index += 1) {
					const target = data[index] * scale;
					const guess = predict(p1, p2);
					const nibble = Math.max(-8, Math.min(7, Math.round((target - guess) / step)));
					const sample = Math.max(-32768, Math.min(32767, guess + nibble * step));
					error += (target - sample) ** 2;
					samples.push(sample);
					p2 = p1;
					p1 = sample;
				}

				if (!best || error < best.error) {
					best = { error, samples };
				}
			}
		}

		const samples = best?.samples ?? [];
		samples.forEach((sample, offset) => {
			data[start + offset] = sample / 32768;
		});
		previous = samples[samples.length - 1] ?? previous;
		before = samples[samples.length - 2] ?? before;
	}

	return buffer;
}

async function renderPiece({ seconds, render }: Piece): Promise<AudioBuffer> {
	const context = new OfflineAudioContext(1, Math.ceil(RENDER_RATE * seconds), RENDER_RATE);
	render(context, noiseBuffer(context, seconds));
	return brr(await context.startRendering());
}

/**
 * The playback chain on a context: a lowpass, as the console's interpolation muffled its small samples, then the
 * master level and a limiter. Returns the lowpass, where the pieces go in, and the master level.
 */
function chain(context: BaseAudioContext): { input: BiquadFilterNode; master: GainNode } {
	const master = context.createGain();
	master.gain.value = 0.6;
	const limiter = context.createDynamicsCompressor();
	limiter.threshold.value = -8;
	master.connect(limiter).connect(context.destination);
	const input = context.createBiquadFilter();
	input.type = 'lowpass';
	input.frequency.value = SOFTEN_HZ;
	input.Q.value = 0.5;
	input.connect(master);
	return { input, master };
}

/** Another kit and its grid, played along in a download: the beat under a melody, or the melody over a beat. */
export type Along = { kit: SampleKit; grid: readonly (readonly boolean[])[] };

/**
 * Plays a kit's pieces, softened, on a shared audio context: the drums (`DrumKit`) or the melody's notes. Each piece is
 * made the console's way (`renderPiece`), and pieces are named by their row, top to bottom.
 */
export class SampleKit {
	readonly context: AudioContext;
	private readonly input: BiquadFilterNode;
	private readonly samples: AudioBuffer[] = [];
	readonly ready: Promise<void>;
	/** Whether this kit made its audio context, and so closes it; a kit given another's context leaves it open. */
	private readonly ownsContext: boolean;

	/** `context`: another kit's, to play on the same clock as it. */
	constructor(pieces: readonly Piece[], context?: AudioContext) {
		this.ownsContext = !context;
		this.context = context ?? new AudioContext();
		this.input = chain(this.context).input;

		this.ready = Promise.all(
			pieces.map(async (piece, row) => {
				this.samples[row] = await renderPiece(piece);
			}),
		).then(() => undefined);
	}

	/** Plays the piece of a row at an audio-clock time, or right away. */
	play(row: number, time = this.context.currentTime): void {
		const buffer = this.samples[row];

		if (!buffer) {
			return;
		}

		const source = this.context.createBufferSource();
		source.buffer = buffer;
		source.connect(this.input);
		source.start(time);
	}

	/**
	 * Renders `seconds` of the beat looping from its first step, through the same chain as playback, for a download:
	 * `grid` is a row of steps per piece, in the kit's order, and `along`, if given, plays with it at the same BPM; hits
	 * still ringing at the end are cut by a short fade.
	 */
	async render(grid: readonly (readonly boolean[])[], bpm: number, seconds: number, along?: Along): Promise<AudioBuffer> {
		await Promise.all([this.ready, along?.kit.ready]);
		const context = new OfflineAudioContext(1, Math.ceil(DOWNLOAD_RATE * seconds), DOWNLOAD_RATE);
		const { input, master } = chain(context);
		master.gain.setValueAtTime(master.gain.value, seconds - DOWNLOAD_FADE);
		master.gain.linearRampToValueAtTime(0, seconds);
		const duration = 60 / bpm / 4;
		const layers: { samples: AudioBuffer[]; grid: readonly (readonly boolean[])[] }[] = [{ samples: this.samples, grid }];

		if (along) {
			layers.push({ samples: along.kit.samples, grid: along.grid });
		}

		for (let step = 0, time = 0; time < seconds; step += 1, time += duration) {
			for (const layer of layers) {
				layer.samples.forEach((buffer, row) => {
					if (buffer && layer.grid[row]?.[step % STEPS]) {
						const source = context.createBufferSource();
						source.buffer = buffer;
						source.connect(input);
						source.start(time);
					}
				});
			}
		}

		return context.startRendering();
	}

	close(): void {
		if (this.ownsContext) {
			void this.context.close();
		}
	}
}

/** The drum kit, its pieces in `DRUMS` order. */
export class DrumKit extends SampleKit {
	constructor(context?: AudioContext) {
		super(DRUMS.map((drum) => RENDERS[drum.id]), context);
	}
}
