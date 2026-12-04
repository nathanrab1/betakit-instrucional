import { PixelCanvas, loop, palette, type Game, type GameHost, type Palette } from './canvas';

const WIDTH = 320;
const HEIGHT = 200;
const PADDLE = { width: 6, height: 36, margin: 12 };
const BALL = 6;
/** Points that end a match. */
const TARGET = 5;
/** World pixels per second for the participant's paddle. */
const PLAYER_SPEED = 220;

/**
 * Per level, in world pixels per second: the computer's paddle (always slower than the participant's, so it
 * can be beaten), the ball at the serve and at most, and how much each hit speeds the ball up.
 */
export const PADDLE_LEVELS = {
	facil: { label: 'fácil', computer: 105, ball: 130, max: 260, faster: 1.04 },
	medio: { label: 'médio', computer: 150, ball: 150, max: 330, faster: 1.06 },
	dificil: { label: 'difícil', computer: 205, ball: 175, max: 400, faster: 1.08 },
} as const;

type Level = keyof typeof PADDLE_LEVELS;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);

/** Bate-bola: a paddle on each side; the participant plays the left one against the computer, first to 5. */
export class PaddleBallGame implements Game {
	private readonly view: PixelCanvas;
	private readonly colors: Palette = palette();
	private player = HEIGHT / 2;
	private computer = HEIGHT / 2;
	private ball = { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0 };
	private points = { player: 0, computer: 0 };
	private held = new Set<string>();
	private pointerY: number | null = null;
	private playing = false;
	private serveIn = 0;
	private level: Level = 'medio';
	private stop: () => void;

	constructor(canvas: HTMLCanvasElement, private readonly host: GameHost) {
		this.view = new PixelCanvas(canvas, WIDTH, HEIGHT);
		canvas.addEventListener('pointerdown', this.onPointer);
		canvas.addEventListener('pointermove', this.onPointer);
		window.addEventListener('keyup', this.onKeyUp);
		this.showScore();
		this.stop = loop((seconds) => this.frame(seconds));
	}

	start(level?: string): void {
		if (level && level in PADDLE_LEVELS) {
			this.level = level as Level;
		}

		this.points = { player: 0, computer: 0 };
		this.player = HEIGHT / 2;
		this.computer = HEIGHT / 2;
		this.showScore();
		this.playing = true;
		this.serve(1);
	}

	key(event: KeyboardEvent): boolean {
		if (!UP.has(event.code) && !DOWN.has(event.code)) {
			return false;
		}

		this.held.add(event.code);
		this.pointerY = null;
		return true;
	}

	resize(): void {
		this.view.fit();
		this.draw();
	}

	destroy(): void {
		this.stop();
		this.view.canvas.removeEventListener('pointerdown', this.onPointer);
		this.view.canvas.removeEventListener('pointermove', this.onPointer);
		window.removeEventListener('keyup', this.onKeyUp);
	}

	private showScore(): void {
		this.host.score([
			{ label: 'nível', value: PADDLE_LEVELS[this.level].label, setting: true },
			{ label: 'você', value: this.points.player },
			{ label: 'computador', value: this.points.computer, versus: true },
		]);
	}

	/** Puts the ball in the middle, heading toward `side` (1 right, −1 left), after a short pause. */
	private serve(side: number): void {
		const angle = (Math.random() - 0.5) * 0.8;
		const speed = PADDLE_LEVELS[this.level].ball;
		this.ball = { x: WIDTH / 2, y: HEIGHT / 2, vx: Math.cos(angle) * speed * side, vy: Math.sin(angle) * speed };
		this.serveIn = 0.6;
	}

	private frame(seconds: number): void {
		if (this.playing) {
			this.move(seconds);
		}

		this.draw();
	}

