/**
 * The kite game (`/pipa/`, opened from the garden's kite), option 3 of `design/jardim/propostas/7-pipa-jogos.png`,
 * “rajadas de vento”: the participant's avatar stands on the grass, seen from behind, holding the line of the diamond
 * kite with its bow tail (option 13 of `5-jardim-novos.png`). The wind keeps changing side and strength and pushes the
 * kite along its arc around the hand; the participant leans the kite left or right, against the wind, to keep it up.
 * If the kite swings down too far to a side it falls. Leaning hard against a strong gust stretches the line: the line
 * meter fills, and when it is full the line snaps. So in a strong gust the kite must be let go with the wind a little,
 * then brought back when it calms.
 *
 * The score is the time the kite stays up, in seconds. Every `LEVEL_TIME` seconds the level rises: the wind gets
 * stronger, its weakest gusts too, and it turns sooner and faster. The first level is calm, but the wind reaches full
 * strength by level 5 and keeps turning faster after that. Drawn in logical pixels on a `PixelCanvas`.
 */

import type { Palette, PixelCanvas } from '../games/canvas';

export const WIDTH = 320;
export const HEIGHT = 240;

/** The avatar's frame size, where it stands (its frame's top-left) and its hand holding the line, seen from behind. */
const FRAME_W = 32;
const FRAME_H = 48;
const AVATAR = { x: WIDTH / 2 - 22, y: HEIGHT - FRAME_H - 4 };
const HAND = { x: AVATAR.x + 22, y: AVATAR.y + 30 };
/** The line's length, and how far down to a side the kite may swing (radians from straight up) before it falls. */
const LINE = 132;
const FALL_ANGLE = 1.2;
/**
 * How fast the wind swings the kite at full strength, how fast leaning it swings it back, and how fast it rises back
 * up by itself, by how far it is down to a side (radians a second).
 */
const WIND_PUSH = 0.7;
const STEER = 0.72;
const RISE = 0.18;
/** How fast the kite's lean follows the controls (lean units a second). */
const LEAN_RATE = 2.5;
/**
 * The line meter: a gust stronger than `STRAIN_FROM` stretches the line, more so while the kite leans against it; the
 * meter fills by the strain and drains at `RELAX` a second.
 */
const STRAIN_FROM = 0.42;
const STRAIN_RATE = 0.95;
const RELAX = 0.34;
/** Seconds per level; the wind's strongest gust and how fast it turns, by level. */
const LEVEL_TIME = 12;
/** How long the kite takes to fall or fly off after a loss, before the game says so (seconds). */
const ENDING = 1.6;
/** The bow tail: how many bows, and the gap between them. */
const TAIL = 7;
const TAIL_GAP = 6;

const SKY_TOP = '#8FCBF3';
const SKY_LOW = '#CDEBFB';
const GRASS = '#79B356';
const TUFT = '#5E9A43';
const LINE_COLOR = '#5A5A66';
const CLOUD_SHADE = '#DCE8F2';

export type Phase = 'ready' | 'playing' | 'ending' | 'lost';
/** How the last game ended: the kite fell, or the line snapped. */
export type Loss = 'fell' | 'snapped';

/** The strongest gust of a level, from 0 to 1. */
export function windFor(level: number): number {
	return Math.min(1, 0.4 + (level - 1) * 0.11);
}

/** The weakest gust of a level, from 0 to 1: from level 3 on, no gust is a rest. */
function calmFor(level: number): number {
	return Math.min(0.55, 0.18 + (level - 1) * 0.07);
}

/** Where the avatar is drawn from: its composed sheet and the idle frame facing up, seen from behind. */
export type FlyerSprite = { sheet: CanvasImageSource; x: number; y: number };

type Cloud = { x: number; y: number; w: number; speed: number };
type Streak = { x: number; y: number; length: number; speed: number };
type Point = { x: number; y: number };

