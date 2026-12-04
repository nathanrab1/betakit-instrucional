import { PixelCanvas, loop, palette, type Game, type GameHost, type Palette } from './canvas';

const WIDTH = 320;
const HEIGHT = 240;
const PADDLE = { width: 48, height: 6, bottom: 16 };
const BALL = 5;
const BRICK = { cols: 8, rows: 5, width: 34, height: 10, gap: 4, top: 26 };
const LIVES = 3;
/** World pixels per second: the paddle, and the ball at the first level; each level adds 12%. */
const PADDLE_SPEED = 260;
const BALL_SPEED = 170;
const LEVEL_FASTER = 1.12;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const LAUNCH = new Set(['Space', 'ArrowUp', 'KeyW']);

type Brick = { x: number; y: number; row: number; alive: boolean };

/** Quebra-blocos: a paddle keeps the ball up while it breaks the wall of blocks; three lives. */
export class BrickBreakerGame implements Game {
	private readonly view: PixelCanvas;
	private readonly colors: Palette = palette();
	private paddle = WIDTH / 2;
	private ball = { x: 0, y: 0, vx: 0, vy: 0 };
	private stuck = true;
	private bricks: Brick[] = [];
	private lives = LIVES;
	private points = 0;
	private level = 1;
	private playing = false;
	private held = new Set<string>();
	private pointerX: number | null = null;
	private stop: () => void;

	constructor(canvas: HTMLCanvasElement, private readonly host: GameHost) {
		this.view = new PixelCanvas(canvas, WIDTH, HEIGHT);
		this.build();
		this.ball = { x: this.paddle - BALL / 2, y: HEIGHT - PADDLE.bottom - BALL - 1, vx: 0, vy: 0 };
		canvas.addEventListener('pointermove', this.onPointerMove);
		canvas.addEventListener('pointerdown', this.onPointerDown);
		window.addEventListener('keyup', this.onKeyUp);
		this.showScore();
		this.stop = loop((seconds) => this.frame(seconds));
	}

	start(): void {
		this.lives = LIVES;
		this.points = 0;
		this.level = 1;
		this.build();
		this.paddle = WIDTH / 2;
		this.stuck = true;
		this.playing = true;
		this.showScore();
	}

	key(event: KeyboardEvent): boolean {
		if (LAUNCH.has(event.code)) {
			this.launch();
			return true;
		}

		if (!LEFT.has(event.code) && !RIGHT.has(event.code)) {
			return false;
		}

		this.held.add(event.code);
		this.pointerX = null;
		return true;
	}

	resize(): void {
		this.view.fit();
		this.draw();
	}

	destroy(): void {
		this.stop();
		this.view.canvas.removeEventListener('pointermove', this.onPointerMove);
		this.view.canvas.removeEventListener('pointerdown', this.onPointerDown);
		window.removeEventListener('keyup', this.onKeyUp);
	}

	private showScore(): void {
		this.host.score([
			{ label: 'pontos', value: this.points },
			{ label: 'vidas', value: this.lives },
			{ label: 'fase', value: this.level },
		]);
	}

	private build(): void {
		const left = (WIDTH - BRICK.cols * BRICK.width - (BRICK.cols - 1) * BRICK.gap) / 2;
		this.bricks = [];

		for (let row = 0; row < BRICK.rows; row += 1) {
			for (let col = 0; col < BRICK.cols; col += 1) {
				this.bricks.push({ x: left + col * (BRICK.width + BRICK.gap), y: BRICK.top + row * (BRICK.height + BRICK.gap), row, alive: true });
			}
		}
	}

	private launch(): void {
		if (!this.playing || !this.stuck) {
			return;
		}

		const speed = BALL_SPEED * LEVEL_FASTER ** (this.level - 1);
		const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.8;
		this.ball.vx = Math.cos(angle) * speed;
		this.ball.vy = Math.sin(angle) * speed;
		this.stuck = false;
	}

	private frame(seconds: number): void {
		if (this.playing) {
			this.move(seconds);
		}

		this.draw();
	}

