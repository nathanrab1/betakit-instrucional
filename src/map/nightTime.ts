import Phaser from 'phaser';
import type { StationRect } from './station';

/**
 * Night on the map, turned on and off by the switch beside the entrance (`DayNightSwitch`): the whole map darkens
 * under a deep blue, but for a soft round light around the avatar, a lantern it carries; over the garden, stars twinkle
 * and fireflies drift around the tree and the flower bed, glowing through the dark. The fountain's water glows blue
 * (option 1 of `design/jardim/propostas/12-noite.png`), a string of party lights in the kit's colours droops across
 * the tree's canopy (option 3), and small z's rise from the canopy, where the birds sleep (option 6, see `GardenBirds`).
 * The dark fades in and out. The items' yellow markers stay above it. Under reduced motion the stars do not twinkle,
 * the fireflies and the lights hold still and no z rises.
 */

/** The dark's colour and how dark it gets, and how long it takes to fall or lift (milliseconds). */
const DARK = 0x0b1030;
const DARKNESS = 0.74;
const FADE_MS = 700;
/**
 * The lantern, in world pixels: full light up to `inner`, then the dark comes back smoothly until it is whole at
 * `outer`, in `SHADES` even steps of one pixel's width each, so the edge reads as a gradient.
 */
const LIGHT = { inner: 30, outer: 72 };
const SHADES = 48;
/** How far the light's centre sits above the avatar's feet. */
const LIGHT_LIFT = 16;
/** How far the dark reaches past the lantern's square on every side, to cover any screen. */
const FAR = 100000;
const STAR_COUNT = 70;
const FIREFLIES_PER_SPOT = 5;
const STAR = 0xfae27a;
const FIREFLY = 0xdfff6b;
/**
 * The fountain's glow, in pixels from its top-left corner (see `GardenFountain`): the basin's water, its halo's steps
 * (radii and opacity) and the jet's column above the spout.
 */
const WATER = { x: 32, y: 44, rx: 15, ry: 3 };
const WATER_GLOW = 0x6ebeff;
const WATER_RING = 0x9fd8ff;
const HALO = [
	{ grow: 12, alpha: 0.1 },
	{ grow: 7, alpha: 0.14 },
	{ grow: 3, alpha: 0.2 },
];
const JET = { x: 32, top: 14, bottom: 42, rx: 5 };
/**
 * The tree's string of lights: three swags across the canopy, in pixels from the tree's top-left corner (from x0 to x1
 * at height y, drooping by `SAG` in the middle), `BULBS_PER_SWAG` bulbs each, in the kit's colours in turn.
 */
const SWAGS = [
	{ x0: 10, x1: 67, y: 45 },
	{ x0: 42, x1: 112, y: 70 },
	{ x0: 17, x1: 92, y: 95 },
];
const SAG = 9;
const BULBS_PER_SWAG = 9;
const BULB_COLORS = [0xfad01d, 0xe2363a, 0x7fc8f8, 0x9b6be0];
/** The z's rising from the canopy: where they start, in pixels from the tree's top-left corner, how high they rise and how long it takes (seconds). */
const SNORES = [
	{ x: 34, y: 34, phase: 0 },
	{ x: 84, y: 24, phase: 1.1 },
	{ x: 60, y: 58, phase: 2.2 },
];
const SNORE_RISE = 16;
const SNORE_SECONDS = 3.3;
const SNORE = 0xdce1ff;
const Z_SMALL = ['####', '..#.', '.#..', '####'];
const Z_LARGE = ['#####', '...#.', '..#..', '.#...', '#####'];

type Star = { x: number; y: number; size: number; phase: number; speed: number };
type Firefly = { x: number; y: number; reach: number; phase: number; speed: number; blink: number };
type Bulb = { x: number; y: number; color: number; phase: number };
/** Where the night's lights go: the fountain's and the tree's top-left corners. */
export type NightLights = { fountain: StationRect | null; tree: StationRect | null };

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Draws the dark around the light at (0, 0), once, into one graphics object that then only moves with the avatar: row
 * by row, each run of the lantern's square in one step of its soft edge, then the dark beyond the square on all four
 * sides. Being one object, its pieces meet without seams at any zoom.
 */