export class KiteGame {
	phase: Phase = 'ready';
	loss: Loss = 'fell';
	/** Seconds in the air this game, and the level. */
	time = 0;
	level = 1;
	/** The line meter, 0 to 1, and the wind now, -1 (blowing left) to 1 (blowing right). */
	strain = 0;
	wind = 0;
	/** The kite's angle from straight up around the hand (above 0 to the right), and its lean, -1 to 1. */
	private angle = 0;
	private lean = 0;
	/** The controls: -1 lean left, 1 lean right, 0 none. */
	private held = 0;
	private windTarget = 0;
	private untilTurn = 0;
	/** Seconds left of the kite falling or flying off. */
	private ending = 0;
	private clock = 0;
	/** After a loss: where the kite flies or falls, and how fast. */
	private loose: { x: number; y: number; vx: number; vy: number; spin: number; turn: number } | null = null;
	private tail: Point[] = [];
	private readonly clouds: Cloud[] = [];
	private readonly streaks: Streak[] = [];
	private readonly tufts: Point[] = [];

	constructor(private readonly sounds: { snap: () => void; fall: () => void; level: () => void; creak: () => void }) {
		for (let k = 0; k < 5; k++) {
			this.clouds.push({ x: Math.random() * WIDTH, y: 18 + Math.random() * 110, w: 22 + Math.random() * 22, speed: 0.6 + Math.random() * 0.6 });
		}

		for (let k = 0; k < 12; k++) {
			this.streaks.push(this.newStreak(Math.random() * WIDTH));
		}

		for (let k = 0; k < 40; k++) {
			this.tufts.push({ x: Math.floor(Math.random() * WIDTH), y: HEIGHT - 20 + Math.floor(Math.random() * 18) });
		}

		this.reset();
	}

	/** Starts a game: the kite straight up in a light breeze. */
	start(): void {
		this.reset();
		this.phase = 'playing';
	}

	/** Holds a lean from the keys or a press: -1 left, 1 right, 0 none. */
	steer(direction: number): void {
		this.held = direction;
	}

	update(seconds: number): void {
		this.clock += seconds;
		const kite = this.kitePosition();

		if (this.phase === 'playing') {
			this.time += seconds;
			const level = 1 + Math.floor(this.time / LEVEL_TIME);

			if (level > this.level) {
				this.level = level;
				this.sounds.level();
			}

			this.blow(seconds);
			this.lean += Math.max(-LEAN_RATE * seconds, Math.min(LEAN_RATE * seconds, this.held - this.lean));
			this.angle += (WIND_PUSH * this.wind + STEER * this.lean - RISE * Math.sin(this.angle)) * seconds;
			// Leaning against the wind (the lean's sign opposite the wind's) stretches the line more.
			const against = this.lean * this.wind < 0 ? Math.abs(this.lean) : 0;
			const pull = Math.max(0, Math.abs(this.wind) - STRAIN_FROM) * (0.6 + against);
			const before = this.strain;
			this.strain = Math.max(0, Math.min(1, this.strain + (pull * STRAIN_RATE - RELAX) * seconds));

			if (this.strain > 0.7 && Math.floor(before * 12) !== Math.floor(this.strain * 12)) {
				this.sounds.creak();
			}

			if (this.strain >= 1) {
				this.end('snapped', kite);
			} else if (Math.abs(this.angle) >= FALL_ANGLE) {
				this.end('fell', kite);
			}
		} else if (this.phase === 'ending' && this.loose) {
			const loose = this.loose;
			loose.vy += (this.loss === 'fell' ? 90 : -10) * seconds;
			loose.x += loose.vx * seconds;
			loose.y += loose.vy * seconds;
			loose.spin += loose.turn * seconds;
			loose.y = Math.min(loose.y, HEIGHT - 14);
			this.ending -= seconds;

			if (this.ending <= 0) {
				this.phase = 'lost';
			}
		} else if (this.phase === 'ready') {
			// Before the game the kite floats in a breeze, swaying a little.
			this.wind = Math.sin(this.clock * 0.7) * 0.15;
			this.angle = Math.sin(this.clock * 0.9) * 0.12;
		}

		for (const cloud of this.clouds) {
			cloud.x += this.wind * cloud.speed * 18 * seconds + 2 * seconds;

			if (cloud.x > WIDTH + 30) {
				cloud.x = -cloud.w - 10;
			} else if (cloud.x < -cloud.w - 30) {
				cloud.x = WIDTH + 10;
			}
		}

		for (let index = 0; index < this.streaks.length; index++) {
			const streak = this.streaks[index];
			streak.x += this.wind * streak.speed * seconds;

			if (streak.x > WIDTH + 40 || streak.x < -streak.length - 40) {
				this.streaks[index] = this.newStreak(this.wind >= 0 ? -streak.length - 20 : WIDTH + 20);
			}
		}

		this.moveTail(seconds);
	}

