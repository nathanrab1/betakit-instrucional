import { PixelCanvas, lighten, loop, palette, type Game, type GameHost, type Palette } from './canvas';

const WIDTH = 320;
const HEIGHT = 224;
const PAD = { width: 132, height: 92, gap: 12 };
/** How long each colour lights while the sequence plays, the pause between, and the pause before a round. */
const SHOW_MS = 460;
const GAP_MS = 180;
const ROUND_PAUSE_MS = 700;
/** Lit by the participant's own press. */
const PRESS_MS = 220;
/** Notes for the four pads, in Hz: E4, G4, A4, C5. */
const NOTES = [329.63, 392, 440, 523.25];
const KEYS: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };

type Phase = 'idle' | 'showing' | 'answering';

/** Sequência de cores: the pads light in an order, and the participant repeats it, one more each round. */
export class ColorSequenceGame implements Game {
	private readonly view: PixelCanvas;
	private readonly colors: Palette = palette();
	private sequence: number[] = [];
	private answered = 0;
	private phase: Phase = 'idle';
	private lit = -1;
	private timers: number[] = [];
	private audio: AudioContext | null = null;
	private stop: () => void;

	constructor(canvas: HTMLCanvasElement, private readonly host: GameHost) {
		this.view = new PixelCanvas(canvas, WIDTH, HEIGHT);
		canvas.addEventListener('pointerdown', this.onPointerDown);
		this.host.score([{ label: 'rodada', value: 0 }]);
		this.stop = loop(() => this.draw());
	}

	start(): void {
		this.clearTimers();
		this.sequence = [];
		this.host.score([{ label: 'rodada', value: 0 }]);
		this.audio ??= typeof AudioContext === 'undefined' ? null : new AudioContext();
		this.nextRound();
	}

	key(event: KeyboardEvent): boolean {
		const pad = KEYS[event.code];

		if (pad === undefined) {
			return false;
		}

		this.press(pad);
		return true;
	}

	resize(): void {
		this.view.fit();
		this.draw();
	}

	destroy(): void {
		this.stop();
		this.clearTimers();
		this.view.canvas.removeEventListener('pointerdown', this.onPointerDown);
		void this.audio?.close();
	}

	private padColors(): string[] {
		return [this.colors.yellow, this.colors.blue, this.colors.purple, this.colors.red];
	}

	private padRect(index: number): { x: number; y: number; width: number; height: number } {
		const left = (WIDTH - PAD.width * 2 - PAD.gap) / 2;
		const top = (HEIGHT - PAD.height * 2 - PAD.gap) / 2;
		return {
			x: left + (index % 2) * (PAD.width + PAD.gap),
			y: top + Math.floor(index / 2) * (PAD.height + PAD.gap),
			width: PAD.width,
			height: PAD.height,
		};
	}

	private later(ms: number, run: () => void): void {
		this.timers.push(window.setTimeout(run, ms));
	}

	private clearTimers(): void {
		this.timers.forEach((timer) => window.clearTimeout(timer));
		this.timers = [];
		this.lit = -1;
	}

	private nextRound(): void {
		this.sequence.push(Math.floor(Math.random() * 4));
		this.answered = 0;
		this.phase = 'showing';
		// The sequence plays a little faster as it grows.
		const show = Math.max(260, SHOW_MS - this.sequence.length * 12);
		let at = ROUND_PAUSE_MS;

		for (const pad of this.sequence) {
			this.later(at, () => this.light(pad, show));
			at += show + GAP_MS;
		}

		this.later(at, () => {
			this.phase = 'answering';
		});
	}

	private light(pad: number, ms: number): void {
		this.lit = pad;
		this.tone(pad, ms);
		this.later(ms, () => {
			this.lit = -1;
		});
	}

	private tone(pad: number, ms: number): void {
		const audio = this.audio;

		if (!audio) {
			return;
		}

		const oscillator = audio.createOscillator();
		const gain = audio.createGain();
		oscillator.type = 'square';
		oscillator.frequency.value = NOTES[pad];
		gain.gain.value = 0.04;
		oscillator.connect(gain).connect(audio.destination);
		oscillator.start();
		oscillator.stop(audio.currentTime + ms / 1000);
	}

	private press(pad: number): void {
		if (this.phase !== 'answering') {
			return;
		}

		this.light(pad, PRESS_MS);

		if (pad !== this.sequence[this.answered]) {
			this.phase = 'idle';
			const rounds = this.sequence.length - 1;
			this.host.over(`Errou a sequência! Você completou ${rounds} ${rounds === 1 ? 'rodada' : 'rodadas'}.`);
			return;
		}

		this.answered += 1;

		if (this.answered === this.sequence.length) {
			this.phase = 'showing';
			this.host.score([{ label: 'rodada', value: this.sequence.length }]);
			this.nextRound();
		}
	}

	private draw(): void {
		const { view, colors } = this;
		view.clear(colors.paper);
		const padColors = this.padColors();

		for (let index = 0; index < 4; index += 1) {
			const rect = this.padRect(index);
			const lit = this.lit === index;
			// A lit pad rises: it moves toward its shadow and turns lighter.
			const lift = lit ? 0 : 3;
			view.rect(rect.x + 4, rect.y + 4, rect.width, rect.height, colors.ink);
			view.box(rect.x + 3 - lift, rect.y + 3 - lift, rect.width, rect.height, lit ? lighten(padColors[index], 0.55) : padColors[index], colors.ink);
			view.text(String(index + 1), rect.x + rect.width / 2 + 3 - lift, rect.y + rect.height / 2 + 3 - lift, index === 0 ? colors.ink : colors.white, 14);
		}

		if (this.phase === 'showing') {
			view.text('observe…', WIDTH / 2, HEIGHT - 6, colors.gray, 9);
		} else if (this.phase === 'answering') {
			view.text('sua vez!', WIDTH / 2, HEIGHT - 6, colors.ink, 9);
		}
	}

	private readonly onPointerDown = (event: PointerEvent): void => {
		const point = this.view.toLogical(event.clientX, event.clientY);

		for (let index = 0; index < 4; index += 1) {
			const rect = this.padRect(index);

			if (point.x >= rect.x && point.x < rect.x + rect.width + 3 && point.y >= rect.y && point.y < rect.y + rect.height + 3) {
				this.press(index);
				return;
			}
		}
	};
}
