import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { sortedDepth, type SortedItem } from './houseCat';
import type { NavigationGrid, RoutePoint } from './pathfinding';
import { Station, type StationRect, type StationState } from './station';

/**
 * A caramel dog that lives in the garden (`design/jardim/propostas/4-cachorro.png`, option 1, "clássico"): caramel
 * with floppy darker ears, a cream muzzle, chest and belly. It never goes into the house.
 *
 * While the avatar is in the garden the dog follows it loosely: it trots after it when it is left behind, sits by it,
 * and now and then stops to sniff the grass, then runs to catch up. While the avatar is indoors it goes about the
 * garden on its own, sitting and sniffing.
 *
 * The dog is a station used from any side, and its action is "jogar bolinha": the avatar throws a yellow ball across
 * the grass, the dog runs after it, brings it back in its mouth, drops it at the avatar's feet and sits, with a heart.
 * It has no collision and is drawn under the avatar or over it by where its feet are. Under reduced motion it does not
 * walk on its own; the ball is simply brought back.
 */

const TEXTURE = 'garden-dog';
const BALL_TEXTURE = 'garden-dog-ball';
const BALLOON_TEXTURE = 'garden-dog-heart';
type Pose = 'sit' | 'walk1' | 'walk2' | 'sniff';
type Mode = 'sit' | 'sniff' | 'walk' | 'run' | 'fetch' | 'wait' | 'return' | 'present';

/**
 * A ink, F caramel fur, R ear, L cream chest and belly, M cream muzzle. The side poses face right and are flipped
 * for the other side; `sniff` is the walking pose with the head down to the grass. `sit` faces the viewer.
 */