function drawDark(g: Phaser.GameObjects.Graphics): void {
	const { inner, outer } = LIGHT;
	const darkAt = (x: number, y: number) => {
		const t = Phaser.Math.Clamp((Math.hypot(x + 0.5, y + 0.5) - inner) / (outer - inner), 0, 1);
		return Math.round(t * t * (3 - 2 * t) * SHADES) / SHADES;
	};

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
	private readonly bulbs: Bulb[] = [];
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
		private readonly lights: NightLights = { fountain: null, tree: null },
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

		if (lights.tree) {
			const tree = lights.tree;

			for (const swag of SWAGS) {
				for (let i = 0; i < BULBS_PER_SWAG; i += 1) {
					const t = i / (BULBS_PER_SWAG - 1);
					this.bulbs.push({
						x: Math.round(tree.x + swag.x0 + (swag.x1 - swag.x0) * t),
						y: Math.round(tree.y + swag.y + SAG * (1 - (2 * t - 1) ** 2)),
						color: BULB_COLORS[this.bulbs.length % BULB_COLORS.length],
						phase: random.frac() * Math.PI * 2,
					});
				}
			}
		}

		scene.events.once('shutdown', () => this.destroy());
	}

	/** How dark it is now, 0 (day) to 1 (night), as the dark falls or lifts. */
	get darkness(): number {
		return this.level;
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

		this.drawFountain(g);
		this.drawTree(g, t);
	}

	/** The fountain's water glowing blue: a soft halo round the basin, a bright ring of water and the jet's column. */
	private drawFountain(g: Phaser.GameObjects.Graphics): void {
		const fountain = this.lights.fountain;

		if (!fountain) {
			return;
		}

		const x = fountain.x + WATER.x;
		const y = fountain.y + WATER.y;

		for (const step of HALO) {
			g.fillStyle(WATER_GLOW, step.alpha * this.level);
			g.fillEllipse(x, y, (WATER.rx + step.grow) * 2, (WATER.ry + step.grow * 0.6) * 2);
		}

		g.fillStyle(WATER_GLOW, 0.16 * this.level);
		g.fillEllipse(fountain.x + JET.x, fountain.y + (JET.top + JET.bottom) / 2, JET.rx * 2, JET.bottom - JET.top);
		g.lineStyle(1, WATER_RING, 0.9 * this.level);
		g.strokeEllipse(x, y, WATER.rx * 2, WATER.ry * 2);
	}

	/** The string of party lights across the canopy, each bulb glowing and pulsing softly, and the birds' z's rising from it. */
	private drawTree(g: Phaser.GameObjects.Graphics, t: number): void {
		const tree = this.lights.tree;

		if (!tree) {
			return;
		}

		for (const bulb of this.bulbs) {
			const pulse = this.still ? 1 : 0.75 + 0.25 * Math.sin(t * 2.2 + bulb.phase);
			g.fillStyle(bulb.color, 0.22 * pulse * this.level);
			g.fillRect(bulb.x - 2, bulb.y - 1, 5, 3);
			g.fillRect(bulb.x - 1, bulb.y - 2, 3, 5);
			g.fillStyle(bulb.color, pulse * this.level);
			g.fillRect(bulb.x, bulb.y, 1, 1);
		}

		if (this.still) {
			return;
		}

		for (const snore of SNORES) {
			const progress = ((t + snore.phase) % SNORE_SECONDS) / SNORE_SECONDS;
			const alpha = Math.sin(progress * Math.PI) * this.level;
			const art = progress < 0.5 ? Z_SMALL : Z_LARGE;
			const left = Math.round(tree.x + snore.x + progress * 6);
			const top = Math.round(tree.y + snore.y - progress * SNORE_RISE);
			g.fillStyle(SNORE, alpha);
			art.forEach((row, dy) => {
				[...row].forEach((cell, dx) => {
					if (cell === '#') {
						g.fillRect(left + dx, top + dy, 1, 1);
					}
				});
			});
		}
	}
}
