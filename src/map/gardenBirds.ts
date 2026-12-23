import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, type StationRect, type StationState } from './station';

/**
 * Five small blue birds on the grass beside the garden tree (`design/jardim/propostas/2-passarinhos.png`,
 * option 2): brand blue with a white belly and a yellow beak. Each one, on its own clock, stands a while, then
 * pecks the ground or hops a short way to a free spot, turning to face where it goes.
 *
 * The flock is a station used from any side: near it, the birds lighten and the yellow marker bobs above them,
 * and "dar comida" throws a handful of seeds onto the grass. Each bird shows a speech balloon with a heart, hops
 * over to the seeds, and the flock gathers round them pecking until they are eaten, then goes back to wandering.
 * The birds have no collision and are drawn under the avatar. Under reduced motion they do not hop: fed, they
 * appear round the seeds at once. At night they fly up to sleep in the garden tree (`NightTime`'s zzz on the canopy):
 * they fade from the grass with the dark and cannot be fed until the day comes back.
 */
export const BIRD_COUNT = 5;
/** How long the throw lasts; the avatar waits, the birds then gather on their own. */
export const FEEDING_MS = 900;

const TEXTURE = 'garden-bird';
const SEED_TEXTURE = 'garden-seed';
const BALLOON_TEXTURE = 'garden-heart-balloon';
type Pose = 'stand' | 'hop' | 'peck';

/** 12 × 10, facing right. A ink, B body, D wing, L belly, K beak, E eye, F feet. */
const ART: Record<Pose, readonly string[]> = {
	stand: [
		'............',
		'.......AAA..',
		'......ABBBA.',
		'......ABEAKK',
		'..AA..ABBBA.',
		'.ADDAABBBLA.',
		'ADDDDBBBLLA.',
		'.AADDDLLLA..',
		'...AAAAAA...',
		'....F..F....',
	],
	hop: [
		'.......AAA..',
		'......ABBBA.',
		'......ABEAKK',
		'..AA..ABBBA.',
		'.ADDAABBBLA.',
		'ADDDDBBBLLA.',
		'.AADDDLLLA..',
		'...AAAAAA...',
		'....F..F....',
		'............',
	],
	peck: [
		'............',
		'............',
		'..AA........',
		'.ADDAAAAA...',
		'ADDDDBBBBAA.',
		'.AADDBBBBBBA',
		'...ALLLABEAK',
		'....AAAAAAAK',
		'....F..F....',
		'............',
	],
};
/** A speech balloon with a red heart, its tail pointing down at the bird. */
const BALLOON_ART = [
	'.AAAAAAAAA.',
	'AWWWWWWWWWA',
	'AWWRRWRRWWA',
	'AWRRRRRRRWA',
	'AWRHRRRRRWA',
	'AWWRRRRRWWA',
	'AWWWRRRWWWA',
	'AWWWWRWWWWA',
	'.AAAWWWAAA.',
	'....AWA....',
	'.....A.....',
];
const SEED_ART = ['YG', 'GG'];
const PALETTE: Record<string, string> = {
	A: '#0D0E12',
	B: '#0254FF',
	D: '#0B2560',
	L: '#FFFFFF',
	K: '#FAD01D',
	E: '#FFFFFF',
	F: '#E8C223',
	W: '#FFFFFF',
	R: '#E2363A',
	H: '#FF9A9A',
	Y: '#FAD01D',
	G: '#C99410',
};
const POSES: readonly Pose[] = ['stand', 'hop', 'peck'];
/** Near the flock its colours move this far toward white, outline kept, as the station highlight does. */
const LIGHTEN = 0.2;
const INK_LEVEL = 40;