	draw(view: PixelCanvas, colors: Palette, flyer: FlyerSprite | null): void {
		const g = view.context;

		for (let y = 0; y < HEIGHT; y += 4) {
			const t = y / HEIGHT;
			g.fillStyle = mix(SKY_TOP, SKY_LOW, t);
			g.fillRect(0, y, WIDTH, 4);
		}

		for (const cloud of this.clouds) {
			this.drawCloud(view, colors, cloud);
		}

		// The wind's streaks, as many and as long as the wind is strong.
		const shown = Math.round(Math.abs(this.wind) * this.streaks.length);

		for (let index = 0; index < shown; index++) {
			const streak = this.streaks[index];
			view.rect(streak.x, streak.y, streak.length * Math.abs(this.wind), 1, colors.white);
		}

		view.rect(0, HEIGHT - 22, WIDTH, 22, GRASS);

		for (const tuft of this.tufts) {
			view.rect(tuft.x, tuft.y, 1, 2, TUFT);
			view.rect(tuft.x + 2, tuft.y + 1, 1, 1, TUFT);
		}

		const kite = this.loose ?? this.kitePosition();
		const spin = this.loose ? this.loose.spin : this.lean * 0.45 + this.angle * 0.5;

		if (!this.loose || this.loss === 'fell') {
			this.drawLine(view, kite);
		}

		this.drawTail(view, colors);
		this.drawKite(view, colors, kite, spin);

		if (flyer) {
			g.drawImage(flyer.sheet, flyer.x, flyer.y, FRAME_W, FRAME_H, AVATAR.x, AVATAR.y, FRAME_W, FRAME_H);
		}

		this.drawWind(view, colors);
		this.drawMeter(view, colors);
	}

	private reset(): void {
		this.time = 0;
		this.level = 1;
		this.strain = 0;
		this.wind = 0.15;
		this.windTarget = 0.25;
		this.untilTurn = 2;
		this.angle = 0;
		this.lean = 0;
		this.held = 0;
		this.loose = null;
		const kite = this.kitePosition();
		this.tail = Array.from({ length: TAIL }, (_, k) => ({ x: kite.x, y: kite.y + 14 + k * TAIL_GAP }));
	}

	/** The wind eases toward a target, which turns every few seconds: stronger and sooner each level. */
	private blow(seconds: number): void {
		this.untilTurn -= seconds;

		if (this.untilTurn <= 0) {
			const strongest = windFor(this.level);
			const weakest = calmFor(this.level);
			const strength = weakest + Math.random() * (strongest - weakest);
			// Mostly the wind turns to the other side, so the kite has to be brought back.
			const side = Math.random() < 0.7 ? -Math.sign(this.windTarget || 1) : Math.sign(this.windTarget || 1);
			this.windTarget = side * strength;
			this.untilTurn = Math.max(1, 4.5 - this.level * 0.55) + Math.random() * Math.max(0.8, 2 - this.level * 0.15);
		}

		const rate = 0.32 + this.level * 0.11;
		this.wind += Math.max(-rate * seconds, Math.min(rate * seconds, this.windTarget - this.wind));
	}