	private move(seconds: number): void {
		const half = PADDLE.height / 2;
		let direction = 0;

		if ([...this.held].some((code) => UP.has(code))) {
			direction -= 1;
		}

		if ([...this.held].some((code) => DOWN.has(code))) {
			direction += 1;
		}

		if (this.pointerY !== null) {
			const gap = this.pointerY - this.player;
			this.player += Math.sign(gap) * Math.min(Math.abs(gap), PLAYER_SPEED * 1.6 * seconds);
		} else {
			this.player += direction * PLAYER_SPEED * seconds;
		}

		this.player = Math.min(HEIGHT - half, Math.max(half, this.player));
		// The computer follows the ball, at its own limited speed.
		const target = this.ball.vx > 0 ? this.ball.y : HEIGHT / 2;
		const gap = target - this.computer;
		this.computer += Math.sign(gap) * Math.min(Math.abs(gap), PADDLE_LEVELS[this.level].computer * seconds);
		this.computer = Math.min(HEIGHT - half, Math.max(half, this.computer));

		if (this.serveIn > 0) {
			this.serveIn -= seconds;
			return;
		}

		const ball = this.ball;
		ball.x += ball.vx * seconds;
		ball.y += ball.vy * seconds;

		if (ball.y < 0 || ball.y + BALL > HEIGHT) {
			ball.y = Math.min(HEIGHT - BALL, Math.max(0, ball.y));
			ball.vy = -ball.vy;
		}

		this.bounce(PADDLE.margin, this.player, 1);
		this.bounce(WIDTH - PADDLE.margin - PADDLE.width, this.computer, -1);

		if (ball.x + BALL < 0) {
			this.score('computer');
		} else if (ball.x > WIDTH) {
			this.score('player');
		}
	}

	/** Sends the ball back from a paddle; where it hits sets the angle, and every hit speeds it up. */
	private bounce(x: number, center: number, side: number): void {
		const ball = this.ball;
		const top = center - PADDLE.height / 2;
		const facing = side > 0 ? ball.vx < 0 : ball.vx > 0;
		const touches = ball.x < x + PADDLE.width && ball.x + BALL > x && ball.y + BALL > top && ball.y < top + PADDLE.height;

		if (!facing || !touches) {
			return;
		}

		const offset = (ball.y + BALL / 2 - center) / (PADDLE.height / 2);
		const { max, faster } = PADDLE_LEVELS[this.level];
		const speed = Math.min(max, Math.hypot(ball.vx, ball.vy) * faster);
		const angle = offset * 0.9;
		ball.vx = Math.cos(angle) * speed * side;
		ball.vy = Math.sin(angle) * speed;
		ball.x = side > 0 ? x + PADDLE.width : x - BALL;
	}

	private score(winner: 'player' | 'computer'): void {
		this.points[winner] += 1;
		this.showScore();

		if (this.points[winner] >= TARGET) {
			this.playing = false;
			this.host.over(winner === 'player' ? `Você venceu por ${this.points.player} a ${this.points.computer}!` : `O computador venceu por ${this.points.computer} a ${this.points.player}.`);
			return;
		}

		this.serve(winner === 'player' ? -1 : 1);
	}

	private draw(): void {
		const { view, colors } = this;
		view.clear(colors.white);

		for (let y = 4; y < HEIGHT; y += 12) {
			view.rect(WIDTH / 2 - 1, y, 2, 6, colors.light);
		}

		view.box(PADDLE.margin, this.player - PADDLE.height / 2, PADDLE.width, PADDLE.height, colors.blue, colors.ink);
		view.box(WIDTH - PADDLE.margin - PADDLE.width, this.computer - PADDLE.height / 2, PADDLE.width, PADDLE.height, colors.gray, colors.ink);

		if (this.playing || this.points.player + this.points.computer > 0) {
			view.box(this.ball.x, this.ball.y, BALL, BALL, colors.yellow, colors.ink);
		}
	}

	/** A mouse over the field, or a finger on it, steers the paddle toward its height. */
	private readonly onPointer = (event: PointerEvent): void => {
		this.pointerY = this.view.toLogical(event.clientX, event.clientY).y;
	};

	private readonly onKeyUp = (event: KeyboardEvent): void => {
		this.held.delete(event.code);
	};
}
