/**
 * The bubble archery game (`/bolhas/`, opened from the garden's bubble jar), in the spirit of the old arcade target
 * games: the participant's avatar stands on the left with a bow, moving up and down, and shoots arrows straight to
 * the right at soap bubbles rising over the grass. An arrow pops every bubble it passes through. The garden's caramel
 * dog walks along the bottom with a bubble wand in its mouth: once the round starts it stops at a random place, blows
 * a bubble that rises from the wand, then trots to another place, left or right, until the round's bubbles are all
 * out. A bubble that floats off the top is blown again, so only the arrows run out. The dog walks below the lowest
 * line an arrow can fly on, so an arrow never hits it.
 *
 * Each round has `bubblesFor(round)` bubbles and gives `arrowsFor(round)` new arrows, added to the ones left from the
 * round before. Popping every bubble clears the round; running out of arrows with bubbles left ends the game. Each
 * round the bubbles rise faster. Drawn in logical pixels on a `PixelCanvas`.
 */

import type { Palette, PixelCanvas } from '../games/canvas';
import { DOG_ART, DOG_PALETTE } from '../map/dogArt';

export const WIDTH = 320;
export const HEIGHT = 240;

/** The avatar's frame size and where, in it, the bow is held (the hands, facing right). */
const FRAME_W = 32;
const FRAME_H = 48;
const HAND_Y = 27;
const AVATAR_X = 10;
/** From the avatar's frame left edge: the bow's tips, in front of its face and body, and the hand the string is drawn to. */
const GRIP = 28;
const NOCK = 23;
const TOP = 4;
/** The dog's feet stand on this line; the avatar stops high enough that its arrows fly above the dog. */
const DOG_FEET = HEIGHT - 3;
const BOTTOM = DOG_FEET - DOG_ART.walk1.length - 6 - HAND_Y;
/** The dog keeps to this stretch of the bottom, clear of the archer; it trots at `DOG_SPEED`. */
const DOG_LEFT = 96;
const DOG_RIGHT = WIDTH - 32;
const DOG_SPEED = 70;
/** How long a bubble takes to grow on the wand, and the dog's pause after blowing it (seconds). */
const BLOW_TIME = 0.5;
/** In the dog's side drawing (facing right): the wand ring's centre, and its stick from the mouth, from that centre. */
const WAND_RING = { x: 31, y: 3 };
const WAND_STICK: readonly [number, number][] = [[-3, 3], [-2, 2]];
const WAND_ART = ['.AAA.', 'AYYYA', 'AY.YA', 'AYYYA', '.AAA.'];
const REST: readonly [number, number] = [0.2, 0.7];
/** How fast the avatar walks up and down, in logical pixels a second. */
const WALK = 120;
const ARROW_SPEED = 300;
const ARROW_LENGTH = 18;
/** After an arrow leaves, the next is nocked after this long (seconds); only one arrow flies at a time. */
const RELOAD = 0.2;
const POP_TIME = 0.28;

const GRASS = '#79B356';
const TUFT = '#5E9A43';
const BUBBLE = '#9FD8FF';
const BUBBLE_FILL = 'rgba(214, 240, 255, 0.35)';
const WOOD = '#A86A3A';
const WOOD_DARK = '#7A4722';
const STRING = '#E8E7EC';

export type Phase = 'ready' | 'playing' | 'cleared' | 'lost';

export function bubblesFor(round: number): number {
	return Math.min(30, 3 + (round - 1) * 2);
}

export function arrowsFor(round: number): number {
	return bubblesFor(round) + 2;
}

/** `grow` runs from 0 to 1 while the bubble swells on the wand; a grown bubble rises. */
type Bubble = { x: number; y: number; r: number; speed: number; sway: number; phase: number; base: number; grow: number };
type Arrow = { x: number; y: number };
type Pop = { x: number; y: number; r: number; age: number };

/** Where the avatar is drawn from: its composed sheet and the idle frame facing right. */
export type ArcherSprite = { sheet: CanvasImageSource; x: number; y: number };

