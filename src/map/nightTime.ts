import Phaser from 'phaser';
import type { StationRect } from './station';

/**
 * Night on the map, turned on and off by the switch beside the entrance (`DayNightSwitch`): the whole map darkens
 * under a deep blue, but for a soft round light around the avatar, a lantern it carries; over the garden, stars twinkle
 * and fireflies drift around the tree and the flower bed, glowing through the dark. The dark fades in and out. The
 * items' yellow markers stay above it. Under reduced motion the stars do not twinkle and the fireflies hold still.
 */

/** The dark's colour and how dark it gets, and how long it takes to fall or lift (milliseconds). */
const DARK = 0x0b1030;
const DARKNESS = 0.74;
const FADE_MS = 700;
/** The lantern: its full light's radius, and the steps of its soft edge (radius, share of the dark), in world pixels. */
const LIGHT = [
	{ radius: 38, dark: 0 },
	{ radius: 50, dark: 0.25 },
	{ radius: 60, dark: 0.5 },
	{ radius: 70, dark: 0.75 },
];
/** How far the light's centre sits above the avatar's feet. */
const LIGHT_LIFT = 16;
/** How far the dark reaches past the lantern's square on every side, to cover any screen. */
const FAR = 100000;
const STAR_COUNT = 70;
const FIREFLIES_PER_SPOT = 5;
const STAR = 0xfae27a;
const FIREFLY = 0xdfff6b;

type Star = { x: number; y: number; size: number; phase: number; speed: number };
type Firefly = { x: number; y: number; reach: number; phase: number; speed: number; blink: number };

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Draws the dark around the light at (0, 0), once, into one graphics object that then only moves with the avatar: row
 * by row, each run of the lantern's square in one step of its soft edge, then the dark beyond the square on all four
 * sides. Being one object, its pieces meet without seams at any zoom.
 */
function drawDark(g: Phaser.GameObjects.Graphics): void {
	const outer = LIGHT[LIGHT.length - 1].radius;
	const darkAt = (x: number, y: number) => LIGHT.find((ring) => Math.hypot(x + 0.5, y + 0.5) <= ring.radius)?.dark ?? 1;

	for (let y = -outer; y < outer; y += 1) {
		let start = -outer;
		let dark = darkAt(start, y);

		for (let x = -outer + 1; x <= outer; x += 1) {
			const next = x < outer ? darkAt(x, y) : -1;

			if (next !== dark) {
				if (dark > 0) {
					g.fillStyle(DARK, dark);
					g.fillRect(start, y, x - start, 1);
				}

				start = x;
				dark = next;
			}
		}
	}

	g.fillStyle(DARK, 1);
	g.fillRect(-FAR, -FAR, FAR * 2, FAR - outer);
	g.fillRect(-FAR, outer, FAR * 2, FAR - outer);
	g.fillRect(-FAR, -outer, FAR - outer, outer * 2);
	g.fillRect(outer, -outer, FAR - outer, outer * 2);
}

export class NightTime {
	private readonly dark: Phaser.GameObjects.Graphics;
	private readonly glow: Phaser.GameObjects.Graphics;
	private readonly stars: Star[] = [];
	private readonly fireflies: Firefly[] = [];
	private readonly still = reducedMotion();
	/** How dark it is now, 0 (day) to 1 (night), and where it is heading. */
	private level = 0;
	private target = 0;
	private clock = 0;

	constructor(
		scene: Phaser.Scene,
		/** Above everything drawn on the map, below the items' markers. */
		depth: number,
		private readonly light: () => { x: number; y: number },
		world: { width: number; height: number },
		/** Whether a point is inside the house, where no star shows. */
		indoors: (x: number, y: number) => boolean,
		/** Where the fireflies drift: around the tree and the flower bed. */
		spots: readonly StationRect[],
	) {
		this.dark = scene.add.graphics().setDepth(depth).setVisible(false);
		drawDark(this.dark);
		this.glow = scene.add.graphics().setDepth(depth + 0.01).setVisible(false);
		const random = new Phaser.Math.RandomDataGenerator(['betakit-night']);
		let tries = 0;

		while (this.stars.length < STAR_COUNT && tries < 2000) {
			tries += 1;
			const x = random.between(4, world.width - 4);
			const y = random.between(4, world.height - 4);

			if (!indoors(x, y)) {
				this.stars.push({ x, y, size: random.frac() < 0.25 ? 2 : 1, phase: random.frac() * Math.PI * 2, speed: random.realInRange(0.6, 1.8) });
			}
		}

		for (const spot of spots) {
			for (let i = 0; i < FIREFLIES_PER_SPOT; i += 1) {
				this.fireflies.push({
					x: spot.x + random.frac() * spot.width,
					y: spot.y + spot.height * (0.3 + random.frac() * 0.7),
					reach: random.realInRange(10, 26),
					phase: random.frac() * Math.PI * 2,
					speed: random.realInRange(0.25, 0.6),
					blink: random.realInRange(0.8, 1.6),
				});
			}
		}

		scene.events.once('shutdown', () => this.destroy());
	}

	get isNight(): boolean {
		return this.target === 1;
	}

	/** Turns night on or off; the dark falls or lifts over `FADE_MS`. */
	setNight(night: boolean): void {
		this.target = night ? 1 : 0;

		if (this.still) {
			this.level = this.target;
		}
	}

	update(delta: number): void {
		this.clock += delta / 1000;
		const step = delta / FADE_MS;
		this.level = this.level < this.target ? Math.min(this.target, this.level + step) : Math.max(this.target, this.level - step);
		const shown = this.level > 0;
		this.dark.setVisible(shown);
		this.glow.setVisible(shown);

		if (!shown) {
			return;
		}

		const center = this.light();
		this.dark.setPosition(Math.round(center.x), Math.round(center.y - LIGHT_LIFT)).setAlpha(DARKNESS * this.level);
		this.drawGlow();
	}

	destroy(): void {
		this.dark.destroy();
		this.glow.destroy();
	}

	/** The stars and the fireflies, shining through the dark as it falls. */
	private drawGlow(): void {
		const g = this.glow;
		const t = this.clock;
		g.clear();

		for (const star of this.stars) {
			const twinkle = this.still ? 0.8 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * star.speed * 2 + star.phase));
			g.fillStyle(STAR, twinkle * this.level);

			if (star.size === 2) {
				g.fillRect(star.x - 1, star.y, 3, 1);
				g.fillRect(star.x, star.y - 1, 1, 3);
			} else {
				g.fillRect(star.x, star.y, 1, 1);
			}
		}

		for (const fly of this.fireflies) {
			const moving = this.still ? 0 : t * fly.speed;
			const x = Math.round(fly.x + Math.sin(moving * 1.3 + fly.phase) * fly.reach);
			const y = Math.round(fly.y + Math.sin(moving * 0.9 + fly.phase * 2) * fly.reach * 0.6);
			const blink = this.still ? 1 : Math.max(0, Math.sin(t * fly.blink * 2 + fly.phase));

			if (blink <= 0.05) {
				continue;
			}

			g.fillStyle(FIREFLY, 0.25 * blink * this.level);
			g.fillRect(x - 1, y - 1, 3, 3);
			g.fillStyle(FIREFLY, blink * this.level);
			g.fillRect(x, y, 1, 1);
		}
	}
}