const ART: Record<Pose, readonly string[]> = {
	walk1: [
		'..................AAAAA.....',
		'.A...............AFFFFFA....',
		'AFA.............ARRFFFFFA...',
		'.AFA...........AFRRFFFAFAAA.',
		'.AFA...........AFRRFFFMMMMAA',
		'..AFA.AAAAAAAAAAFRRFFFMMMMAA',
		'...AFAFFFFFFFFFFFRRFFFMMMMMA',
		'....AFFFFFFFFFFFFFLLLFMMMMA.',
		'....AFFFFFFFFFFFFLLLLAAAAA..',
		'....AFFFFFFFFFFFFLLLLA......',
		'....AFFFFFFFFFFFFLLLLA......',
		'....AFFFFFFFFFFFFLLLLA......',
		'....AFFLLLLLLLLLFFFFA.......',
		'.....AFFAFFAAAAFFAFFA.......',
		'.....AFFAFFA..AFFAFFA.......',
		'.....AFFAFFA..AFFAFFA.......',
		'.....AFFAFFA..AFFAFFA.......',
		'......AA.AA....AA.AA........',
	],
	walk2: [
		'..................AAAAA.....',
		'.A...............AFFFFFA....',
		'AFA.............ARRFFFFFA...',
		'.AFA...........AFRRFFFAFAAA.',
		'.AFA...........AFRRFFFMMMMAA',
		'..AFA.AAAAAAAAAAFRRFFFMMMMAA',
		'...AFAFFFFFFFFFFFRRFFFMMMMMA',
		'....AFFFFFFFFFFFFFLLLFMMMMA.',
		'....AFFFFFFFFFFFFLLLLAAAAA..',
		'....AFFFFFFFFFFFFLLLLA......',
		'....AFFFFFFFFFFFFLLLLA......',
		'....AFFFFFFFFFFFFLLLLA......',
		'....AFFLLLLLLLLLFFFFA.......',
		'....AFFAAAFFAAFFAAAFFA......',
		'....AFFA.AFFAAFFA.AFFA......',
		'....AFFA.AFFAAFFA.AFFA......',
		'....AFFA.AFFAAFFA.AFFA......',
		'.....AA...AA..AA...AA.......',
	],
	sniff: [
		'............................',
		'.A..........................',
		'AFA.........................',
		'.AFA..............AAAAA.....',
		'.AFA.............AFFFFFA....',
		'..AFA.AAAAAAAAAAARRFFFFFA...',
		'...AFAFFFFFFFFFFFRRFFFAFAAA.',
		'....AFFFFFFFFFFFFRRFFFMMMMAA',
		'....AFFFFFFFFFFFFRRLLFMMMMAA',
		'....AFFFFFFFFFFFFRRLLFMMMMMA',
		'....AFFFFFFFFFFFFLLLLFMMMMA.',
		'....AFFFFFFFFFFFFLLLLAAAAA..',
		'....AFFLLLLLLLLLFFFFA.......',
		'.....AFFAFFAAAAFFAFFA.......',
		'.....AFFAFFA..AFFAFFA.......',
		'.....AFFAFFA..AFFAFFA.......',
		'.....AFFAFFA..AFFAFFA.......',
		'......AA.AA....AA.AA........',
	],
	sit: [
		'.....AAAAAAAAAA.......',
		'..AAAFFFFFFFFFFAAA....',
		'.ARRRFFFFFFFFFFRRRA...',
		'.ARRRFFFFFFFFFFRRRA...',
		'.ARRRFFAFFFFAFFRRRA...',
		'.ARRRFFAFFFFAFFRRRA...',
		'.ARRRFFMMMMMMFFRRRA...',
		'.ARRRFFMMAAMMFFRRRA...',
		'..AAFFFMMAAMMFFFAA....',
		'...AFFFFMMMMFFFFA.....',
		'...AFFFFFFFFFFFFA.....',
		'...AFFFLLLLLLFFFA.....',
		'...AFFFLLLLLLFFFA.....',
		'...AFFFLLLLLLFFFA.....',
		'.AAAFFFLLLLLLFFFAAA...',
		'AFFFFFFFLLLLFFFFFFFA..',
		'AFFFFFFFLLLLFFFFFFFA..',
		'AFFFFFFFLLLLFFFFFFFA.A',
		'AFFFFFFFLLLLFFFFFFFAAF',
		'AFFFFFFFFFFFFFFFFFFFFA',
		'AFFFFFFFFFFFFFFFFFFAA.',
		'.AAAAAAAAAAAAAAAAAA...',
	],
};
/** A yellow ball with a white shine. */
const BALL_ART = ['.AAA.', 'AWYYA', 'AYYYA', 'AYYYA', '.AAA.'];
/** A speech balloon with a red heart, as the cat's. */
const BALLOON_ART = [
	'.AAAAAAAAA.',
	'AWWWWWWWWWA',
	'AWWXXWXXWWA',
	'AWXXXXXXXWA',
	'AWXHXXXXXWA',
	'AWWXXXXXWWA',
	'AWWWXXXWWWA',
	'AWWWWXWWWWA',
	'.AAAWWWAAA.',
	'....AWA....',
	'.....A.....',
];
const PALETTE: Record<string, string> = {
	A: '#0D0E12',
	F: '#D8893A',
	R: '#B06425',
	L: '#F3D5A4',
	M: '#F3D5A4',
	W: '#FFFFFF',
	Y: '#FCD21E',
	H: '#FF9A9A',
	X: '#E2363A',
};
const POSES: readonly Pose[] = ['sit', 'walk1', 'walk2', 'sniff'];
/** Near the dog its colours move this far toward white, outline kept, as the station highlight does. */
const LIGHTEN = 0.2;
const INK_LEVEL = 40;

/** Speeds in world pixels per second, and how far the dog goes between two walking frames. */
const WALK_SPEED = 44;
const RUN_SPEED = 120;
const FETCH_SPEED = 140;
const WALK_STRIDE = 6;
const RUN_STRIDE = 8;
const RUN_BOB = 1;
/** Following: past this distance from the avatar it sets off after it, and past `RUN_AFTER` it runs. */
const FOLLOW_FAR = 72;
const RUN_AFTER = 120;
/** It stops this far beside the avatar, and picks a new spot when the avatar has gone this far from the old one. */
const FOLLOW_GAP = 30;
const RETARGET = 28;
const RETARGET_MS = 400;
/** How long it sits and sniffs, in milliseconds, and how often it stops to sniff. */
const SIT_MS: readonly [number, number] = [2500, 6000];
const SNIFF_MS: readonly [number, number] = [1400, 3000];
const SNIFF_CHANCE = 0.35;
/** A route is checked to stay in the garden at points this far apart. */
const ROUTE_CHECK = 6;
/** Going about alone, it picks spots this far from the zone's edges. */
const ZONE_INSET = 24;
/** The throw: how far, how long the ball flies, how high it arcs, and its two bounces. */
const THROW_DISTANCE = 104;
const THROW_MS = 650;
const THROW_HEIGHT = 30;
const BOUNCES: readonly [number, number][] = [
	[10, 220],
	[4, 160],
];
/** Where the ball leaves the avatar's hand, above its feet. */
const HAND_HEIGHT = 16;
/** Where the ball's bottom sits in the dog's mouth, from its feet when facing right. */
const MOUTH = { x: 11, y: 9 };
/** It brings the ball back to this far beside the avatar's feet. */
const DROP_GAP = 22;
/** The dropped ball lies this far beside the sitting dog's middle, clear of its body. */
const DROPPED_BALL = 13;
/** After it drops the ball: the heart's time, and how long the ball stays on the grass. */
const BALLOON_MS = 2200;
const BALL_LEFT_MS = 1600;
/** The station's area round the dog's feet. */
const AREA_WIDTH = 26;
const AREA_HEIGHT = 16;
/** The dog is drawn this far above or below the avatar's depth, by whether it stands in front of it or behind. */
const DEPTH_STEP = 0.1;

