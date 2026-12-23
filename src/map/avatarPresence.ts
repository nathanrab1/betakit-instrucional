import Phaser from 'phaser';
import type { ParticipantAvatar } from '../avatar/participant';
import {
	WALK_SPEED,
	facingFromInput,
	integrateAvatar,
	movementVector,
	readCollisions,
	readDefaultSpawn,
	spawnConflicts,
	type AvatarSpawn,
	type CollisionRect,
} from './avatarMotion';
import type { NavigationGrid } from './pathfinding';

const MOVEMENT_CODES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
const MAX_DELTA_MS = 100;
const ARRIVAL_DISTANCE = 0.75;
const STALL_MS = 280;
const REJECT_MS = 450;

export type AvatarPose = {
	x: number;
	y: number;
	facing: string;
	moving: boolean;
};

export type AvatarFollowCamera = {
	resumeFollow: () => void;
	follow: (x: number, y: number, delta: number) => void;
};

function portraitViewport(): boolean {
	return window.matchMedia('(orientation: portrait)').matches;
}

export function interactiveFocus(): boolean {
	const element = document.activeElement;

	if (!(element instanceof HTMLElement) || element === document.body) {
		return false;
	}

	const tag = element.tagName;
	return (
		tag === 'BUTTON' ||
		tag === 'A' ||
		tag === 'INPUT' ||
		tag === 'SELECT' ||
		tag === 'TEXTAREA' ||
		element.isContentEditable
	);
}

export class AvatarPresence {
	private readonly sprite: Phaser.GameObjects.Sprite;
	/** The sheet the sprite draws from: a copy of the participant's own, redrawn when the avatar changes clothes. */
	private readonly texture: Phaser.Textures.CanvasTexture;
	private readonly ownSheet: HTMLCanvasElement;
	private readonly obstacles: CollisionRect[];
	/** The map's default spawn, where the visit starts: the garden entrance. */
	readonly spawn: AvatarSpawn;
	private readonly held = new Set<string>();
	/** The touch joystick's direction, a unit vector, or zero when it is released or inside its dead zone. */
	private stick = { x: 0, y: 0 };
	private readonly orientation: MediaQueryList;
	private facing: string;
	private moving = false;
	private hadInput = false;
	private suspended = false;
	/** Kneeling to pet the house cat: the petting frames play instead of idle. */
	private kneeling = false;
	private removed = false;
	private readonly marker: Phaser.GameObjects.Graphics;
	private readonly markerFill: number;
	private readonly markerInk: number;
	private waypoints: { x: number; y: number }[] = [];
	private waypointIndex = 0;
	private destination: { x: number; y: number } | null = null;
	private stallMs = 0;
	private retried = false;
	private rejectTimer: Phaser.Time.TimerEvent | undefined;
	private routeStarted: (() => void) | undefined;