	private end(loss: Loss, kite: Point): void {
		this.loss = loss;
		this.phase = 'ending';
		this.ending = ENDING;
		const side = this.angle >= 0 ? 1 : -1;

		if (loss === 'snapped') {
			this.sounds.snap();
			this.loose = { x: kite.x, y: kite.y, vx: (this.wind || side) * 90, vy: -50, spin: 0, turn: 3 * side };
		} else {
			this.sounds.fall();
			this.loose = { x: kite.x, y: kite.y, vx: side * 40, vy: 10, spin: 0, turn: 6 * side };
		}
	}

	private kitePosition(): Point {
		return { x: HAND.x + Math.sin(this.angle) * LINE, y: HAND.y - Math.cos(this.angle) * LINE };
	}

	private newStreak(x: number): Streak {
		return { x, y: 14 + Math.random() * (HEIGHT - 70), length: 14 + Math.random() * 26, speed: 80 + Math.random() * 90 };
	}

	/** The bows follow the kite's tail end one after the other, at their gap, blown with the wind and pulled down. */
	private moveTail(seconds: number): void {
		const kite = this.loose ?? this.kitePosition();
		const spin = this.loose ? this.loose.spin : this.lean * 0.45 + this.angle * 0.5;
		let previous = { x: kite.x - Math.sin(spin) * 14, y: kite.y + Math.cos(spin) * 14 };

		for (let k = 0; k < this.tail.length; k++) {
			const bow = this.tail[k];
			// The bows stream downwind and flutter.
			bow.x += (this.wind * 22 + Math.sin(this.clock * 6 + k) * 6) * seconds;
			bow.y += 30 * seconds;
			const dx = bow.x - previous.x;
			const dy = bow.y - previous.y;
			const distance = Math.hypot(dx, dy) || 1;
			bow.x = previous.x + (dx / distance) * TAIL_GAP;
			bow.y = previous.y + (dy / distance) * TAIL_GAP;
			previous = bow;
		}
	}

	/** The line from the hand to the kite: it sags as it slackens and goes straight as the meter fills. */
	private drawLine(view: PixelCanvas, kite: Point): void {
		const sag = this.loose ? 40 : 26 * (1 - this.strain);
		const middle = { x: (HAND.x + kite.x) / 2, y: (HAND.y + kite.y) / 2 + sag };
		const steps = Math.ceil(Math.hypot(kite.x - HAND.x, kite.y - HAND.y) + sag);

		for (let k = 0; k <= steps; k++) {
			const t = k / steps;
			const x = (1 - t) ** 2 * HAND.x + 2 * (1 - t) * t * middle.x + t * t * kite.x;
			const y = (1 - t) ** 2 * HAND.y + 2 * (1 - t) * t * middle.y + t * t * kite.y;
			view.rect(x, y, 1, 1, LINE_COLOR);
		}
	}

	private drawTail(view: PixelCanvas, colors: Palette): void {
		const kite = this.loose ?? this.kitePosition();
		const spin = this.loose ? this.loose.spin : this.lean * 0.45 + this.angle * 0.5;
		let previous = { x: kite.x - Math.sin(spin) * 14, y: kite.y + Math.cos(spin) * 14 };

		for (let k = 0; k < this.tail.length; k++) {
			const bow = this.tail[k];
			const steps = 6;

			for (let s = 0; s < steps; s++) {
				view.rect(previous.x + ((bow.x - previous.x) * s) / steps, previous.y + ((bow.y - previous.y) * s) / steps, 1, 1, colors.ink);
			}

			if (k % 2 === 1) {
				const color = k % 4 === 1 ? colors.red : colors.purple;
				view.rect(bow.x - 3, bow.y - 1, 6, 3, colors.ink);
				view.rect(bow.x - 2, bow.y, 2, 1, color);
				view.rect(bow.x + 1, bow.y, 2, 1, color);
			}

			previous = bow;
		}
	}

