import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import type { NavigationGrid, RoutePoint } from './pathfinding';
import type { IndoorRoom } from './rooms';
import { Station, type StationRect, type StationState } from './station';

/**
 * A calico cat that lives in the house (`design/gato/propostas/1-gatinho.png`, option 5): white with orange
 * and black patches. It goes about on its own, room to room: it sleeps curled up, sits a while, walks
 * somewhere, and now and then runs off to another room. Its routes come from the avatar's navigation grid,
 * so it goes round furniture and through doors, never out to the garden.
 *
 * The cat is a station used from any side, and petting it is its only action: near it, the cat lightens and the
 * yellow marker bobs above its head. "fazer carinho" kneels the avatar on one knee, its hand held out
 * (`design/gato/propostas/2-carinho-agachado.png`, option 2); the cat comes to stand under the hand, facing the
 * avatar, the hand strokes it and a heart balloon shows; then the avatar gets up and the cat sits a while before
 * going on. It has no collision and is drawn under the avatar or over it by
 * where its feet are. Under reduced motion it does not walk: it sleeps and sits where it is.
 *
 * A cardboard box stands in the Papelão room (`cat_box`, drawn like the room's painting). While the avatar is
 * in that room, the cat goes to the box, hops in and stays there, only its head showing above the box's front rim;
 * when the avatar leaves the room it hops out and goes about again. It can be petted in the box: it hops out to
 * the hand, and after petting, if the avatar is still in the room, it goes back in. Under reduced motion it is in
 * the box at once, without walking or hopping.
 */

/** How long the hand strokes the cat once it has come; the avatar then gets up. */
export const PETTING_MS = 2600;

const TEXTURE = 'house-cat';
const BALLOON_TEXTURE = 'house-cat-heart';
const SNORE_TEXTURE = 'house-cat-z';
type Pose = 'sit' | 'walk1' | 'walk2' | 'sleep' | 'box';
type Mode = 'sleep' | 'sit' | 'walk' | 'run' | 'come' | 'petted' | 'toBox' | 'hop' | 'boxed';

/** The cardboard box the cat gets into: its tile on the map and the room it stands in. */
export type CatBox = { tile: StationRect; room: IndoorRoom };

/**
 * The box tile's front rim, the ink line from its left corner down to its front corner and up to its right
 * corner: the row of the rim in each column from `BOX_RIM_LEFT` on, as `design/papelao/caixa.py` prints it.
 * In the box, the cat's head is drawn only above this line, so it seems to rise out of the box.
 */
const BOX_RIM_LEFT = 3;
const BOX_RIM = [15, 16, 16, 17, 17, 18, 18, 19, 19, 20, 20, 21, 21, 20, 20, 19, 19, 18, 18, 17, 17, 16, 16, 15, 15];
/** Where the head stands in the box tile: the sitting art's top-left corner, and the rows of it that are used. */
const BOX_HEAD_X = 7;
const BOX_HEAD_TOP = 8;
const BOX_HEAD_ROWS = 11;
/** How high the cat arcs as it hops into or out of the box, and how long the hop takes. */
const HOP_HEIGHT = 10;
const HOP_MS = 360;
/** The cat waits for the hop this far in front of the box's bottom edge. */
const BOX_FRONT_GAP = 6;

/**
 * A ink, C white fur, O orange patch, B black patch, E eye, N nose and inner ear. `walk` and `sleep` face
 * right and left respectively and are flipped for the other side; `sit` faces the viewer.
 */