	private move(seconds: number): void {
		const half = PADDLE.width / 2;

		if (this.pointerX !== null) {
			this.paddle = this.pointerX;
		} else {
			const direction = ([...this.held].some((code) => RIGHT.has(code)) ? 1 : 0) - ([...this.held].some((code) => LEFT.has(code)) ? 1 : 0);
			this.paddle += direction * PADDLE_SPEED * seconds;
		}

		this.paddle = Math.min(WIDTH - half, Math.max(half, this.paddle));
		const paddleTop = HEIGHT - PADDLE.bottom;
		const ball = this.ball;

		if (this.stuck) {
			ball.x = this.paddle - BALL / 2;
			ball.y = paddleTop - BALL - 1;
			return;
		}

		ball.x += ball.vx * seconds;
		ball.y += ball.vy * seconds;

		if (ball.x < 0 || ball.x + BALL > WIDTH) {
			ball.x = Math.min(WIDTH - BALL, Math.max(0, ball.x));
			ball.vx = -ball.vx;
		}

		if (ball.y < 0) {
			ball.y = 0;
			ball.vy = -ball.vy;
		}

		// The paddle sends the ball up; where it hits sets the angle.
		if (ball.vy > 0 && ball.y + BALL >= paddleTop && ball.y + BALL <= paddleTop + PADDLE.height + 4 && ball.x + BALL > this.paddle - half && ball.x < this.paddle + half) {
			const offset = (ball.x + BALL / 2 - this.paddle) / half;
			const speed = Math.hypot(ball.vx, ball.vy);
			const angle = -Math.PI / 2 + offset * 1.0;
			ball.vx = Math.cos(angle) * speed;
			ball.vy = Math.sin(angle) * speed;
			ball.y = paddleTop - BALL;
		}

		for (const brick of this.bricks) {
			if (!brick.alive || ball.x + BALL <= brick.x || ball.x >= brick.x + BRICK.width || ball.y + BALL <= brick.y || ball.y >= brick.y + BRICK.height) {
				continue;
			}

			brick.alive = false;
			this.points += 10 * (BRICK.rows - brick.row);
			// Bounce off the side the ball came through: the smaller overlap.
			const overlapX = Math.min(ball.x + BALL - brick.x, brick.x + BRICK.width - ball.x);
			const overlapY = Math.min(ball.y + BALL - brick.y, brick.y + BRICK.height - ball.y);

			if (overlapX < overlapY) {
				ball.vx = -ball.vx;
			} else {
				ball.vy = -ball.vy;
			}

			this.showScore();
			break;
		}

		if (this.bricks.every((brick) => !brick.alive)) {
			this.level += 1;
			this.build();
			this.stuck = true;
			this.showScore();
			return;
		}

		if (ball.y > HEIGHT) {
			this.lives -= 1;
			this.showScore();

			if (this.lives <= 0) {
				this.playing = false;
				this.host.over(`Fim de jogo! Você fez ${this.points} pontos e chegou à fase ${this.level}.`);
				return;
			}

			this.stuck = true;
		}
	}

	private draw(): void {
		const { view, colors } = this;
		view.clear(colors.paper);
		const rows = [colors.red, colors.yellow, colors.blue, colors.purple, colors.gray];

		for (const brick of this.bricks) {
			if (brick.alive) {
				view.box(brick.x, brick.y, BRICK.width, BRICK.height, rows[brick.row % rows.length], colors.ink);
			}
		}

		view.box(this.paddle - PADDLE.width / 2, HEIGHT - PADDLE.bottom, PADDLE.width, PADDLE.height, colors.ink, colors.ink);
		view.rect(this.paddle - PADDLE.width / 2 + 2, HEIGHT - PADDLE.bottom + 1, PADDLE.width - 4, 2, colors.gray);
		view.box(this.ball.x, this.ball.y, BALL, BALL, colors.white, colors.ink);

		if (this.playing && this.stuck) {
			view.text('espaço ou toque para lançar', WIDTH / 2, HEIGHT - 32, colors.gray, 9);
		}
	}

	private readonly onPointerMove = (event: PointerEvent): void => {
		this.pointerX = this.view.toLogical(event.clientX, event.clientY).x;
	};

	private readonly onPointerDown = (event: PointerEvent): void => {
		this.pointerX = this.view.toLogical(event.clientX, event.clientY).x;
		this.launch();
	};

	private readonly onKeyUp = (event: KeyboardEvent): void => {
		this.held.delete(event.code);
	};
}
