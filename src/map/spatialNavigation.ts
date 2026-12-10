import { spawnConflicts, type AvatarSpawn, type CollisionRect } from './avatarMotion';
import {
	DOOR_PADDING,
	indoorAt,
	outdoorAt,
	roomNear,
	type IndoorRoom,
	type RoomBounds,
	type RoomCatalog,
} from './rooms';

/** Camera move while walking across a room boundary. Long and slow enough that the zoom does not cause vertigo. */
export const WALK_TRANSITION_MS = 1400;

/** Each half of the purple fade used for direct entry and the return to overview. */
export const COVER_FADE_MS = 150;

/** How long a new room membership must hold before the camera changes. */
export const MEMBERSHIP_STABLE_MS = 200;

const OUTDOOR = 'outdoor';
/** The place name anywhere outside the rooms: the garden zones and the grass border around the house. */
const GARDEN_TITLE = 'Jardim';

export type SpatialView = {
	mode: 'overview' | 'room';
	title: string;
	/** The title of the room the avatar is in, whatever the camera shows; “Jardim” outside the rooms. */
	place: string;
};

export type SpatialCamera = {
	walkToRoom: (bounds: RoomBounds) => void;
	/** Leaving a room for the garden: the garden view, without a fade. */
	walkToOverview: () => void;
	showRoom: (bounds: RoomBounds) => void;
	showOverview: () => void;
	/** Shows the garden: a closer view that follows the avatar. */
	showGarden: () => void;
	/** The visit's opening view: the whole house, until the avatar's first step. */
	showIntro: () => void;
	/** The avatar's first step: the slow move in from the whole house to the garden view. */
	beginIntroZoom: () => void;
	fitMap: () => void;
	holdFollow: () => void;
};

export type SpatialAvatar = {
	suspend: () => void;
	resume: () => void;
	place: (x: number, y: number, facing: string) => void;
	cancelDestination: () => void;
};

type Membership = string | null;

function portraitViewport(): boolean {
	return window.matchMedia('(orientation: portrait)').matches;
}

export class SpatialNavigator {
	private mode: 'overview' | 'room' = 'overview';
	private focusedRoom: string | null = null;
	private physical: Membership = null;
	private suppressedRoom: string | null = null;
	private pending: Membership = null;
	private pendingAt = 0;
	private seeded = false;
	/** Where the avatar stood when the visit opened on the whole house; null once it has moved. */
	private introFrom: { x: number; y: number } | null = null;
	private locked = false;
	private disposed = false;

	constructor(
		private readonly catalog: RoomCatalog,
		private readonly obstacles: readonly CollisionRect[],
		private readonly worldWidth: number,
		private readonly worldHeight: number,
		private readonly camera: SpatialCamera,
		private readonly avatar: SpatialAvatar,
		private readonly cover: (apply: () => void) => void,
		private readonly onChange: (view: SpatialView) => void,
		/** Where “Jardim” in the "ir para sala" menu puts the avatar: the map's default spawn. */
		private readonly gardenSpawn: AvatarSpawn | null = null,
	) {}

	seed(x: number, y: number, now: number): void {
		const membership = this.membershipAt(x, y, null);
		this.physical = membership;
		this.pending = membership;
		this.pendingAt = now;
		this.seeded = true;
		const indoor = this.indoorFrom(membership);

		if (indoor) {
			this.suppressedRoom = indoor.room;
		} else {
			this.camera.showIntro();
			this.introFrom = { x, y };
		}

		this.emit();
	}

	update(x: number, y: number, now: number): void {
		if (!this.seeded || this.locked || this.disposed || portraitViewport()) {
			return;
		}

		if (this.introFrom && (Math.abs(x - this.introFrom.x) > 0.5 || Math.abs(y - this.introFrom.y) > 0.5)) {
			this.introFrom = null;
			this.camera.beginIntroZoom();
		}

		const membership = this.membershipAt(x, y, this.physical);

		if (membership !== this.pending) {
			this.pending = membership;
			this.pendingAt = now;
			return;
		}

		if (now - this.pendingAt < MEMBERSHIP_STABLE_MS || membership === this.physical) {
			return;
		}

		this.physical = membership;
		this.applyCrossing(membership);
		this.emit();
	}

	select(room: IndoorRoom | null): void {
		if (!room || this.mode !== 'overview' || this.locked || this.disposed || portraitViewport()) {
			return;
		}

		this.enterDirect(room);
	}

	presentation(): 'overview' | 'room' {
		return this.mode;
	}

	showOverview(): void {
		if (this.locked || this.disposed || portraitViewport()) {
			return;
		}

		this.avatar.cancelDestination();

		if (this.mode === 'overview') {
			this.camera.fitMap();
			return;
		}

		const indoor = this.indoorFrom(this.physical);
		this.suppressedRoom = indoor ? indoor.room : null;
		this.locked = true;
		this.avatar.suspend();
		this.cover(() => {
			if (this.disposed) {
				return;
			}

			this.mode = 'overview';
			this.focusedRoom = null;
			this.camera.showOverview();
			this.emit();
			this.avatar.resume();
			this.locked = false;
		});
	}