export class BubbleGame {
	phase: Phase = 'ready';
	round = 1;
	arrows = arrowsFor(1);
	score = 0;
	/** Arrows left over at the end of the last cleared round, carried into the next. */
	carried = 0;
	private y = (TOP + BOTTOM) / 2;
	private held = 0;
	/** A height the avatar walks toward: a mouse over the game, or a finger dragging the archer. */
	private target: number | null = null;
	private bubbles: Bubble[] = [];
	private arrow: Arrow | null = null;
	private reload = 0;
	private pops: Pop[] = [];
	private clock = 0;
	/** Bubbles of the round still to blow, and the dog: where it is, which way it faces and what it is doing. */
	private toBlow = 0;
	private dogX = (DOG_LEFT + DOG_RIGHT) / 2;
	private dogTarget = this.dogX;
	private dogRight = false;
	private dogRest = 0;
	private blowing: Bubble | null = null;
	private readonly tufts: { x: number; y: number }[] = [];

	constructor(private readonly sounds: { twang: () => void; pop: () => void; cleared: () => void; emptied: () => void }) {
		for (let k = 0; k < 70; k++) {
			this.tufts.push({ x: Math.floor(Math.random() * WIDTH), y: Math.floor(Math.random() * HEIGHT) });
		}

		this.fill();
	}

	/** Starts the current round (from `ready`), or the next one after a cleared round, or a new game after a loss. */
	start(): void {
		if (this.phase === 'cleared') {
			this.round += 1;
			this.arrows = this.carried + arrowsFor(this.round);
			this.fill();
		} else if (this.phase === 'lost') {
			this.round = 1;
			this.arrows = arrowsFor(1);
			this.score = 0;
			this.fill();
		}

		this.carried = 0;
		this.arrow = null;
		this.phase = 'playing';
	}

	/** Holds a walking direction from the keys: -1 up, 1 down, 0 none. */
	walk(direction: number): void {
		this.held = direction;

		if (direction !== 0) {
			this.target = null;
		}
	}

	/** The pointer is over the game at this height: the avatar walks so its arrow lines up with it. */
	aim(y: number): void {
		this.target = Math.max(TOP, Math.min(BOTTOM, y - HAND_Y));
	}

	/** Shoots at once from where the avatar stands; while an arrow still flies, nothing happens (nothing waits). */
	shoot(): void {
		if (this.phase !== 'playing' || this.arrow || this.reload > 0 || this.arrows <= 0) {
			return;
		}

		this.arrows -= 1;
		this.arrow = { x: AVATAR_X + NOCK - 2, y: Math.round(this.y + HAND_Y) };
		this.reload = RELOAD;
		this.sounds.twang();
	}

	/** Bubbles not yet popped: in the air, on the wand, and still to blow. */
	get left(): number {
		return this.bubbles.length + this.toBlow;
	}

	update(seconds: number): void {
		this.clock += seconds;

		for (const pop of this.pops) {
			pop.age += seconds;
		}

		this.pops = this.pops.filter((pop) => pop.age < POP_TIME);

		// The bubbles in the air rise in every phase, so the field stays alive behind the messages. One that floats off
		// the top goes back to the dog, to be blown again.
		this.bubbles = this.bubbles.filter((bubble) => {
			if (bubble.grow < 1) {
				return true;
			}

			bubble.y -= bubble.speed * seconds;
			bubble.x = bubble.base + Math.sin(this.clock * 1.6 + bubble.phase) * bubble.sway;

			if (bubble.y < -bubble.r - 2) {
				this.toBlow += 1;
				return false;
			}

			return true;
		});

		if (this.phase !== 'playing') {
			return;
		}

		this.moveDog(seconds);

		if (this.held !== 0) {
			this.y += this.held * WALK * seconds;
		} else if (this.target !== null) {
			const step = WALK * 1.4 * seconds;
			const gap = this.target - this.y;
			this.y += Math.abs(gap) <= step ? gap : Math.sign(gap) * step;
		}

		this.y = Math.max(TOP, Math.min(BOTTOM, this.y));
		this.reload = Math.max(0, this.reload - seconds);

		if (this.arrow) {
			this.arrow.x += ARROW_SPEED * seconds;
			const tip = this.arrow.x + ARROW_LENGTH;

			// The whole shaft pops what it passes through, so a fast arrow never skips a bubble.
			this.bubbles = this.bubbles.filter((bubble) => {
				const near = Math.abs(bubble.y - this.arrow!.y) <= bubble.r + 1 && bubble.x + bubble.r >= this.arrow!.x && bubble.x - bubble.r <= tip;

				if (near) {
					this.pops.push({ x: bubble.x, y: bubble.y, r: bubble.r, age: 0 });
					this.score += 1;
					this.sounds.pop();
				}

				return !near;
			});

			if (this.arrow.x > WIDTH) {
				this.arrow = null;
			}
		}

		if (this.bubbles.length === 0 && this.toBlow === 0) {
			this.phase = 'cleared';
			this.carried = this.arrows;
			this.arrow = null;
			this.sounds.cleared();
		} else if (this.arrows === 0 && !this.arrow) {
			this.phase = 'lost';
			this.sounds.emptied();
		}
	}