const POSE_ART: Record<Exclude<Pose, 'box'>, readonly string[]> = {
	sit: [
		'...A........A.....',
		'..AOA......ABA....',
		'..AOOAAAAAABBA....',
		'.AOOOOCCCCBBBBA...',
		'.AOOOOCCCCBBBBA...',
		'.ACCCECCCCECCCA...',
		'.ACCCECCCCECCCA...',
		'.ACCCCCNNCCCCCA...',
		'..ACCCCAACCCCA....',
		'...AACCCCCCAA.....',
		'...ACCCCCCCCA..AA.',
		'..ACCCCCCCOOOA.AOA',
		'..ABBCCCCCOOOA.AOA',
		'.ABBBCCCCCOOOOAAOA',
		'.ABBBACCCCACCCAOA.',
		'.ABBBACCCCACCCCA..',
		'..AAAAAAAAAAAAA...',
	],
	walk1: [
		'.A..............A..A..',
		'ABA............AOAABA.',
		'ABA...........AOOOBBBA',
		'.ABA..........AOOCCECA',
		'..ABA.........ACCCCCCN',
		'..ABAAAAAAAAAAACCCCAA.',
		'..ABBBBCCCOOOOCCCCA...',
		'..ABBBCCCOOOOOCCCCA...',
		'..ABBCCCCCOOOCCCCCA...',
		'...ACAACAAAAACAACA....',
		'...ACAACA...ACAACA....',
		'...ACAACA...ACAACA....',
		'...AAAAAA...AAAAAA....',
	],
	walk2: [
		'.A..............A..A..',
		'ABA............AOAABA.',
		'ABA...........AOOOBBBA',
		'.ABA..........AOOCCECA',
		'..ABA.........ACCCCCCN',
		'..ABAAAAAAAAAAACCCCAA.',
		'..ABBBBCCCOOOOCCCCA...',
		'..ABBBCCCOOOOOCCCCA...',
		'..ABBCCCCCOOOCCCCCA...',
		'...ACAACAAAAACAACA....',
		'...ACAACA...ACAACA....',
		'..ACA..ACA.ACA..ACA...',
		'..AAA..AAA.AAA..AAA...',
	],
	sleep: [
		'..A...A............',
		'.AOA.ABA...........',
		'.AOOABBAAAAAAAAA...',
		'AOOOBBBBBBBOOOOOA..',
		'ACAACAACCCOOOOOOA..',
		'ACCCNCCCCCCOOOOOA..',
		'ACCCCCCCCCCCCOOOOA.',
		'.ACCCCCCCCCCCCCBBA.',
		'ABBBBBBBBBBBBBBAA..',
		'.AAAAAAAAAAAAAA....',
	],
};
/**
 * In the box: the sitting cat's head (its tail tip left out), placed in the 32 × 32 box tile and cut at the
 * box's front rim.
 */
function boxArt(): string[] {
	const head = POSE_ART.sit.slice(0, BOX_HEAD_ROWS).map((row, index) => (index === BOX_HEAD_ROWS - 1 ? row.slice(0, 13) : row));

	return Array.from({ length: 32 }, (_, y) =>
		Array.from({ length: 32 }, (_, x) => {
			const cell = head[y - BOX_HEAD_TOP]?.[x - BOX_HEAD_X] ?? '.';
			const rim = BOX_RIM[x - BOX_RIM_LEFT];
			return rim !== undefined && y < rim ? cell : '.';
		}).join(''),
	);
}

const ART: Record<Pose, readonly string[]> = { ...POSE_ART, box: boxArt() };

/** A speech balloon with a red heart, its tail pointing down at the cat. */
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
/** A small "z" that floats up from the sleeping cat. */
const SNORE_ART = ['AAAA', '..A.', '.A..', 'AAAA'];
const PALETTE: Record<string, string> = {
	A: '#0D0E12',
	C: '#FFFFFF',
	O: '#F29422',
	B: '#2E2F38',
	E: '#0D0E12',
	N: '#F4A3B4',
	W: '#FFFFFF',
	R: '#E2363A',
	H: '#FF9A9A',
};
const POSES: readonly Pose[] = ['sit', 'walk1', 'walk2', 'sleep', 'box'];
/** Near the cat its colours move this far toward white, outline kept, as the station highlight does. */
const LIGHTEN = 0.2;
const INK_LEVEL = 40;