	destroy(): void {
		this.disposed = true;
		this.locked = true;
	}

	/** Indoor rooms in map order, as the Room Zones layer lists them, for the "ir para sala" menu. */
	roomList(): { room: string; title: string }[] {
		return this.catalog.indoor.map((entry) => ({ room: entry.room, title: entry.title }));
	}

	/** Shows a room directly, as a click on it in the overview does: the avatar appears at the room's spawn. */
	goToRoom(room: string): void {
		if (this.locked || this.disposed || portraitViewport()) {
			return;
		}

		const target = this.catalog.indoor.find((entry) => entry.room === room);

		if (target) {
			this.enterDirect(target);
		}
	}

	/** Puts the avatar in the garden, at the map's default spawn, and shows the garden view that follows it. */
	goToGarden(): void {
		const spawn = this.gardenSpawn;

		if (!spawn || this.locked || this.disposed || portraitViewport()) {
			return;
		}

		this.avatar.cancelDestination();
		this.locked = true;
		this.avatar.suspend();
		this.cover(() => {
			if (this.disposed) {
				return;
			}

			this.avatar.place(spawn.x, spawn.y, spawn.facing);
			const membership = this.membershipAt(spawn.x, spawn.y, null);
			this.physical = membership;
			this.pending = membership;
			this.pendingAt = performance.now();
			this.suppressedRoom = null;
			this.mode = 'overview';
			this.focusedRoom = null;
			this.camera.showGarden();
			this.emit();
			this.avatar.resume();
			this.locked = false;
		});
	}

	private enterDirect(room: IndoorRoom): void {
		this.avatar.cancelDestination();
		const spawn = this.validSpawn(room);

		if (!spawn) {
			return;
		}

		this.locked = true;
		this.avatar.suspend();
		this.camera.holdFollow();
		this.cover(() => {
			if (this.disposed) {
				return;
			}

			this.avatar.place(spawn.x, spawn.y, spawn.facing);
			this.physical = room.room;
			this.pending = room.room;
			this.pendingAt = performance.now();
			this.suppressedRoom = null;
			this.mode = 'room';
			this.focusedRoom = room.room;
			this.camera.showRoom(room.bounds);
			this.emit();
			this.avatar.resume();
			this.locked = false;
		});
	}

	private validSpawn(room: IndoorRoom): AvatarSpawn | null {
		const zones = room.zones.map((zone) => `${zone.name} (${zone.id})`).join(', ');

		if (!room.spawn) {
			console.error(`Room ${room.title} [${zones}] has no spawn point for room "${room.room}".`);
			return null;
		}

		const conflict = spawnConflicts(room.spawn, this.obstacles, this.worldWidth, this.worldHeight);

		if (conflict.outside || conflict.overlaps.length > 0) {
			const hits = conflict.overlaps.map((entry) => `${entry.name} (${entry.id})`).join(', ');
			console.error(
				`Spawn ${room.spawn.name} (${room.spawn.id}) for ${room.title} [${zones}] is invalid.` +
					`${conflict.outside ? ' The footprint leaves the world.' : ''}` +
					`${hits ? ` Overlaps ${hits}.` : ''}`,
			);
			return null;
		}

		return room.spawn;
	}

	private applyCrossing(next: Membership): void {
		const nextRoom = this.indoorFrom(next);

		if (nextRoom) {
			if (this.suppressedRoom === nextRoom.room) {
				return;
			}

			this.suppressedRoom = null;

			if (this.focusedRoom === nextRoom.room && this.mode === 'room') {
				return;
			}

			this.mode = 'room';
			this.focusedRoom = nextRoom.room;
			this.camera.walkToRoom(nextRoom.bounds);
			this.emit();
			return;
		}

		this.suppressedRoom = null;

		if (this.mode === 'room') {
			this.mode = 'overview';
			this.focusedRoom = null;

			this.camera.walkToOverview();

			this.emit();
		}
	}

	private membershipAt(x: number, y: number, current: Membership): Membership {
		const inside = indoorAt(this.catalog, x, y);

		if (inside) {
			return inside.room;
		}

		const held = this.indoorFrom(current);

		if (held && roomNear(held, x, y, DOOR_PADDING)) {
			return held.room;
		}

		if (outdoorAt(this.catalog, x, y)) {
			return OUTDOOR;
		}

		return null;
	}

	private indoorFrom(membership: Membership): IndoorRoom | null {
		if (!membership || membership === OUTDOOR) {
			return null;
		}

		return this.catalog.indoor.find((room) => room.room === membership) ?? null;
	}

	private emit(): void {
		const room = this.catalog.indoor.find((entry) => entry.room === this.focusedRoom);
		const place = this.indoorFrom(this.physical)?.title ?? GARDEN_TITLE;
		this.onChange({
			mode: this.mode,
			title: this.mode === 'room' && room ? room.title : '',
			place,
		});
	}
}