	draw(view: PixelCanvas, colors: Palette, archer: ArcherSprite | null): void {
		const g = view.context;
		view.clear(GRASS);

		for (const tuft of this.tufts) {
			view.rect(tuft.x, tuft.y, 1, 2, TUFT);
			view.rect(tuft.x + 2, tuft.y + 1, 1, 1, TUFT);
		}

		this.drawDog(view, colors);

		for (const bubble of this.bubbles) {
			const r = Math.max(1.5, bubble.r * bubble.grow);
			g.fillStyle = BUBBLE_FILL;
			g.beginPath();
			g.arc(bubble.x, bubble.y, r, 0, Math.PI * 2);
			g.fill();
			g.strokeStyle = BUBBLE;
			g.lineWidth = 1;
			g.beginPath();
			g.arc(bubble.x, bubble.y, r - 0.5, 0, Math.PI * 2);
			g.stroke();
			view.rect(bubble.x - r * 0.45 - 1, bubble.y - r * 0.45 - 1, 2, 2, colors.white);
		}

		for (const pop of this.pops) {
			const t = pop.age / POP_TIME;
			g.globalAlpha = 1 - t;

			for (let k = 0; k < 8; k++) {
				const angle = (k / 8) * Math.PI * 2;
				const reach = pop.r * (0.6 + t * 0.9);
				view.rect(pop.x + Math.cos(angle) * reach, pop.y + Math.sin(angle) * reach, 2, 2, k % 2 ? colors.white : BUBBLE);
			}

			g.globalAlpha = 1;
		}

		const top = Math.round(this.y);

		if (archer) {
			g.drawImage(archer.sheet, archer.x, archer.y, FRAME_W, FRAME_H, AVATAR_X, top, FRAME_W, FRAME_H);
		}

		this.drawBow(view, colors, top);

		if (this.arrow) {
			this.drawArrow(view, colors, this.arrow.x, this.arrow.y);
		}
	}

	/**
	 * The bow held at the avatar's hand, in front of its body: a wooden arc bulging to the right, its tips at `GRIP`
	 * and its string pulled back to the hand while an arrow waits on it.
	 */
	private drawBow(view: PixelCanvas, colors: Palette, top: number): void {
		const hand = top + HAND_Y;
		const tips = AVATAR_X + GRIP;
		const nocked = this.phase === 'playing' && !this.arrow && this.reload === 0 && this.arrows > 0;
		const pull = nocked ? AVATAR_X + NOCK : tips;
		const span = 10;
		const steps = 10;

		// The string first, from both tips to the nock, so the bow's wood covers its ends.
		for (let k = 0; k <= steps; k++) {
			const t = k / steps;
			view.rect(tips + (pull - tips) * t, hand - span + span * t, 1, 1, STRING);
			view.rect(tips + (pull - tips) * t, hand + span - span * t, 1, 1, STRING);
		}

		for (let dy = -span - 1; dy <= span + 1; dy++) {
			const bend = Math.round(Math.cos((Math.min(span, Math.abs(dy)) / span) * (Math.PI / 2)) * 4);
			view.rect(tips + bend - 1, hand + dy, 4, 1, colors.ink);
		}

		for (let dy = -span; dy <= span; dy++) {
			const bend = Math.round(Math.cos((Math.abs(dy) / span) * (Math.PI / 2)) * 4);
			view.rect(tips + bend, hand + dy, 2, 1, Math.abs(dy) < 3 ? WOOD_DARK : WOOD);
		}

		if (nocked) {
			this.drawArrow(view, colors, pull - 2, hand);
		}
	}

	/** An arrow from `x` (its feathers' end) pointing right: purple feathers, a wooden shaft and an ink head. */
	private drawArrow(view: PixelCanvas, colors: Palette, x: number, y: number): void {
		view.rect(x + 3, y, ARROW_LENGTH - 6, 1, WOOD);
		view.rect(x, y - 1, 4, 1, colors.purple);
		view.rect(x, y + 1, 4, 1, colors.purple);
		view.rect(x + 1, y, 2, 1, colors.purple);
		view.rect(x + ARROW_LENGTH - 3, y - 1, 1, 3, colors.ink);
		view.rect(x + ARROW_LENGTH - 2, y - 1, 1, 3, colors.ink);
		view.rect(x + ARROW_LENGTH - 1, y, 1, 1, colors.ink);
	}