const HOP_MS = 260;
const HOP_HEIGHT = 5;
const HOP_MIN = 8;
const HOP_MAX = 22;
/** Birds keep at least this far apart while wandering, in world pixels. */
const SPACING = 10;
const PECK_MS = 260;
/** Fed, the birds stand this far from the seeds, spread round them. */
const GATHER_RADIUS = 11;
const SEED_COUNT = 6;
/** How long the flock eats before the seeds are gone. */
const EATING_MS = 5200;
/** How long the heart balloons stay up. */
const BALLOON_MS = 3200;
/** The seeds land this far in front of the avatar, toward the flock, and at least this far inside the field. */
const THROW_DISTANCE = 34;
const FOOD_INSET = 10;
/** Birds are drawn this far above or below the avatar's depth, by whether they stand in front of it or behind. */
const DEPTH_STEP = 0.1;

function paint(scene: Phaser.Scene, key: string, art: readonly string[], lighten = 0): void {
	if (scene.textures.exists(key)) {
		return;
	}

	const texture = scene.textures.createCanvas(key, art[0].length, art.length);

	if (!texture) {
		return;
	}

	const context = texture.getContext();
	art.forEach((row, y) => {
		[...row].forEach((cell, x) => {
			const color = PALETTE[cell];

			if (!color) {
				return;
			}

			const rgb = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
			const ink = rgb.every((channel) => channel <= INK_LEVEL);
			const [r, g, b] = ink ? rgb : rgb.map((channel) => Math.round(channel + (255 - channel) * lighten));
			context.fillStyle = `rgb(${r}, ${g}, ${b})`;
			context.fillRect(x, y, 1, 1);
		});
	});
	texture.refresh();
}

function createTextures(scene: Phaser.Scene): void {
	for (const pose of POSES) {
		paint(scene, `${TEXTURE}-${pose}`, ART[pose]);
		paint(scene, `${TEXTURE}-${pose}-lit`, ART[pose], LIGHTEN);
	}

	paint(scene, SEED_TEXTURE, SEED_ART);
	paint(scene, BALLOON_TEXTURE, BALLOON_ART);
}

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Bird = {
	sprite: Phaser.GameObjects.Image;
	x: number;
	y: number;
	pose: Pose;
	timer: Phaser.Time.TimerEvent | null;
	tween: Phaser.Tweens.Tween | null;
	balloon: Phaser.GameObjects.Image | null;
};

type Food = { x: number; y: number; seeds: Phaser.GameObjects.Image[]; until: number };

export class GardenBirds {
	readonly station: Station;
	private readonly birds: Bird[] = [];
	private food: Food | null = null;
	private lit = false;
	/** How visible the birds are: 1 by day, 0 at night, asleep in the tree. */
	private awake = 1;
	private throwing: Phaser.Time.TimerEvent | null = null;
	private removed = false;
	private readonly still = reducedMotion();