/** A place off the map, so the shared highlight finds no tiles to lighten: the dog lightens itself. */
export const DOG_HIGHLIGHT_RECT: StationRect = { x: -96, y: -96, width: 16, height: 16 };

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

	paint(scene, BALL_TEXTURE, BALL_ART);
	paint(scene, BALLOON_TEXTURE, BALLOON_ART);
}

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function between([low, high]: readonly [number, number]): number {
	return Phaser.Math.Between(low, high);
}

export class GardenDog {
	readonly station: Station;
	private readonly sprite: Phaser.GameObjects.Image;
	private readonly area: StationRect;
	private x: number;
	private y: number;
	private pose: Pose = 'sit';
	private mode: Mode = 'sit';
	private facing: 'left' | 'right' = 'right';
	private route: RoutePoint[] = [];
	/** Where the route goes, to know when the avatar has moved away from it. */
	private goal: RoutePoint | null = null;
	private stride = 0;
	private timer: Phaser.Time.TimerEvent | null = null;
	private retargetAt = 0;
	private ball: Phaser.GameObjects.Image | null = null;
	/** Where the thrown ball lands, and whether it has come to rest there. */
	private ballSpot: RoutePoint | null = null;
	private ballDown = false;
	private carrying = false;
	private balloon: Phaser.GameObjects.Image | null = null;
	private lit = false;
	private removed = false;
	private readonly still = reducedMotion();