	constructor(
		private readonly scene: Phaser.Scene,
		avatar: ParticipantAvatar,
		mapData: unknown,
		private readonly worldWidth: number,
		private readonly worldHeight: number,
		depth: number,
		private readonly camera: AvatarFollowCamera,
		private readonly navigation: NavigationGrid,
	) {
		const collisions = readCollisions(mapData);

		if (collisions.unsupported.length > 0) {
			console.warn(
				'Unsupported collision objects:',
				collisions.unsupported.map((entry) => `${entry.name} (${entry.id}): ${entry.reason}`).join('; '),
			);
		}

		this.obstacles = collisions.rects;
		const spawn = readDefaultSpawn(mapData, avatar.manifest.directionOrder);
		this.spawn = spawn;
		const conflict = spawnConflicts(spawn, this.obstacles, worldWidth, worldHeight);

		if (conflict.outside || conflict.overlaps.length > 0) {
			const hits = conflict.overlaps.map((entry) => `${entry.name} (${entry.id})`).join(', ');
			console.error(
				`Spawn ${spawn.name} (${spawn.id}) at ${spawn.x}, ${spawn.y} is invalid.` +
					`${conflict.outside ? ' The footprint leaves the world.' : ''}` +
					`${hits ? ` Overlaps ${hits}.` : ''}`,
			);
		}

		this.ownSheet = avatar.sheet;
		const canvas = document.createElement('canvas');
		canvas.width = avatar.sheet.width;
		canvas.height = avatar.sheet.height;
		canvas.getContext('2d')?.drawImage(avatar.sheet, 0, 0);
		const texture = scene.textures.addCanvas('participant-avatar', canvas);

		if (!texture) {
			throw new Error('Could not register the avatar canvas.');
		}

		this.texture = texture;

		scene.textures.addSpriteSheet('', texture, {
			frameWidth: avatar.manifest.frameWidth,
			frameHeight: avatar.manifest.frameHeight,
		});

		for (const [name, definition] of Object.entries(avatar.manifest.animations.definitions)) {
			scene.anims.create({
				key: `avatar-${name}`,
				frames: scene.anims.generateFrameNumbers('participant-avatar', { frames: definition.frames }),
				frameRate: definition.frameRate,
				repeat: definition.repeat,
			});
		}

		this.facing = spawn.facing;
		this.sprite = scene.add.sprite(spawn.x, spawn.y, 'participant-avatar');
		this.sprite.setOrigin(
			avatar.manifest.anchor.x / avatar.manifest.frameWidth,
			avatar.manifest.anchor.y / avatar.manifest.frameHeight,
		);
		this.sprite.setDepth(depth);
		this.markerFill = tokenColor('--color-yellow', 0xfad01d);
		this.markerInk = tokenColor('--color-ink', 0x0d0e12);
		this.marker = scene.add.graphics();
		this.marker.setDepth(depth - 0.25);
		this.play(false);

		this.orientation = window.matchMedia('(orientation: portrait)');
		window.addEventListener('keydown', this.onKeyDown);
		window.addEventListener('keyup', this.onKeyUp);
		window.addEventListener('blur', this.clearHeld);
		document.addEventListener('visibilitychange', this.onVisibility);
		this.orientation.addEventListener('change', this.clearHeld);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	/**
	 * Dresses the avatar in another sheet of the same layout, as the knit top worn from the mannequin; null puts its
	 * own clothes back. The animations keep playing from the redrawn frames.
	 */
	setSheet(sheet: HTMLCanvasElement | null): void {
		if (this.removed) {
			return;
		}

		const context = this.texture.getContext();
		context.clearRect(0, 0, this.texture.width, this.texture.height);
		context.drawImage(sheet ?? this.ownSheet, 0, 0);
		this.texture.refresh();
	}

	setRouteStarted(listener: () => void): void {
		this.routeStarted = listener;
	}

	hits(x: number, y: number): boolean {
		return x >= this.sprite.x - 20 && x <= this.sprite.x + 20 && y >= this.sprite.y - 48 && y <= this.sprite.y + 8;
	}

	hasDestination(): boolean {
		return this.destination !== null;
	}

	setDestination(x: number, y: number): void {
		if (this.removed || this.suspended || !this.sessionActive()) {
			return;
		}

		const route = this.navigation.findRoute(this.sprite.x, this.sprite.y, x, y);
		this.clearRoute();

		if (!route.ok || !route.destination) {
			this.showMarker(x, y, true);
			return;
		}

		if (Math.hypot(route.destination.x - this.sprite.x, route.destination.y - this.sprite.y) <= ARRIVAL_DISTANCE) {
			return;
		}

		this.waypoints = route.waypoints;
		this.waypointIndex = 0;
		this.destination = route.destination;
		this.stallMs = 0;
		this.retried = false;
		this.showMarker(route.destination.x, route.destination.y, false);
		this.camera.resumeFollow();
		this.routeStarted?.();
	}

	cancelDestination(): void {
		this.clearRoute();
	}

	/** Walks the avatar the joystick's way at the walking speed, like held arrow keys; zero stops it. */
	setStick(x: number, y: number): void {
		this.stick = { x, y };
	}

	suspend(): void {
		this.suspended = true;
		this.clearRoute();
		this.held.clear();
		this.hadInput = false;
		this.moving = false;
		this.play(false);
	}

	resume(): void {
		this.suspended = false;
		this.held.clear();
		this.hadInput = false;
	}

	place(x: number, y: number, facing: string): void {
		if (this.removed) {
			return;
		}

		this.clearRoute();
		this.held.clear();
		this.hadInput = false;
		this.facing = facing;
		this.moving = false;
		this.sprite.setPosition(x, y);
		this.play(false);
	}

	/** Turns a standing avatar toward one of its manifest directions without moving it. */
	face(direction: string): void {
		if (this.removed || this.moving) {
			return;
		}

		this.facing = direction;
		this.play(false);
	}

	/**
	 * Kneels facing `direction` ('left' or 'right'), the near hand reaching forward and down. With `stroking` the
	 * hand moves back and forth (the petting animation); otherwise it stays on its first frame. Call while suspended.
	 */
	kneel(direction: 'left' | 'right', stroking: boolean): void {
		if (this.removed) {
			return;
		}

		this.kneeling = true;
		this.facing = direction;
		this.moving = false;
		const key = `avatar-pet-${direction}`;

		if (!this.scene.anims.exists(key)) {
			this.kneeling = false;
			this.play(false);
			return;
		}

		if (stroking) {
			if (this.sprite.anims.currentAnim?.key !== key || !this.sprite.anims.isPlaying) {
				this.sprite.anims.play(key, true);
			}
		} else {
			this.sprite.anims.play(key);
			this.sprite.anims.pause();
		}
	}

	/**
	 * Hides the avatar's sprite, or shows it again, while something else draws it, such as the garden swing with the
	 * avatar sitting on its seat. Its position still counts, for the camera and the stations.
	 */
	setHidden(hidden: boolean): void {
		if (!this.removed) {
			this.sprite.setVisible(!hidden);
		}
	}

	/** Gets up from kneeling, standing idle the same way. */
	standUp(): void {
		if (this.removed || !this.kneeling) {
			return;
		}

		this.kneeling = false;
		this.play(false);
	}

	pose(): AvatarPose {
		return {
			x: this.sprite.x,
			y: this.sprite.y,
			facing: this.facing,
			moving: this.moving,
		};
	}

	update(delta: number): void {
		if (this.removed) {
			return;
		}

		const active = this.navigationActive();

		if (this.suspended || !this.sessionActive()) {
			this.held.clear();
			this.hadInput = false;
			this.clearRoute();
		} else if (!active) {
			this.held.clear();
			this.hadInput = false;
		}

		const stickHeld = (this.stick.x !== 0 || this.stick.y !== 0) && active && !this.suspended && this.sessionActive();
		const input = stickHeld
			? this.stick
			: movementVector(
					this.held.has('ArrowLeft') || this.held.has('KeyA'),
					this.held.has('ArrowRight') || this.held.has('KeyD'),
					this.held.has('ArrowUp') || this.held.has('KeyW'),
					this.held.has('ArrowDown') || this.held.has('KeyS'),
				);
		const hasInput = input.x !== 0 || input.y !== 0;

		if (hasInput && !this.hadInput && !this.suspended) {
			this.camera.resumeFollow();
		}

		if (hasInput && this.destination) {
			this.clearRoute();
		}

		this.hadInput = hasInput;
		const seconds = Math.min(Math.max(delta, 0), MAX_DELTA_MS) / 1000;

		if (!hasInput && this.destination) {
			this.followRoute(seconds, delta);
		} else {
			// The joystick turns the avatar toward its stronger axis, as a single arrow key would.
			const across = Math.abs(input.x) >= Math.abs(input.y);
			this.facing = facingFromInput(across ? input.x : 0, across ? 0 : input.y, this.facing);
			const next = integrateAvatar(
				this.sprite.x,
				this.sprite.y,
				input.x * WALK_SPEED,
				input.y * WALK_SPEED,
				seconds,
				this.obstacles,
				this.worldWidth,
				this.worldHeight,
			);
			this.sprite.setPosition(next.x, next.y);
			this.moving = next.moved;
			this.play(next.moved);
		}

		if (!portraitViewport() && document.visibilityState === 'visible') {
			this.camera.follow(this.sprite.x, this.sprite.y, delta);
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.clearRoute();
		this.held.clear();
		window.removeEventListener('keydown', this.onKeyDown);
		window.removeEventListener('keyup', this.onKeyUp);
		window.removeEventListener('blur', this.clearHeld);
		document.removeEventListener('visibilitychange', this.onVisibility);
		this.orientation.removeEventListener('change', this.clearHeld);
		this.marker.destroy();
		this.sprite.destroy();

		if (this.scene.textures.exists('participant-avatar')) {
			this.scene.textures.remove('participant-avatar');
		}
	}

	private sessionActive(): boolean {
		return !this.removed && !portraitViewport() && document.visibilityState === 'visible' && document.hasFocus();
	}

	private navigationActive(): boolean {
		return this.sessionActive() && !this.suspended && !interactiveFocus();
	}

	private play(walking: boolean): void {
		if (this.kneeling) {
			return;
		}

		const key = `avatar-${walking ? 'walk' : 'idle'}-${this.facing}`;

		if (this.sprite.anims.currentAnim?.key !== key) {
			this.sprite.anims.play(key, true);
		}
	}

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (!MOVEMENT_CODES.includes(event.code) || !this.navigationActive()) {
			return;
		}

		event.preventDefault();
		this.held.add(event.code);
	};

	private readonly onKeyUp = (event: KeyboardEvent): void => {
		this.held.delete(event.code);
	};

	private readonly clearHeld = (): void => {
		this.held.clear();
		this.hadInput = false;
		this.clearRoute();
	};

	private followRoute(seconds: number, delta: number): void {
		let timeLeft = seconds;
		let moved = false;

		for (let guard = 0; timeLeft > 0 && this.waypointIndex < this.waypoints.length && guard < 8; guard += 1) {
			const target = this.waypoints[this.waypointIndex];
			const dx = target.x - this.sprite.x;
			const dy = target.y - this.sprite.y;
			const distance = Math.hypot(dx, dy);

			if (distance <= ARRIVAL_DISTANCE) {
				this.waypointIndex += 1;
				this.stallMs = 0;
				continue;
			}

			const duration = Math.min(timeLeft, distance / WALK_SPEED);
			const next = integrateAvatar(
				this.sprite.x,
				this.sprite.y,
				(dx / distance) * WALK_SPEED,
				(dy / distance) * WALK_SPEED,
				duration,
				this.obstacles,
				this.worldWidth,
				this.worldHeight,
			);
			const progressed = Math.hypot(next.x - this.sprite.x, next.y - this.sprite.y);
			this.sprite.setPosition(next.x, next.y);
			this.facing = facingFromInput(dx, dy, this.facing);
			moved = moved || progressed > 0.01;
			timeLeft -= duration;

			if (Math.hypot(target.x - next.x, target.y - next.y) <= ARRIVAL_DISTANCE) {
				this.waypointIndex += 1;
				this.stallMs = 0;
				continue;
			}

			if (progressed < 0.5) {
				this.stallMs += delta;
			} else {
				this.stallMs = 0;
			}

			break;
		}

		if (this.waypointIndex >= this.waypoints.length) {
			this.clearRoute();
			this.moving = false;
			this.play(false);
			return;
		}

		if (this.stallMs >= STALL_MS) {
			this.recoverOrStop();
		}

		if (!this.destination) {
			this.moving = false;
			this.play(false);
			return;
		}

		this.moving = moved;
		this.play(moved);
	}

	private recoverOrStop(): void {
		const destination = this.destination;

		if (!this.retried && destination) {
			this.retried = true;
			this.stallMs = 0;
			const route = this.navigation.findRoute(this.sprite.x, this.sprite.y, destination.x, destination.y);

			if (route.ok && route.destination) {
				this.waypoints = route.waypoints;
				this.waypointIndex = 0;
				this.destination = route.destination;
				return;
			}
		}

		const hits = this.navigation.overlapping(this.sprite.x, this.sprite.y);
		const goal = destination ? `${destination.x}, ${destination.y}` : 'none';
		console.warn(
			`Navigation stalled at ${this.sprite.x}, ${this.sprite.y} toward ${goal}.` +
				(hits.length > 0 ? ` Overlaps ${hits.map((entry) => `${entry.name} (${entry.id})`).join(', ')}.` : ''),
		);
		this.clearRoute();
		this.moving = false;
		this.play(false);
	}

	private clearRoute(): void {
		this.waypoints = [];
		this.waypointIndex = 0;
		this.destination = null;
		this.stallMs = 0;
		this.retried = false;
		this.hideMarker();
	}

	private showMarker(x: number, y: number, rejected: boolean): void {
		this.rejectTimer?.remove(false);
		this.rejectTimer = undefined;
		this.marker.clear();
		this.marker.fillStyle(rejected ? this.markerInk : this.markerFill, 1);
		this.marker.fillCircle(x, y, 5);
		this.marker.lineStyle(2, this.markerInk, 1);
		this.marker.strokeCircle(x, y, 5);
		this.marker.setVisible(true);

		if (rejected) {
			this.rejectTimer = this.scene.time.delayedCall(REJECT_MS, () => {
				this.hideMarker();
			});
		}
	}

	private hideMarker(): void {
		this.rejectTimer?.remove(false);
		this.rejectTimer = undefined;
		this.marker.clear();
		this.marker.setVisible(false);
	}

	private readonly onVisibility = (): void => {
		if (document.visibilityState !== 'visible') {
			this.clearHeld();
		}
	};
}

function tokenColor(token: string, fallback: number): number {
	const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();

	if (!raw.startsWith('#')) {
		return fallback;
	}

	const value = Number.parseInt(raw.slice(1), 16);
	return Number.isFinite(value) ? value : fallback;
}