	/** The diamond kite (21 × 29 px), yellow with two blue quarters and a crossed frame, turned by `spin`. */
	private drawKite(view: PixelCanvas, colors: Palette, kite: Point, spin: number): void {
		const g = view.context;
		g.save();
		g.translate(Math.round(kite.x), Math.round(kite.y));
		g.rotate(spin);
		const top = { x: 0, y: -15 };
		const right = { x: 11, y: -3 };
		const bottom = { x: 0, y: 14 };
		const left = { x: -11, y: -3 };
		const middle = { x: 0, y: -3 };
		const fill = (points: Point[], color: string) => {
			g.fillStyle = color;
			g.beginPath();
			g.moveTo(points[0].x, points[0].y);

			for (const point of points.slice(1)) {
				g.lineTo(point.x, point.y);
			}

			g.closePath();
			g.fill();
		};
		fill([top, right, bottom, left], colors.yellow);
		fill([top, right, middle], colors.blue);
		fill([left, middle, bottom], colors.blue);
		g.strokeStyle = colors.ink;
		g.lineWidth = 1.5;
		g.beginPath();
		g.moveTo(top.x, top.y);
		g.lineTo(right.x, right.y);
		g.lineTo(bottom.x, bottom.y);
		g.lineTo(left.x, left.y);
		g.closePath();
		g.moveTo(top.x, top.y);
		g.lineTo(bottom.x, bottom.y);
		g.moveTo(left.x, left.y);
		g.lineTo(right.x, right.y);
		g.stroke();
		g.restore();
	}

	private drawCloud(view: PixelCanvas, colors: Palette, cloud: Cloud): void {
		const { x, y, w } = cloud;
		view.rect(x + 4, y - 6, w * 0.45, 8, colors.white);
		view.rect(x + w * 0.35, y - 10, w * 0.4, 12, colors.white);
		view.rect(x, y, w, 7, colors.white);
		view.rect(x + 2, y + 5, w - 4, 2, CLOUD_SHADE);
	}

	/** At the top, in the middle: an arrow showing where the wind blows, as long as it is strong. */
	private drawWind(view: PixelCanvas, colors: Palette): void {
		const cx = WIDTH / 2;
		const y = 14;
		const length = Math.round(Math.abs(this.wind) * 40);
		view.box(cx - 30, y - 9, 60, 18, colors.white, colors.ink);

		if (length < 3) {
			view.rect(cx - 2, y - 1, 4, 2, colors.gray);
			return;
		}

		const side = this.wind > 0 ? 1 : -1;
		const start = cx - (side * length) / 2;
		const tip = cx + (side * length) / 2;
		view.rect(Math.min(start, tip), y - 1, length, 2, colors.blue);

		for (let k = 0; k < 4; k++) {
			view.rect(tip - side * (k + 1), y - 1 - k, 1, 2 + k * 2, colors.blue);
		}
	}

	/** At the top right: the line meter, yellow, turning red when nearly full. */
	private drawMeter(view: PixelCanvas, colors: Palette): void {
		const x = WIDTH - 74;
		const y = 8;
		view.box(x, y, 66, 12, colors.white, colors.ink);
		const fill = Math.round(62 * this.strain);

		if (fill > 0) {
			const blink = this.strain > 0.8 && Math.floor(this.clock * 8) % 2 === 0;
			view.rect(x + 2, y + 2, fill, 8, this.strain > 0.75 ? (blink ? colors.white : colors.red) : colors.yellow);
		}

		view.text('LINHA', x - 18, y + 6, colors.ink, 8);
	}
}

/** Mixes two #RRGGBB colours, `t` of the way from the first to the second. */
function mix(from: string, to: string, t: number): string {
	const a = Number.parseInt(from.slice(1), 16);
	const b = Number.parseInt(to.slice(1), 16);
	const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
	return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}