	constructor(
		private readonly scene: Phaser.Scene,
		/** The garden's rectangles: the dog stays inside them. */
		private readonly zones: readonly StationRect[],
		/** Whether a point is inside a room of the house: the garden's east strip overlaps the Criatividade room. */
		private readonly indoors: (x: number, y: number) => boolean,
		private readonly navigation: NavigationGrid,
		/** The avatar's depth: the dog in front of the avatar is drawn over it, behind it under it. */
		private readonly depth: number,
		private readonly avatar: AvatarPresence,
		onChange: (state: StationState) => void,
		start: RoutePoint,
	) {
		createTextures(scene);
		this.x = start.x;
		this.y = start.y;
		this.sprite = scene.add.image(start.x, start.y, this.textureFor('sit'));
		this.sprite.setOrigin(0.5, 1);
		this.sprite.setDepth(depth);
		this.area = { x: 0, y: 0, width: AREA_WIDTH, height: AREA_HEIGHT };
		this.placeArea();
		this.station = new Station(avatar, this.area, () => this.throwBall(), onChange, 'around');
		this.sit(between(SIT_MS));
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/** Near the dog: it lightens. */
	setLit(lit: boolean): void {
		if (this.removed || lit === this.lit) {
			return;
		}

		this.lit = lit;
		this.setPose(this.pose);
	}

	/** Where the marker goes: above the dog's head. */
	markerSpot(): { x: number; top: number } {
		const headX = this.pose === 'sit' ? 0 : this.facing === 'right' ? 6 : -6;
		// Over the heart balloon while it shows.
		const top = this.balloon ? this.balloon.y - this.balloon.height : this.sprite.y - ART[this.pose].length - 1;
		return { x: this.balloon ? this.balloon.x : this.sprite.x + headX, top };
	}

	/**
	 * `delta` moves a walking or running dog. `others` are the garden's other stations: where any of them reaches the
	 * avatar, the dog does not answer. `items` is the furniture sorted against the avatar, which hides the dog too.
	 */
	update(delta: number, others: readonly Station[], items: readonly SortedItem[] = []): void {
		if (this.removed) {
			return;
		}

		const fetching = this.mode === 'fetch' || this.mode === 'wait' || this.mode === 'return' || this.mode === 'present';
		const outside = this.inGarden(this.avatar.pose().x, this.avatar.pose().y);

		if (!fetching && !this.still && outside) {
			this.follow();
		}

		if (this.mode === 'walk' || this.mode === 'run' || this.mode === 'fetch' || this.mode === 'return') {
			this.move(delta);
		}

		if (this.carrying && this.ball) {
			const side = this.facing === 'right' ? 1 : -1;
			this.ball.setPosition(this.sprite.x + MOUTH.x * side, this.sprite.y - MOUTH.y);
		}

		const front = this.y > this.avatar.pose().y;
		const { depth } = sortedDepth(this.depth + (front ? DEPTH_STEP : -DEPTH_STEP), this.sprite, this.y, items);
		this.sprite.setDepth(depth);

		if (this.ball) {
			// In the mouth it is over the dog; on the grass it is sorted like the dog; in the air over everything.
			const flying = !this.carrying && !this.ballDown;
			const ballFront = this.ball.y > this.avatar.pose().y;
			this.ball.setDepth(
				this.carrying ? depth + 0.001 : flying ? this.depth + DEPTH_STEP * 2 : this.depth + (ballFront ? DEPTH_STEP : -DEPTH_STEP) + 0.01,
			);
		}

		this.balloon?.setPosition(this.sprite.x, this.sprite.y - ART[this.pose].length - 1);
		this.placeArea();
		this.station.update([], outside && !others.some((station) => station.reaches()));
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.stopClock();
		this.scene.tweens.killTweensOf(this.sprite);

		if (this.ball) {
			this.scene.tweens.killTweensOf(this.ball);
			this.ball.destroy();
		}

		this.balloon?.destroy();
		this.sprite.destroy();
	}

	private textureFor(pose: Pose): string {
		return `${TEXTURE}-${pose}${this.lit ? '-lit' : ''}`;
	}

	private setPose(pose: Pose): void {
		this.pose = pose;
		this.sprite.setTexture(this.textureFor(pose));
		this.sprite.setFlipX(pose !== 'sit' && this.facing === 'left');
	}

	private placeArea(): void {
		this.area.x = Math.round(this.x - AREA_WIDTH / 2);
		this.area.y = Math.round(this.y - AREA_HEIGHT);
	}

	private stopClock(): void {
		this.timer?.remove(false);
		this.timer = null;
	}

	/** Sits facing the viewer for `ms`, then goes about the garden (when the avatar is not there to follow). */
	private sit(ms: number): void {
		this.stopClock();
		this.mode = 'sit';
		this.route = [];
		this.goal = null;
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
		this.setPose('sit');
		this.timer = this.scene.time.delayedCall(ms, () => this.idleNext());
	}

	/** Head down to the grass for a while. */
	private sniff(): void {
		this.stopClock();
		this.mode = 'sniff';
		this.route = [];
		this.goal = null;
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
		this.setPose('sniff');
		this.timer = this.scene.time.delayedCall(between(SNIFF_MS), () => this.idleNext());
	}

	/** After sitting or sniffing: alone, it walks somewhere in the garden; with the avatar near, `follow` decides. */
	private idleNext(): void {
		this.timer = null;

		if (this.still) {
			this.sit(between(SIT_MS));
			return;
		}

		const { x, y } = this.avatar.pose();

		if (this.inGarden(x, y)) {
			// Following: sit on until the avatar goes off; `follow` sets it going.
			if (this.mode === 'sniff') {
				this.sit(between(SIT_MS));
			}

			return;
		}

		const spot = this.spotInGarden();

		if (!spot || !this.go(spot, false)) {
			this.sit(between(SIT_MS));
		}
	}

	/** Following the avatar in the garden: sets off after it when left behind, and keeps the route on it. */
	private follow(): void {
		const pose = this.avatar.pose();
		const distance = Math.hypot(pose.x - this.x, pose.y - this.y);

		if (this.mode === 'sit' && distance > FOLLOW_FAR) {
			this.goNear(pose, distance > RUN_AFTER);
			return;
		}

		// Sniffing, it lets the avatar go; when done it runs to catch up.
		if (this.mode === 'sniff') {
			return;
		}

		if ((this.mode === 'walk' || this.mode === 'run') && this.goal && this.scene.time.now >= this.retargetAt) {
			this.retargetAt = this.scene.time.now + RETARGET_MS;
			const target = this.followSpot(pose);

			if (target && Math.hypot(target.x - this.goal.x, target.y - this.goal.y) > RETARGET) {
				this.go(target, this.mode === 'run' || distance > RUN_AFTER);
			}
		}
	}

	private goNear(pose: { x: number; y: number }, running: boolean): void {
		const target = this.followSpot(pose);

		if (!target || !this.go(target, running)) {
			this.sit(between(SIT_MS));
		}
	}

	/** A free spot in the garden beside the avatar, on the dog's side, a little behind its feet. */
	private followSpot(pose: { x: number; y: number }): RoutePoint | null {
		const side = this.x < pose.x ? -1 : 1;
		const candidates = [
			{ x: pose.x + side * FOLLOW_GAP, y: pose.y + 2 },
			{ x: pose.x - side * FOLLOW_GAP, y: pose.y + 2 },
			{ x: pose.x, y: pose.y + FOLLOW_GAP / 1.5 },
			{ x: pose.x, y: pose.y - FOLLOW_GAP / 1.5 },
		];
		return candidates.find((point) => this.free(point)) ?? null;
	}

	/** Sets off along a route to `to`; false when there is none. */
	private go(to: RoutePoint, running: boolean, mode?: Mode): boolean {
		const route = this.routeOutside(to);

		if (!route) {
			return false;
		}

		this.stopClock();
		this.route = route;
		this.goal = { x: to.x, y: to.y };
		this.mode = mode ?? (running ? 'run' : 'walk');
		this.stride = 0;
		this.setPose('walk1');
		return true;
	}

	private move(delta: number): void {
		const running = this.mode !== 'walk';
		const speed = this.mode === 'walk' ? WALK_SPEED : this.mode === 'run' ? RUN_SPEED : FETCH_SPEED;
		let budget = (speed * delta) / 1000;

		while (budget > 0 && this.route.length > 0) {
			const target = this.route[0];
			const dx = target.x - this.x;
			const dy = target.y - this.y;
			const distance = Math.hypot(dx, dy);

			if (Math.abs(dx) > 0.5) {
				this.facing = dx < 0 ? 'left' : 'right';
			}

			if (distance <= budget) {
				this.x = target.x;
				this.y = target.y;
				budget -= distance;
				this.stride += distance;
				this.route.shift();
				continue;
			}

			this.x += (dx / distance) * budget;
			this.y += (dy / distance) * budget;
			this.stride += budget;
			budget = 0;
		}

		const step = Math.floor(this.stride / (running ? RUN_STRIDE : WALK_STRIDE)) % 2;
		this.setPose(step === 0 ? 'walk1' : 'walk2');
		const bob = running && step === 1 ? RUN_BOB : 0;
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y) - bob);