	/** `field` is where the birds' feet may go; it is also the station's area. */
	constructor(
		private readonly scene: Phaser.Scene,
		private readonly field: StationRect,
		/** The avatar's depth: birds in front of the avatar are drawn over it, birds behind it under it. */
		private readonly depth: number,
		private readonly avatar: AvatarPresence,
		onChange: (state: StationState) => void,
	) {
		createTextures(scene);

		for (let index = 0; index < BIRD_COUNT; index += 1) {
			const spot = this.freeSpot(null) ?? { x: field.x + field.width / 2, y: field.y + field.height / 2 };
			const sprite = scene.add.image(spot.x, spot.y, this.textureFor('stand'));
			sprite.setOrigin(0.5, 1);
			sprite.setDepth(depth);
			sprite.setFlipX(Math.random() < 0.5);
			const bird: Bird = { sprite, x: spot.x, y: spot.y, pose: 'stand', timer: null, tween: null, balloon: null };
			this.birds.push(bird);

			if (!this.still) {
				this.rest(bird);
			}
		}

		this.station = new Station(avatar, field, () => this.feed(), onChange, 'around');
		scene.events.on('update', this.follow);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/** Near the flock: the birds lighten. */
	setLit(lit: boolean): void {
		if (this.removed || lit === this.lit) {
			return;
		}

		this.lit = lit;

		for (const bird of this.birds) {
			this.setPose(bird, bird.pose);
		}
	}

	/** Where the marker goes: above the middle of the flock, past its highest head. */
	markerSpot(): { x: number; top: number } {
		const x = this.birds.reduce((sum, bird) => sum + bird.sprite.x, 0) / Math.max(1, this.birds.length);
		const top = Math.min(...this.birds.map((bird) => bird.sprite.y)) - ART.stand.length - 2;
		return { x, top };
	}

	/** `awake` false at night: the birds sleep in the tree, so the flock does not count as near. */
	update(rivals: readonly Station[], awake = true): void {
		if (!this.removed) {
			this.station.update(rivals, awake);
		}
	}

	/** How visible the birds are, 1 by day to 0 at night, following the dark as it falls or lifts. */
	setAwake(level: number): void {
		if (this.removed || level === this.awake) {
			return;
		}

		this.awake = level;

		for (const bird of this.birds) {
			bird.sprite.setAlpha(level);
			bird.balloon?.setAlpha(level);
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.scene.events.off('update', this.follow);
		this.station.destroy();
		this.throwing?.remove(false);
		this.clearFood();

		for (const bird of this.birds) {
			this.stop(bird);
			bird.balloon?.destroy();
			bird.sprite.destroy();
		}
	}

	private textureFor(pose: Pose): string {
		return `${TEXTURE}-${pose}${this.lit ? '-lit' : ''}`;
	}

	private setPose(bird: Bird, pose: Pose): void {
		bird.pose = pose;
		bird.sprite.setTexture(this.textureFor(pose));
	}

	/** Each frame: birds sorted against the avatar by their feet, and balloons riding above their birds. */
	private readonly follow = (): void => {
		const avatarY = this.avatar.pose().y;

		for (const bird of this.birds) {
			const front = bird.y > avatarY;
			bird.sprite.setDepth(this.depth + (front ? DEPTH_STEP : -DEPTH_STEP));
			bird.balloon?.setPosition(bird.sprite.x, bird.sprite.y - ART.stand.length - 1);
			bird.balloon?.setDepth(this.depth + DEPTH_STEP * 2);
		}
	};

	private stop(bird: Bird): void {
		bird.timer?.remove(false);
		bird.timer = null;
		bird.tween?.stop();
		bird.tween = null;
	}

	/** The avatar throws a handful of seeds onto the field, on its side; the flock comes to eat. */
	private feed(): void {
		this.station.setBusy(true);
		this.avatar.suspend();
		const pose = this.avatar.pose();
		const { field } = this;
		// Thrown ahead, toward the middle of the flock, so the birds gather where the avatar can see them.
		const flock = this.markerSpot();
		const flockY = this.birds.reduce((sum, bird) => sum + bird.y, 0) / Math.max(1, this.birds.length);
		const dx = flock.x - pose.x;
		const dy = flockY - pose.y;
		const length = Math.hypot(dx, dy) || 1;
		const aimX = pose.x + (dx / length) * THROW_DISTANCE;
		const aimY = pose.y + (dy / length) * THROW_DISTANCE;
		const x = Math.round(Math.min(field.x + field.width - FOOD_INSET, Math.max(field.x + FOOD_INSET, aimX)));
		const y = Math.round(Math.min(field.y + field.height - FOOD_INSET, Math.max(field.y + FOOD_INSET, aimY)));
		this.avatar.face(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
		this.clearFood();
		const food: Food = { x, y, seeds: [], until: this.scene.time.now + FEEDING_MS + EATING_MS };
		this.food = food;

		for (let index = 0; index < SEED_COUNT; index += 1) {
			const angle = (index / SEED_COUNT) * Math.PI * 2 + Math.random() * 0.6;
			const reach = Math.random() * 6;
			const to = { x: Math.round(x + Math.cos(angle) * reach), y: Math.round(y + Math.sin(angle) * reach * 0.6) };
			const from = { x: pose.x, y: pose.y - 20 };
			const seed = this.scene.add.image(this.still ? to.x : from.x, this.still ? to.y : from.y, SEED_TEXTURE);
			seed.setDepth(this.depth - DEPTH_STEP * 2);
			food.seeds.push(seed);

			if (!this.still) {
				this.scene.tweens.addCounter({
					from: 0,
					to: 1,
					duration: 420 + index * 25,
					onUpdate: (tween) => {
						const t = tween.getValue() ?? 0;
						seed.setPosition(
							Math.round(from.x + (to.x - from.x) * t),
							Math.round(from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * 14),
						);
					},
				});
			}
		}

		this.birds.forEach((bird, index) => this.gather(bird, index));
		this.throwing = this.scene.time.delayedCall(FEEDING_MS, () => {
			this.throwing = null;
			this.avatar.resume();
			this.station.setBusy(false);
		});
	}

	private clearFood(): void {
		for (const seed of this.food?.seeds ?? []) {
			seed.destroy();
		}

		this.food = null;
	}

	/** One bird: a heart balloon, then hops to its place round the seeds, then pecks until they are gone. */
	private gather(bird: Bird, index: number): void {
		const food = this.food;

		if (!food) {
			return;
		}

		this.stop(bird);
		this.showBalloon(bird, index);
		const angle = (index / BIRD_COUNT) * Math.PI * 2 + 0.3;
		const place = {
			x: Math.round(food.x + Math.cos(angle) * GATHER_RADIUS),
			y: Math.round(food.y + Math.sin(angle) * GATHER_RADIUS * 0.6),
		};

		if (this.still) {
			this.land(bird, place, food);
			this.eat(bird, food);
			return;
		}

		// A short pause, different for each bird, so they do not all leave at once.
		bird.timer = this.scene.time.delayedCall(150 + index * 120, () => this.hopToward(bird, place, food));
	}

	private hopToward(bird: Bird, place: { x: number; y: number }, food: Food): void {
		if (this.food !== food) {
			return;
		}

		const dx = place.x - bird.x;
		const dy = place.y - bird.y;
		const distance = Math.hypot(dx, dy);

		if (distance < 1) {
			bird.sprite.setFlipX(food.x < bird.x);
			this.eat(bird, food);
			return;
		}

		const step = Math.min(distance, HOP_MAX);
		const target = { x: Math.round(bird.x + (dx / distance) * step), y: Math.round(bird.y + (dy / distance) * step) };
		this.jump(bird, target, () => {
			bird.timer = this.scene.time.delayedCall(60, () => this.hopToward(bird, place, food));
		});
	}

	private land(bird: Bird, place: { x: number; y: number }, food: Food): void {
		bird.x = place.x;
		bird.y = place.y;
		bird.sprite.setPosition(place.x, place.y);
		bird.sprite.setFlipX(food.x < place.x);
	}

	/** Pecks at the seeds until the food runs out, then wanders again. */
	private eat(bird: Bird, food: Food): void {
		if (this.food !== food) {
			return;
		}

		if (this.scene.time.now >= food.until) {
			this.finishFood(food);
			return;
		}

		this.setPose(bird, 'peck');
		bird.timer = this.scene.time.delayedCall(PECK_MS, () => {
			this.setPose(bird, 'stand');
			bird.timer = this.scene.time.delayedCall(PECK_MS + Phaser.Math.Between(0, 240), () => this.eat(bird, food));
		});
	}

	/** The seeds are gone: the flock goes back to wandering, each bird on its own clock. */
	private finishFood(food: Food): void {
		if (this.food !== food) {
			return;
		}

		this.clearFood();

		for (const bird of this.birds) {
			this.stop(bird);
			this.setPose(bird, 'stand');

			if (!this.still) {
				this.rest(bird);
			}
		}
	}

	private showBalloon(bird: Bird, index: number): void {
		bird.balloon?.destroy();
		const balloon = this.scene.add.image(bird.sprite.x, bird.sprite.y - ART.stand.length - 1, BALLOON_TEXTURE);
		balloon.setOrigin(0.5, 1);
		balloon.setDepth(this.depth + DEPTH_STEP * 2);
		bird.balloon = balloon;

		if (!this.still) {
			balloon.setScale(0);
			this.scene.tweens.add({ targets: balloon, scale: 1, duration: 220, delay: index * 90, ease: 'Back.easeOut' });
		}

		this.scene.time.delayedCall(BALLOON_MS + index * 90, () => {
			if (bird.balloon !== balloon) {
				return;
			}

			bird.balloon = null;

			if (this.still) {
				balloon.destroy();
				return;
			}

			this.scene.tweens.add({ targets: balloon, scale: 0, duration: 160, onComplete: () => balloon.destroy() });
		});
	}

	/** Stands a while, then pecks or hops. */
	private rest(bird: Bird): void {
		this.setPose(bird, 'stand');
		bird.timer = this.scene.time.delayedCall(Phaser.Math.Between(700, 2600), () => {
			if (this.removed) {
				return;
			}

			if (Math.random() < 0.4) {
				this.peck(bird, Phaser.Math.Between(1, 3));
			} else {
				this.wander(bird, Phaser.Math.Between(1, 3));
			}
		});
	}

	private peck(bird: Bird, times: number): void {
		this.setPose(bird, 'peck');
		bird.timer = this.scene.time.delayedCall(PECK_MS, () => {
			this.setPose(bird, 'stand');
			bird.timer = this.scene.time.delayedCall(PECK_MS, () => {
				if (times > 1) {
					this.peck(bird, times - 1);
				} else {
					this.rest(bird);
				}
			});
		});
	}

	/** A few hops in a row, each to a free spot nearby. */
	private wander(bird: Bird, times: number): void {
		const target = this.freeSpot(bird);

		if (!target) {
			this.rest(bird);
			return;
		}

		this.jump(bird, target, () => {
			if (times > 1) {
				bird.timer = this.scene.time.delayedCall(120, () => this.wander(bird, times - 1));
			} else {
				this.rest(bird);
			}
		});
	}

	/** One hop: a short arc to `target`, facing it. */
	private jump(bird: Bird, target: { x: number; y: number }, done: () => void): void {
		if (target.x !== bird.x) {
			bird.sprite.setFlipX(target.x < bird.x);
		}

		this.setPose(bird, 'hop');
		const from = { x: bird.x, y: bird.y };
		bird.x = target.x;
		bird.y = target.y;
		bird.tween = this.scene.tweens.addCounter({
			from: 0,
			to: 1,
			duration: HOP_MS,
			onUpdate: (tween) => {
				const t = tween.getValue() ?? 0;
				const x = from.x + (target.x - from.x) * t;
				const y = from.y + (target.y - from.y) * t - Math.sin(Math.PI * t) * HOP_HEIGHT;
				bird.sprite.setPosition(Math.round(x), Math.round(y));
			},
			onComplete: () => {
				bird.tween = null;
				bird.sprite.setPosition(target.x, target.y);
				this.setPose(bird, 'stand');
				done();
			},
		});
	}

	/** A spot in the field away from the other birds: near `bird` when it hops, anywhere when it is placed. */
	private freeSpot(bird: Bird | null): { x: number; y: number } | null {
		const { field } = this;

		for (let attempt = 0; attempt < 12; attempt += 1) {
			let x: number;
			let y: number;

			if (bird) {
				const angle = Math.random() * Math.PI * 2;
				const distance = Phaser.Math.Between(HOP_MIN, HOP_MAX);
				x = bird.x + Math.cos(angle) * distance;
				y = bird.y + Math.sin(angle) * distance * 0.6;
			} else {
				x = field.x + Math.random() * field.width;
				y = field.y + Math.random() * field.height;
			}

			x = Math.round(x);
			y = Math.round(y);
			const inside = x >= field.x && x <= field.x + field.width && y >= field.y && y <= field.y + field.height;
			const apart = this.birds.every((other) => other === bird || Math.hypot(other.x - x, other.y - y) >= SPACING);

			if (inside && apart) {
				return { x, y };
			}
		}

		return null;
	}
}