/** Speeds in world pixels per second, and how far the cat goes between two walking frames. */
const WALK_SPEED = 26;
const RUN_SPEED = 96;
const WALK_STRIDE = 5;
const RUN_STRIDE = 7;
/** Called to be petted, the cat trots this fast to the avatar's hand. */
const COME_SPEED = 60;
/**
 * Where the cat stands to be petted: this far beside the kneeling avatar's feet, toward its hand, and 1 px
 * behind it, so the hand is drawn over the cat's back (the avatar's petting frames hold the hand 9–12 px out).
 */
const HAND_REACH = 14;
/** A running cat bobs this high, once per stride. */
const RUN_BOB = 1;
/** How long it sleeps and sits, in milliseconds. */
const SLEEP_MS: readonly [number, number] = [9000, 20000];
const SIT_MS: readonly [number, number] = [2000, 5500];
/** After petting it stays sitting this long before going on. */
const PETTED_MS = 4500;
const BALLOON_MS = 2600;
const SNORE_EVERY_MS = 1500;
/** On arrival, the share of times it lies down to sleep instead of sitting. */
const SLEEP_CHANCE = 0.35;
/** When it sets off, the share of times it runs, and the share of walks that go to another room. */
const RUN_CHANCE = 0.18;
const OTHER_ROOM_CHANCE = 0.4;
/** Destinations keep this far from a room's walls, and the top margin leaves room for the cat's height. */
const ROOM_INSET_X = 16;
const ROOM_INSET_TOP = 22;
const ROOM_INSET_BOTTOM = 8;
/** The station's area round the cat's feet: wide enough to tap the cat, and the reach ring is measured from it. */
const AREA_WIDTH = 20;
const AREA_HEIGHT = 14;
/** The cat is drawn this far above or below the avatar's depth, by whether it stands in front of it or behind. */
const DEPTH_STEP = 0.1;
/** How far the cat is drawn under a sorted item it stands behind, or over (above its glow and drawings) one it stands in front of. */
const BEHIND_ITEM = 0.003;
const BEFORE_ITEM = 0.008;

/**
 * Furniture drawn as an image sorted against the avatar (the pegboard, the round table's strips…): its span in map
 * pixels, its line (an avatar whose feet are above it walks behind it) and the depth it has this frame.
 */
export interface SortedItem {
	left: number;
	right: number;
	top: number;
	baseY: number;
	depth: number;
}
/**
 * The depth of an animal drawn at `base` (over or under the avatar) once sorted against the furniture: where its
 * drawing overlaps a sorted item, it goes just under the item while its feet (`feetY`) are above the item's line and
 * just over it otherwise. `behind` says whether some item hides it.
 */
export function sortedDepth(
	base: number,
	sprite: Phaser.GameObjects.Image,
	feetY: number,
	items: readonly SortedItem[],
): { depth: number; behind: boolean } {
	let depth = base;
	let behind = false;
	const half = sprite.width / 2;
	const top = sprite.y - sprite.height;

	for (const item of items) {
		if (sprite.x + half <= item.left || sprite.x - half >= item.right || feetY <= item.top || top >= item.baseY + 32) {
			continue;
		}

		if (feetY < item.baseY) {
			depth = Math.min(depth, item.depth - BEHIND_ITEM);
			behind = true;
		} else {
			depth = Math.max(depth, item.depth + BEFORE_ITEM);
		}
	}

	return { depth, behind };
}

/** A place off the map, so the shared highlight finds no furniture tiles to lighten: the cat lightens itself. */
export const CAT_HIGHLIGHT_RECT: StationRect = { x: -64, y: -64, width: 16, height: 16 };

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

	paint(scene, BALLOON_TEXTURE, BALLOON_ART);
	paint(scene, SNORE_TEXTURE, SNORE_ART);
}

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function between([low, high]: readonly [number, number]): number {
	return Phaser.Math.Between(low, high);
}