		if (this.route.length === 0) {
			this.arrive();
		}
	}

	private arrive(): void {
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
		this.goal = null;

		if (this.mode === 'fetch') {
			this.mode = 'wait';
			this.setPose('walk1');
			this.pickUpWhenDown();
			return;
		}

		if (this.mode === 'return') {
			this.present();
			return;
		}

		// Following, it faces the avatar as it stops.
		const pose = this.avatar.pose();

		if (this.inGarden(pose.x, pose.y) && Math.abs(pose.x - this.x) > 0.5) {
			this.facing = pose.x < this.x ? 'left' : 'right';
		}

		if (Math.random() < SNIFF_CHANCE) {
			this.sniff();
		} else {
			this.sit(between(SIT_MS));
		}
	}

	/** "jogar bolinha": the avatar throws the ball onto the grass; the dog runs for it and brings it back. */
	private throwBall(): void {
		const pose = this.avatar.pose();
		const landing = this.landingSpot(pose);

		if (!landing) {
			return;
		}

		this.station.setBusy(true);
		this.avatar.suspend();
		this.stopClock();
		this.balloon?.destroy();
		this.balloon = null;
		const dx = landing.x - pose.x;
		const dy = landing.y - pose.y;
		this.avatar.face(Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');

		if (this.ball) {
			this.scene.tweens.killTweensOf(this.ball);
			this.ball.destroy();
		}

		this.carrying = false;
		this.ballSpot = landing;

		if (this.still) {
			// Under reduced motion the ball is simply brought back.
			this.ball = this.scene.add.image(landing.x, landing.y, BALL_TEXTURE).setOrigin(0.5, 1);
			this.ballDown = true;
			this.carrying = true;
			const drop = this.dropSpot(pose);
			this.x = drop.x;
			this.y = drop.y;
			this.present();
			return;
		}

		const from = { x: pose.x + (dx < 0 ? -6 : 6), y: pose.y - HAND_HEIGHT };
		const ball = this.scene.add.image(from.x, from.y, BALL_TEXTURE).setOrigin(0.5, 1);
		this.ball = ball;
		this.ballDown = false;
		const flight = { t: 0 };
		this.scene.tweens.add({
			targets: flight,
			t: 1,
			duration: THROW_MS,
			onUpdate: () => {
				const { t } = flight;
				const x = from.x + (landing.x - from.x) * t;
				const y = from.y + (landing.y - from.y) * t - Math.sin(Math.PI * t) * THROW_HEIGHT;
				ball.setPosition(Math.round(x), Math.round(y));
			},
			onComplete: () => this.bounce(ball, landing, 0),
		});

		// The dog is off at once, a moment after the ball leaves the hand.
		this.scene.time.delayedCall(150, () => {
			if (this.removed || this.ballSpot !== landing) {
				return;
			}

			// It stops with its mouth at the ball, not over it.
			const side = landing.x < this.x ? 1 : -1;
			const stop = { x: landing.x + side * MOUTH.x, y: landing.y };

			if (!this.go(this.free(stop) ? stop : landing, true, 'fetch')) {
				this.x = landing.x;
				this.y = landing.y;
				this.mode = 'wait';
				this.pickUpWhenDown();
			}
		});
	}

	private bounce(ball: Phaser.GameObjects.Image, spot: RoutePoint, index: number): void {
		const hop = BOUNCES[index];

		if (!hop || this.carrying) {
			this.ballDown = true;
			ball.setPosition(spot.x, spot.y);
			this.pickUpWhenDown();
			return;
		}

		const [height, duration] = hop;
		const arc = { t: 0 };
		this.scene.tweens.add({
			targets: arc,
			t: 1,
			duration,
			onUpdate: () => {
				if (!this.carrying) {
					ball.setPosition(spot.x, Math.round(spot.y - Math.sin(Math.PI * arc.t) * height));
				}
			},
			onComplete: () => this.bounce(ball, spot, index + 1),
		});
	}

	/** Waiting by the ball: once it is down, the dog takes it in its mouth and runs back to the avatar. */
	private pickUpWhenDown(): void {
		if (this.mode !== 'wait' || !this.ballDown || this.carrying) {
			return;
		}

		this.carrying = true;
		const drop = this.dropSpot(this.avatar.pose());

		if (!this.go(drop, true, 'return')) {
			this.x = drop.x;
			this.y = drop.y;
			this.present();
		}
	}

	/** Beside the avatar, the dog drops the ball at its feet and sits, with a heart; the avatar can walk again. */
	private present(): void {
		this.stopClock();
		this.mode = 'present';
		this.route = [];
		this.goal = null;
		this.carrying = false;
		const pose = this.avatar.pose();
		this.facing = pose.x < this.x ? 'left' : 'right';
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
		this.setPose('sit');
		const ball = this.ball;

		if (ball) {
			const side = this.facing === 'right' ? 1 : -1;
			// Beside the sitting dog, toward the avatar.
			ball.setPosition(Math.round(this.x + side * DROPPED_BALL), Math.round(this.y) + 2);
			this.ballDown = true;
			this.scene.time.delayedCall(BALL_LEFT_MS, () => {
				if (this.ball === ball) {
					this.ball = null;
					ball.destroy();
				}
			});
		}

		this.showBalloon();
		this.avatar.face(this.facing === 'left' ? 'right' : 'left');
		this.avatar.resume();
		this.station.setBusy(false);
		this.ballSpot = null;
		this.timer = this.scene.time.delayedCall(between(SIT_MS), () => {
			this.mode = 'sit';
			this.idleNext();
		});
		// Following picks up from here.
		this.mode = 'sit';
	}

	private showBalloon(): void {
		this.balloon?.destroy();
		const balloon = this.scene.add.image(this.sprite.x, this.sprite.y - ART[this.pose].length - 1, BALLOON_TEXTURE);
		balloon.setOrigin(0.5, 1);
		balloon.setDepth(this.depth + DEPTH_STEP * 2);
		this.balloon = balloon;

		if (!this.still) {
			balloon.setScale(0);
			this.scene.tweens.add({ targets: balloon, scale: 1, duration: 220, ease: 'Back.easeOut' });
		}

		this.scene.time.delayedCall(BALLOON_MS, () => {
			if (this.balloon !== balloon) {
				return;
			}

			this.balloon = null;

			if (this.still) {
				balloon.destroy();
				return;
			}

			this.scene.tweens.add({ targets: balloon, scale: 0, duration: 160, onComplete: () => balloon.destroy() });
		});
	}

	/** Where the ball lands: across the grass from the avatar, away from the dog first, on a free spot the dog can reach. */
	private landingSpot(pose: { x: number; y: number }): RoutePoint | null {
		const away = this.x < pose.x ? 1 : -1;
		const directions = [
			[away, 0],
			[-away, 0],
			[away * 0.7, 0.7],
			[-away * 0.7, 0.7],
			[0, 1],
			[away * 0.7, -0.7],
			[-away * 0.7, -0.7],
			[0, -1],
		];

		for (const scale of [1, 0.7, 0.45]) {
			for (const [dx, dy] of directions) {
				const point = { x: Math.round(pose.x + dx * THROW_DISTANCE * scale), y: Math.round(pose.y + dy * THROW_DISTANCE * scale) };

				if (this.free(point) && this.routeOutside(point) !== null) {
					return point;
				}
			}
		}

		return null;
	}

	/** Where the dog brings the ball: beside the avatar's feet, on the side it comes from. */
	private dropSpot(pose: { x: number; y: number }): RoutePoint {
		const side = (this.ballSpot?.x ?? this.x) < pose.x ? -1 : 1;
		const candidates = [
			{ x: pose.x + side * DROP_GAP, y: pose.y + 1 },
			{ x: pose.x - side * DROP_GAP, y: pose.y + 1 },
			{ x: pose.x, y: pose.y + DROP_GAP / 1.5 },
		];
		return candidates.find((point) => this.free(point)) ?? { x: pose.x, y: pose.y + 2 };
	}

	private inGarden(x: number, y: number): boolean {
		return (
			!this.indoors(x, y) &&
			this.zones.some((zone) => x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height)
		);
	}

	/** A route to `to` that stays in the garden all the way (never a shortcut through the house), or null. */
	private routeOutside(to: RoutePoint): RoutePoint[] | null {
		const route = this.navigation.findRoute(this.x, this.y, to.x, to.y);

		if (!route.ok || route.waypoints.length === 0) {
			return null;
		}

		const points = route.waypoints.map((point) => ({ x: point.x, y: point.y }));
		let from: RoutePoint = { x: this.x, y: this.y };

		for (const point of points) {
			const steps = Math.ceil(Math.hypot(point.x - from.x, point.y - from.y) / ROUTE_CHECK);

			for (let step = 1; step <= steps; step += 1) {
				const t = step / steps;

				if (!this.inGarden(from.x + (point.x - from.x) * t, from.y + (point.y - from.y) * t)) {
					return null;
				}
			}

			from = point;
		}

		return points;
	}

	private free(point: RoutePoint): boolean {
		return this.inGarden(point.x, point.y) && !this.navigation.blocked(point.x, point.y);
	}

	/** A free spot somewhere in the garden, away from its edges. */
	private spotInGarden(): RoutePoint | null {
		for (let attempt = 0; attempt < 20; attempt += 1) {
			const zone = this.zones[Phaser.Math.Between(0, this.zones.length - 1)];
			const x = Math.round(zone.x + ZONE_INSET + Math.random() * Math.max(0, zone.width - ZONE_INSET * 2));
			const y = Math.round(zone.y + ZONE_INSET + Math.random() * Math.max(0, zone.height - ZONE_INSET * 2));

			if (this.free({ x, y }) && this.routeOutside({ x, y }) !== null) {
				return { x, y };
			}
		}

		return null;
	}
}