	/**
	 * The dog: walking to its target, then blowing a bubble that swells on the wand for `BLOW_TIME` and rises, then a
	 * short rest before it picks a new place, left or right, at random.
	 */
	private moveDog(seconds: number): void {
		const blowing = this.blowing;

		if (blowing) {
			blowing.grow = Math.min(1, blowing.grow + seconds / BLOW_TIME);
			const wand = this.wand();
			blowing.x = blowing.base = wand.x + (this.dogRight ? 1 : -1) * blowing.r * blowing.grow;
			blowing.y = wand.y - blowing.r * blowing.grow;

			if (blowing.grow >= 1 || !this.bubbles.includes(blowing)) {
				// Its sway starts from where it left the wand, so it does not jump.
				blowing.phase = -this.clock * 1.6;
				this.blowing = null;
				this.dogRest = REST[0] + Math.random() * (REST[1] - REST[0]);
			}

			return;
		}

		if (this.dogRest > 0) {
			this.dogRest -= seconds;
			return;
		}

		const gap = this.dogTarget - this.dogX;

		if (Math.abs(gap) > 1) {
			const step = DOG_SPEED * seconds;
			this.dogRight = gap > 0;
			this.dogX += Math.abs(gap) <= step ? gap : Math.sign(gap) * step;
			return;
		}

		if (this.toBlow > 0) {
			this.toBlow -= 1;
			const wand = this.wand();
			const bubble: Bubble = {
				x: wand.x,
				base: wand.x,
				y: wand.y,
				r: 7 + Math.random() * 3,
				speed: Math.min(70, 12 + (this.round - 1) * 5) + Math.random() * (4 + this.round),
				sway: 2 + Math.random() * 4,
				phase: 0,
				grow: 0,
			};
			this.bubbles.push(bubble);
			this.blowing = bubble;
		}

		// The next place: at least 30 px away, on either side, inside the dog's stretch.
		let next = this.dogX;

		while (Math.abs(next - this.dogX) < 30) {
			next = DOG_LEFT + Math.random() * (DOG_RIGHT - DOG_LEFT);
		}

		this.dogTarget = next;
	}

	/** The wand's ring centre, just above and in front of the dog's muzzle (`WAND_RING` in its side drawing). */
	private wand(): { x: number; y: number } {
		const width = DOG_ART.walk1[0].length;
		const left = Math.round(this.dogX - width / 2);
		const x = this.dogRight ? left + WAND_RING.x : left + width - 1 - WAND_RING.x;
		return { x, y: DOG_FEET - DOG_ART.walk1.length + WAND_RING.y };
	}

	private drawDog(view: PixelCanvas, colors: Palette): void {
		const walking = this.phase === 'playing' && !this.blowing && this.dogRest <= 0 && Math.abs(this.dogTarget - this.dogX) > 1;
		const art = this.phase === 'playing' ? DOG_ART[walking && Math.floor(this.clock * 8) % 2 ? 'walk2' : 'walk1'] : DOG_ART.sit;
		const width = art[0].length;
		const left = Math.round(this.dogX - width / 2);
		const top = DOG_FEET - art.length;
		const flip = this.phase === 'playing' && !this.dogRight;

		art.forEach((row, y) => {
			[...row].forEach((cell, x) => {
				const color = DOG_PALETTE[cell];

				if (color) {
					view.rect(left + (flip ? width - 1 - x : x), top + y, 1, 1, color);
				}
			});
		});

		if (this.phase !== 'playing') {
			return;
		}

		// The wand: a short yellow stick from the mouth and its ring, outlined in ink.
		const wand = this.wand();
		const side = this.dogRight ? 1 : -1;
		const paint = (x: number, y: number, color: string) => view.rect(wand.x + side * x, wand.y + y, 1, 1, color);

		for (const [x, y] of WAND_STICK) {
			paint(x, y, colors.yellow);
		}

		WAND_ART.forEach((row, y) => {
			[...row].forEach((cell, x) => {
				if (cell !== '.') {
					paint(x - 2, y - 2, cell === 'A' ? colors.ink : colors.yellow);
				}
			});
		});
	}

	/** The round's bubbles, all with the dog, which blows them one by one once the round starts. */
	private fill(): void {
		this.bubbles = [];
		this.blowing = null;
		this.toBlow = bubblesFor(this.round);
		this.dogRest = 0;
	}
}
