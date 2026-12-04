import { PixelCanvas, loop, palette, type Game, type GameHost, type Palette } from './canvas';

const COLS = 20;
const ROWS = 14;
const CELL = 16;
/** Milliseconds per step at the start, the shortest it gets, and how much each apple takes off. */
const STEP_START = 150;
const STEP_MIN = 70;
const STEP_FASTER = 4;
/** A swipe shorter than this, in screen pixels, is a tap and does not turn. */
const SWIPE = 16;

type Cell = { x: number; y: number };
type Direction = 'up' | 'down' | 'left' | 'right';

const MOVES: Record<Direction, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Direction, Direction> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const KEYS: Record<string, Direction> = {
	ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

/** Cobrinha: the snake moves on its own, turns with the arrows or a swipe, eats apples and grows. */
export class SnakeGame implements Game {
	private readonly view: PixelCanvas;
	private readonly colors: Palette = palette();
	private body: Cell[] = [];
	private direction: Direction = 'right';
	private turns: Direction[] = [];
	private apple: Cell = { x: 0, y: 0 };
	private step = STEP_START;
	private elapsed = 0;
	private eaten = 0;
	private playing = false;
	private stop: () => void;
	private swipeStart: { x: number; y: number } | null = null;

	constructor(canvas: HTMLCanvasElement, private readonly host: GameHost) {
		this.view = new PixelCanvas(canvas, COLS * CELL, ROWS * CELL);
		this.reset();
		canvas.addEventListener('pointerdown', this.onPointerDown);
		canvas.addEventListener('pointerup', this.onPointerUp);
		this.stop = loop((seconds) => this.frame(seconds));
	}

	start(): void {
		this.reset();
		this.playing = true;
	}

	key(event: KeyboardEvent): boolean {
		const direction = KEYS[event.code];

		if (!direction || !this.playing) {
			return false;
		}

		this.turn(direction);
		return true;
	}

	resize(): void {
		this.view.fit();
		this.draw();
	}

	destroy(): void {
		this.stop();
		this.view.canvas.removeEventListener('pointerdown', this.onPointerDown);
		this.view.canvas.removeEventListener('pointerup', this.onPointerUp);
	}

	private reset(): void {
		const y = Math.floor(ROWS / 2);
		this.body = [{ x: 6, y }, { x: 5, y }, { x: 4, y }];
		this.direction = 'right';
		this.turns = [];
		this.step = STEP_START;
		this.elapsed = 0;
		this.eaten = 0;
		this.placeApple();
		this.host.score([{ label: 'maçãs', value: 0 }]);
		this.draw();
	}

	/** Turns are queued, at most two ahead, and a turn straight back is ignored. */
	private turn(direction: Direction): void {
		const last = this.turns.at(-1) ?? this.direction;

		if (direction !== last && direction !== OPPOSITE[last] && this.turns.length < 2) {
			this.turns.push(direction);
		}
	}

	private placeApple(): void {
		const free: Cell[] = [];

		for (let y = 0; y < ROWS; y += 1) {
			for (let x = 0; x < COLS; x += 1) {
				if (!this.body.some((part) => part.x === x && part.y === y)) {
					free.push({ x, y });
				}
			}
		}

		this.apple = free[Math.floor(Math.random() * free.length)] ?? { x: 0, y: 0 };
	}

	private frame(seconds: number): void {
		if (!this.playing) {
			return;
		}

		this.elapsed += seconds * 1000;

		while (this.playing && this.elapsed >= this.step) {
			this.elapsed -= this.step;
			this.advance();
		}

		this.draw();
	}

	private advance(): void {
		this.direction = this.turns.shift() ?? this.direction;
		const move = MOVES[this.direction];
		const head = { x: this.body[0].x + move.x, y: this.body[0].y + move.y };
		const eats = head.x === this.apple.x && head.y === this.apple.y;
		// The tail moves away this step unless the snake grows, so the head may take its place.
		const body = eats ? this.body : this.body.slice(0, -1);
		const outside = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS;

		if (outside || body.some((part) => part.x === head.x && part.y === head.y)) {
			this.playing = false;
			this.host.over(`Fim de jogo! Você comeu ${this.eaten} ${this.eaten === 1 ? 'maçã' : 'maçãs'}.`);
			return;
		}

		this.body = [head, ...body];

		if (eats) {
			this.eaten += 1;
			this.step = Math.max(STEP_MIN, this.step - STEP_FASTER);
			this.host.score([{ label: 'maçãs', value: this.eaten }]);
			this.placeApple();
		}
	}

	private draw(): void {
		const { view, colors } = this;
		view.clear(colors.paper);

		for (let y = 0; y < ROWS; y += 1) {
			for (let x = (y % 2); x < COLS; x += 2) {
				view.rect(x * CELL, y * CELL, CELL, CELL, colors.light);
			}
		}

		// Apple: red with an ink outline and a green leaf.
		const ax = this.apple.x * CELL;
		const ay = this.apple.y * CELL;
		view.box(ax + 3, ay + 4, 10, 10, colors.red, colors.ink);
		view.rect(ax + 5, ay + 6, 2, 2, colors.white);
		view.rect(ax + 8, ay + 1, 1, 3, colors.ink);
		view.rect(ax + 9, ay + 2, 3, 2, colors.green);

		// The body is one connected tube: first the ink outline of every part and of every joint between
		// neighbours, then the fill on top, inset by a pixel, so the outline only runs along the outside.
		const span = (a: Cell, b: Cell, inset: number) => {
			const left = Math.min(a.x, b.x) * CELL + inset;
			const top = Math.min(a.y, b.y) * CELL + inset;
			return [left, top, (Math.abs(a.x - b.x) + 1) * CELL - inset * 2, (Math.abs(a.y - b.y) + 1) * CELL - inset * 2] as const;
		};

		for (let pass = 0; pass < 2; pass += 1) {
			const inset = pass === 0 ? 1 : 2;
			const color = pass === 0 ? colors.ink : colors.blue;

			for (let index = 1; index < this.body.length; index += 1) {
				view.rect(...span(this.body[index - 1], this.body[index], inset), color);
			}

			this.body.forEach((part, index) => {
				view.rect(...span(part, part, inset), pass === 1 && index === 0 ? colors.purple : color);
			});
		}

		this.body.forEach((part, index) => {
			const x = part.x * CELL;
			const y = part.y * CELL;

			if (index === 0) {
				const move = MOVES[this.direction];
				const ex = x + 8 + move.x * 3;
				const ey = y + 8 + move.y * 3;
				const side = { x: move.y !== 0 ? 3 : 0, y: move.x !== 0 ? 3 : 0 };
				view.rect(ex - side.x - 1, ey - side.y - 1, 2, 2, colors.white);
				view.rect(ex + side.x - 1, ey + side.y - 1, 2, 2, colors.white);
			}
		});
	}

	private readonly onPointerDown = (event: PointerEvent): void => {
		this.swipeStart = { x: event.clientX, y: event.clientY };
	};

	private readonly onPointerUp = (event: PointerEvent): void => {
		const start = this.swipeStart;
		this.swipeStart = null;

		if (!start || !this.playing) {
			return;
		}

		const dx = event.clientX - start.x;
		const dy = event.clientY - start.y;

		if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) {
			return;
		}

		this.turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
	};
}