export class HouseCat {
	readonly station: Station;
	private readonly sprite: Phaser.GameObjects.Image;
	/** The station's area; moved with the cat each frame. */
	private readonly area: StationRect;
	private x: number;
	private y: number;
	private pose: Pose = 'sleep';
	private mode: Mode = 'sleep';
	/** Which way the cat looks while walking or lying: its art is flipped for the other side. */
	private facing: 'left' | 'right' = 'right';
	private route: RoutePoint[] = [];
	private stride = 0;
	private timer: Phaser.Time.TimerEvent | null = null;
	private snoring: Phaser.Time.TimerEvent | null = null;
	private petting: Phaser.Time.TimerEvent | null = null;
	private balloon: Phaser.GameObjects.Image | null = null;
	/** While being petted, the side of the avatar the cat stands at. */
	private petSide: 'left' | 'right' = 'right';
	/** After petting, it sits its while before anything else, the box included. */
	private resting = false;
	/** The box's floor spot, where the cat stands in it, and the spot in front of it, where it hops from. */
	private readonly boxSpot: RoutePoint | null;
	private readonly boxFront: RoutePoint | null;
	private lit = false;
	/** Whether the cat stands behind sorted furniture, which hides its snores too. */
	private behindItem = false;
	private removed = false;
	private readonly still = reducedMotion();

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly rooms: readonly IndoorRoom[],
		private readonly navigation: NavigationGrid,
		/** The avatar's depth: the cat in front of the avatar is drawn over it, behind it under it. */
		private readonly depth: number,
		private readonly avatar: AvatarPresence,
		onChange: (state: StationState) => void,
		private readonly box: CatBox | null = null,
	) {
		createTextures(scene);
		this.boxSpot = box ? { x: box.tile.x + box.tile.width / 2, y: box.tile.y + box.tile.height } : null;
		this.boxFront = box && this.boxSpot ? this.frontOf(this.boxSpot) : null;
		// It wakes up in the Copa, the room in the middle of the house, when there is one.
		const home = rooms.find((room) => room.room === 'copa') ?? rooms[0];
		const spot = this.spotIn(home) ?? { x: home.bounds.x + home.bounds.width / 2, y: home.bounds.y + home.bounds.height / 2 };
		this.x = spot.x;
		this.y = spot.y;
		this.sprite = scene.add.image(spot.x, spot.y, this.textureFor('sleep'));
		this.sprite.setOrigin(0.5, 1);
		this.sprite.setDepth(depth);
		this.area = { x: 0, y: 0, width: AREA_WIDTH, height: AREA_HEIGHT };
		this.placeArea();
		this.station = new Station(avatar, this.area, () => this.pet(), onChange, 'around');
		this.sleep();
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/** Near the cat: it lightens. */
	setLit(lit: boolean): void {
		if (this.removed || lit === this.lit) {
			return;
		}

		this.lit = lit;
		this.setPose(this.pose);
	}

	/** Where the marker goes: above the cat's head. */
	markerSpot(): { x: number; top: number } {
		const height = this.pose === 'box' ? ART.box.length - BOX_HEAD_TOP : ART[this.pose].length;
		return { x: this.sprite.x, top: this.sprite.y - height - 1 };
	}

	/**
	 * `delta` moves a walking or running cat along its route. `others` are the furniture stations: where any of
	 * them reaches the avatar, the cat does not answer, so one place never offers two actions.
	 */
	update(delta: number, others: readonly Station[], items: readonly SortedItem[] = []): void {
		if (this.removed) {
			return;
		}

		if (this.mode === 'walk' || this.mode === 'run' || this.mode === 'come' || this.mode === 'toBox') {
			this.move(delta);
		}

		const wanted = this.boxWanted();

		if (wanted && !this.resting && (this.mode === 'sleep' || this.mode === 'sit' || this.mode === 'walk' || this.mode === 'run')) {
			this.goToBox();
		} else if (!wanted && this.mode === 'boxed') {
			this.leaveBox();
		} else if (!wanted && this.mode === 'toBox') {
			this.sit(between(SIT_MS));
		}

		const front = this.y > this.avatar.pose().y;
		// Furniture is sorted against the avatar only: the cat over or behind one of them follows its line too, so it
		// walks behind the pegboard like the avatar and not over it.
		const { depth, behind } = sortedDepth(this.depth + (front ? DEPTH_STEP : -DEPTH_STEP), this.sprite, this.y, items);
		this.behindItem = behind;
		this.sprite.setDepth(depth);
		this.balloon?.setPosition(this.sprite.x, this.sprite.y - ART[this.pose].length - 1);
		this.balloon?.setDepth(this.depth + DEPTH_STEP * 2);
		this.placeArea();
		this.station.update([], !others.some((station) => station.reaches()));
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.stopClocks();
		this.petting?.remove(false);
		this.scene.tweens.killTweensOf(this.sprite);
		this.balloon?.destroy();
		this.sprite.destroy();
	}

	private textureFor(pose: Pose): string {
		return `${TEXTURE}-${pose}${this.lit ? '-lit' : ''}`;
	}

	private setPose(pose: Pose): void {
		this.pose = pose;
		this.sprite.setTexture(this.textureFor(pose));
		// The walking art looks right and the sleeping art left; sitting, and the head in the box, face the viewer.
		this.sprite.setFlipX(pose === 'sleep' ? this.facing === 'right' : pose !== 'sit' && pose !== 'box' && this.facing === 'left');
	}

	private placeArea(): void {
		this.area.x = Math.round(this.x - AREA_WIDTH / 2);
		this.area.y = Math.round(this.y - AREA_HEIGHT);
	}

	private stopClocks(): void {
		this.timer?.remove(false);
		this.timer = null;
		this.snoring?.remove(false);
		this.snoring = null;
	}

	/** Lies down curled up; small z's float up now and then. */
	private sleep(): void {
		this.stopClocks();
		this.mode = 'sleep';
		this.route = [];
		this.sprite.setY(this.y);
		this.setPose('sleep');

		if (!this.still) {
			this.snoring = this.scene.time.addEvent({ delay: SNORE_EVERY_MS, loop: true, callback: () => this.snore() });
		}

		this.timer = this.scene.time.delayedCall(between(SLEEP_MS), () => this.sit(between(SIT_MS)));
	}

	private snore(): void {
		const headX = this.facing === 'right' ? this.x + 4 : this.x - 4;
		const z = this.scene.add.image(Math.round(headX), Math.round(this.y - ART.sleep.length - 2), SNORE_TEXTURE);
		z.setOrigin(0.5, 1);
		// Asleep behind furniture, its snores are hidden with it.
		z.setDepth(this.behindItem ? this.sprite.depth + BEHIND_ITEM / 3 : this.depth + DEPTH_STEP * 2);
		this.scene.tweens.add({
			targets: z,
			y: z.y - 10,
			x: z.x + (this.facing === 'right' ? 4 : -4),
			alpha: 0,
			duration: 1400,
			onComplete: () => z.destroy(),
		});
	}

	/** Sits facing the viewer for `ms`, then sets off, or under reduced motion lies down again. */
	private sit(ms: number): void {
		this.stopClocks();
		this.mode = 'sit';
		this.route = [];
		this.sprite.setY(this.y);
		this.setPose('sit');
		this.timer = this.scene.time.delayedCall(ms, () => (this.still ? this.sleep() : this.setOff()));
	}

	/** Picks a place and goes: sometimes a run to another room, more often a walk in this room or the next. */
	private setOff(): void {
		this.resting = false;

		if (this.boxWanted()) {
			this.goToBox();
			return;
		}

		const running = Math.random() < RUN_CHANCE;
		const here = this.roomAt(this.x, this.y);
		const elsewhere = this.rooms.filter((room) => room !== here);
		const away = running || Math.random() < OTHER_ROOM_CHANCE;
		const choices = away && elsewhere.length > 0 ? elsewhere : here ? [here] : this.rooms;
		const room = choices[Phaser.Math.Between(0, choices.length - 1)];
		const spot = this.spotIn(room);
		const route = spot ? this.navigation.findRoute(this.x, this.y, spot.x, spot.y) : null;

		if (!route?.ok || route.waypoints.length === 0) {
			this.sit(between(SIT_MS));
			return;
		}

		this.route = route.waypoints.map((point) => ({ x: point.x, y: point.y }));
		this.mode = running ? 'run' : 'walk';
		this.stride = 0;
		this.setPose('walk1');
	}

	private move(delta: number): void {
		const running = this.mode === 'run';
		const speed = running ? RUN_SPEED : this.mode === 'come' || this.mode === 'toBox' ? COME_SPEED : WALK_SPEED;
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

		const length = running ? RUN_STRIDE : WALK_STRIDE;
		const step = Math.floor(this.stride / length) % 2;
		this.setPose(step === 0 ? 'walk1' : 'walk2');
		const bob = running && step === 1 ? RUN_BOB : 0;
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y) - bob);

		if (this.route.length === 0) {
			this.sprite.setPosition(Math.round(this.x), Math.round(this.y));

			if (this.mode === 'come') {
				this.stroke();
			} else if (this.mode === 'toBox') {
				this.hopIn();
			} else if (Math.random() < SLEEP_CHANCE) {
				this.sleep();
			} else {
				this.sit(between(SIT_MS));
			}
		}
	}

	/**
	 * The avatar kneels toward the cat, its hand held out; the cat stops what it was doing and comes to stand
	 * under the hand. Under reduced motion it is there at once.
	 */
	private pet(): void {
		this.station.setBusy(true);
		this.avatar.suspend();
		this.stopClocks();
		this.petting?.remove(false);
		this.scene.tweens.killTweensOf(this.sprite);

		// In the box, or hopping, it is out in front of the box at once, then comes to the hand from there.
		if ((this.mode === 'boxed' || this.mode === 'hop') && this.boxFront) {
			this.x = this.boxFront.x;
			this.y = this.boxFront.y;
			this.sprite.setPosition(this.x, this.y);
		}

		const pose = this.avatar.pose();
		this.petSide = this.x < pose.x ? 'left' : 'right';
		this.avatar.kneel(this.petSide, false);
		const spot = {
			x: Math.round(pose.x + (this.petSide === 'right' ? HAND_REACH : -HAND_REACH)),
			y: Math.round(pose.y) - 1,
		};

		if (this.still || Math.hypot(spot.x - this.x, spot.y - this.y) < 1) {
			this.x = spot.x;
			this.y = spot.y;
			this.sprite.setPosition(spot.x, spot.y);
			this.stroke();
			return;
		}

		this.route = [spot];
		this.mode = 'come';
		this.stride = 0;
		this.setPose('walk1');
	}

	/** The cat stands under the hand, facing the avatar; the hand strokes it and a heart shows. */
	private stroke(): void {
		this.route = [];
		this.mode = 'petted';
		this.facing = this.petSide === 'right' ? 'left' : 'right';
		this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
		this.setPose('walk1');
		this.avatar.kneel(this.petSide, !this.still);
		this.showBalloon();
		this.petting = this.scene.time.delayedCall(PETTING_MS, () => {
			this.petting = null;
			this.avatar.standUp();
			this.avatar.resume();
			this.station.setBusy(false);
			this.sit(PETTED_MS);
			this.resting = true;
		});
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

	/** Whether the cat should be in its box: there is one, and the avatar is in the box's room. */
	private boxWanted(): boolean {
		if (!this.box || !this.boxFront) {
			return false;
		}

		const { x, y } = this.avatar.pose();
		const { bounds } = this.box.room;
		return x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height;
	}

	/** Trots to the front of the box, or under reduced motion is in it at once. */
	private goToBox(): void {
		const front = this.boxFront;

		if (!front) {
			return;
		}

		this.stopClocks();

		if (this.still) {
			this.enterBox();
			return;
		}

		const route = this.navigation.findRoute(this.x, this.y, front.x, front.y);

		if (!route.ok) {
			this.sit(between(SIT_MS));
			this.resting = true;
			return;
		}

		this.route = route.waypoints.map((point) => ({ x: point.x, y: point.y }));
		this.mode = 'toBox';
		this.stride = 0;
		this.setPose('walk1');

		if (this.route.length === 0) {
			this.hopIn();
		}
	}

	private hopIn(): void {
		const spot = this.boxSpot;

		if (!spot) {
			return;
		}

		this.route = [];
		this.hop(spot, () => this.enterBox());
	}

	/** In the box: only its head shows. */
	private enterBox(): void {
		if (!this.boxSpot) {
			return;
		}

		this.stopClocks();
		this.route = [];
		this.mode = 'boxed';
		this.x = this.boxSpot.x;
		this.y = this.boxSpot.y;
		this.sprite.setPosition(this.x, this.y);
		this.setPose('box');
	}

	/** Hops out in front of the box and sits a while before going about. */
	private leaveBox(): void {
		const front = this.boxFront;

		if (!front) {
			return;
		}

		const out = (): void => {
			this.x = front.x;
			this.y = front.y;
			this.sprite.setPosition(this.x, this.y);
			this.sit(between(SIT_MS));
		};

		if (this.still) {
			out();
			return;
		}

		this.hop(front, out);
	}

	/** A short arcing jump from where the cat is to `to`, in its walking pose. */
	private hop(to: RoutePoint, done: () => void): void {
		this.stopClocks();
		this.mode = 'hop';
		const from = { x: this.x, y: this.y };

		if (Math.abs(to.x - from.x) > 0.5) {
			this.facing = to.x < from.x ? 'left' : 'right';
		}

		this.setPose('walk2');
		const progress = { t: 0 };
		this.scene.tweens.add({
			targets: progress,
			t: 1,
			duration: HOP_MS,
			onUpdate: () => {
				const { t } = progress;
				this.x = from.x + (to.x - from.x) * t;
				this.y = from.y + (to.y - from.y) * t;
				this.sprite.setPosition(Math.round(this.x), Math.round(this.y - Math.sin(Math.PI * t) * HOP_HEIGHT));
			},
			onComplete: () => {
				if (this.mode === 'hop' && !this.removed) {
					done();
				}
			},
		});
	}

	/** A free spot in front of the box's bottom edge, or beside it, for the cat to hop from. */
	private frontOf(spot: RoutePoint): RoutePoint | null {
		const candidates = [
			{ x: spot.x, y: spot.y + BOX_FRONT_GAP },
			{ x: spot.x, y: spot.y + BOX_FRONT_GAP * 2 },
			{ x: spot.x - 24, y: spot.y - 4 },
			{ x: spot.x + 24, y: spot.y - 4 },
		];
		return candidates.find((point) => !this.navigation.blocked(point.x, point.y)) ?? null;
	}

	private roomAt(x: number, y: number): IndoorRoom | undefined {
		return this.rooms.find(
			({ bounds }) => x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height,
		);
	}

	/** A free place inside `room`, away from its walls, or null when none was found. */
	private spotIn(room: IndoorRoom): RoutePoint | null {
		const { bounds } = room;

		for (let attempt = 0; attempt < 20; attempt += 1) {
			const x = Math.round(bounds.x + ROOM_INSET_X + Math.random() * Math.max(0, bounds.width - ROOM_INSET_X * 2));
			const y = Math.round(
				bounds.y + ROOM_INSET_TOP + Math.random() * Math.max(0, bounds.height - ROOM_INSET_TOP - ROOM_INSET_BOTTOM),
			);

			if (!this.navigation.blocked(x, y)) {
				return { x, y };
			}
		}

		return null;
	}
}
