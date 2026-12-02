/** Walking speed in world pixels per second. Four tiles per second on a 32 px map. */
export const WALK_SPEED = 128;

/** Foot-level collision box, centered on the avatar anchor. */
export const FOOTPRINT_WIDTH = 14;
export const FOOTPRINT_HEIGHT = 8;

const STEP_LIMIT = 4;

export type Footprint = {
	width: number;
	height: number;
};

export type CollisionRect = {
	id: number;
	name: string;
	x: number;
	y: number;
	width: number;
	height: number;
};

export type UnsupportedCollision = {
	id: number;
	name: string;
	reason: string;
};

export type AvatarSpawn = {
	id: number;
	name: string;
	x: number;
	y: number;
	facing: string;
};

export type SpawnConflict = {
	outside: boolean;
	overlaps: CollisionRect[];
};

type RawProperty = {
	name?: unknown;
	value?: unknown;
};

type RawObject = {
	id?: unknown;
	name?: unknown;
	x?: unknown;
	y?: unknown;
	width?: unknown;
	height?: unknown;
	rotation?: unknown;
	ellipse?: unknown;
	polygon?: unknown;
	polyline?: unknown;
	point?: unknown;
	gid?: unknown;
	properties?: unknown;
};

type RawLayer = {
	name?: unknown;
	type?: unknown;
	objects?: unknown;
};

const defaultFootprint: Footprint = {
	width: FOOTPRINT_WIDTH,
	height: FOOTPRINT_HEIGHT,
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function properties(object: RawObject): Record<string, unknown> {
	if (!Array.isArray(object.properties)) {
		return {};
	}

	const values: Record<string, unknown> = {};

	for (const entry of object.properties as RawProperty[]) {
		if (entry && typeof entry.name === 'string') {
			values[entry.name] = entry.value;
		}
	}

	return values;
}

function objectName(object: RawObject): string {
	return typeof object.name === 'string' && object.name.length > 0 ? object.name : 'unnamed';
}

function objectId(object: RawObject): number {
	return typeof object.id === 'number' ? object.id : 0;
}

function layersOf(data: unknown): RawLayer[] {
	if (!isRecord(data) || !Array.isArray(data.layers)) {
		return [];
	}

	return data.layers.filter(isRecord) as RawLayer[];
}

function objectsOf(layer: RawLayer | undefined): RawObject[] {
	if (!layer || !Array.isArray(layer.objects)) {
		return [];
	}

	return layer.objects.filter(isRecord) as RawObject[];
}

function layerByName(data: unknown, name: string): RawLayer | undefined {
	return layersOf(data).find((layer) => layer.type === 'objectgroup' && layer.name === name);
}

export function footprintAt(x: number, y: number, footprint: Footprint = defaultFootprint): CollisionRect {
	return {
		id: 0,
		name: 'footprint',
		x: x - footprint.width / 2,
		y: y - footprint.height,
		width: footprint.width,
		height: footprint.height,
	};
}

export function intersects(left: CollisionRect, right: CollisionRect): boolean {
	return (
		left.x < right.x + right.width &&
		left.x + left.width > right.x &&
		left.y < right.y + right.height &&
		left.y + left.height > right.y
	);
}

function insideWorld(body: CollisionRect, worldWidth: number, worldHeight: number): boolean {
	return body.x >= 0 && body.y >= 0 && body.x + body.width <= worldWidth && body.y + body.height <= worldHeight;
}

function feetOutsideWorld(x: number, y: number, worldWidth: number, worldHeight: number, footprint: Footprint): boolean {
	const halfWidth = footprint.width / 2;
	return x < halfWidth || y < footprint.height || x > worldWidth - halfWidth || y > worldHeight;
}

/** True when the foot anchor's footprint overlaps an obstacle or leaves the world. */
export function footprintBlocked(
	x: number,
	y: number,
	obstacles: readonly CollisionRect[],
	worldWidth: number,
	worldHeight: number,
	footprint: Footprint = defaultFootprint,
): boolean {
	if (feetOutsideWorld(x, y, worldWidth, worldHeight, footprint)) {
		return true;
	}

	const halfWidth = footprint.width / 2;

	return obstacles.some(
		(obstacle) =>
			x > obstacle.x - halfWidth &&
			x < obstacle.x + obstacle.width + halfWidth &&
			y > obstacle.y &&
			y < obstacle.y + obstacle.height + footprint.height,
	);
}

function blocked(
	x: number,
	y: number,
	obstacles: readonly CollisionRect[],
	worldWidth: number,
	worldHeight: number,
	footprint: Footprint,
): boolean {
	return footprintBlocked(x, y, obstacles, worldWidth, worldHeight, footprint);
}

type ExpandedObstacle = {
	left: number;
	right: number;
	top: number;
	bottom: number;
	id: number;
	name: string;
};

export type FootprintQuery = {
	blocked: (x: number, y: number) => boolean;
	segmentClear: (x1: number, y1: number, x2: number, y2: number) => boolean;
	overlapping: (x: number, y: number) => { id: number; name: string }[];
};

/** Indexed obstacle query. The footprint still extends upward from the foot anchor. */
export function prepareFootprintQuery(
	obstacles: readonly CollisionRect[],
	worldWidth: number,
	worldHeight: number,
	footprint: Footprint = defaultFootprint,
): FootprintQuery {
	const halfWidth = footprint.width / 2;
	const expanded: ExpandedObstacle[] = obstacles.map((obstacle) => ({
		left: obstacle.x - halfWidth,
		right: obstacle.x + obstacle.width + halfWidth,
		top: obstacle.y,
		bottom: obstacle.y + obstacle.height + footprint.height,
		id: obstacle.id,
		name: obstacle.name,
	}));
	const bucket = 64;
	const columns = Math.max(1, Math.ceil(worldWidth / bucket));
	const rows = Math.max(1, Math.ceil(worldHeight / bucket));
	const bins: number[][] = Array.from({ length: columns * rows }, () => []);

	for (let index = 0; index < expanded.length; index += 1) {
		const rect = expanded[index];
		const x0 = Math.min(columns - 1, Math.max(0, Math.floor(rect.left / bucket)));
		const x1 = Math.min(columns - 1, Math.max(0, Math.floor(rect.right / bucket)));
		const y0 = Math.min(rows - 1, Math.max(0, Math.floor(rect.top / bucket)));
		const y1 = Math.min(rows - 1, Math.max(0, Math.floor(rect.bottom / bucket)));

		for (let y = y0; y <= y1; y += 1) {
			for (let x = x0; x <= x1; x += 1) {
				bins[y * columns + x].push(index);
			}
		}
	}

	const stamp = new Uint32Array(expanded.length);
	let token = 1;

	function outside(x: number, y: number): boolean {
		return feetOutsideWorld(x, y, worldWidth, worldHeight, footprint);
	}

	function hits(x: number, y: number, index: number): boolean {
		const rect = expanded[index];
		return x > rect.left && x < rect.right && y > rect.top && y < rect.bottom;
	}

	function bucketIndex(x: number, y: number): number {
		const column = Math.min(columns - 1, Math.max(0, Math.floor(x / bucket)));
		const row = Math.min(rows - 1, Math.max(0, Math.floor(y / bucket)));
		return row * columns + column;
	}

	function collect(x1: number, y1: number, x2: number, y2: number): number[] {
		token += 1;

		if (token === 0xffffffff) {
			stamp.fill(0);
			token = 1;
		}

		const found: number[] = [];
		const x0 = Math.min(columns - 1, Math.max(0, Math.floor(Math.min(x1, x2) / bucket)));
		const x1Bucket = Math.min(columns - 1, Math.max(0, Math.floor(Math.max(x1, x2) / bucket)));
		const y0 = Math.min(rows - 1, Math.max(0, Math.floor(Math.min(y1, y2) / bucket)));
		const y1Bucket = Math.min(rows - 1, Math.max(0, Math.floor(Math.max(y1, y2) / bucket)));

		for (let y = y0; y <= y1Bucket; y += 1) {
			for (let x = x0; x <= x1Bucket; x += 1) {
				for (const index of bins[y * columns + x]) {
					if (stamp[index] === token) {
						continue;
					}

					stamp[index] = token;
					found.push(index);
				}
			}
		}

		return found;
	}

	function blockedAt(x: number, y: number): boolean {
		if (outside(x, y)) {
			return true;
		}

		return bins[bucketIndex(x, y)].some((index) => hits(x, y, index));
	}

	return {
		blocked: blockedAt,
		overlapping(x: number, y: number): { id: number; name: string }[] {
			if (outside(x, y)) {
				return [];
			}

			return bins[bucketIndex(x, y)]
				.filter((index) => hits(x, y, index))
				.map((index) => ({ id: expanded[index].id, name: expanded[index].name }));
		},
		segmentClear(x1: number, y1: number, x2: number, y2: number): boolean {
			if (blockedAt(x1, y1) || blockedAt(x2, y2)) {
				return false;
			}

			for (const index of collect(x1, y1, x2, y2)) {
				if (segmentHitsOpenRect(x1, y1, x2, y2, expanded[index])) {
					return false;
				}
			}

			return true;
		},
	};
}

function segmentHitsOpenRect(x1: number, y1: number, x2: number, y2: number, rect: ExpandedObstacle): boolean {
	const epsilon = 1e-4;
	const dx = x2 - x1;
	const dy = y2 - y1;
	let t0 = 0;
	let t1 = 1;
	const edges = [
		{ p: -dx, q: x1 - (rect.left + epsilon) },
		{ p: dx, q: rect.right - epsilon - x1 },
		{ p: -dy, q: y1 - (rect.top + epsilon) },
		{ p: dy, q: rect.bottom - epsilon - y1 },
	];

	for (const edge of edges) {
		if (edge.p === 0) {
			if (edge.q < 0) {
				return false;
			}

			continue;
		}

		const t = edge.q / edge.p;

		if (edge.p < 0) {
			if (t > t1) {
				return false;
			}

			if (t > t0) {
				t0 = t;
			}
		} else {
			if (t < t0) {
				return false;
			}

			if (t < t1) {
				t1 = t;
			}
		}
	}

	return t0 <= t1;
}

function moveAxis(
	x: number,
	y: number,
	dx: number,
	dy: number,
	obstacles: readonly CollisionRect[],
	worldWidth: number,
	worldHeight: number,
	footprint: Footprint,
): { x: number; y: number; moved: boolean } {
	if (dx === 0 && dy === 0) {
		return { x, y, moved: false };
	}

	if (!blocked(x + dx, y + dy, obstacles, worldWidth, worldHeight, footprint)) {
		return { x: x + dx, y: y + dy, moved: true };
	}

	let low = 0;
	let high = 1;

	for (let step = 0; step < 8; step += 1) {
		const mid = (low + high) / 2;

		if (blocked(x + dx * mid, y + dy * mid, obstacles, worldWidth, worldHeight, footprint)) {
			high = mid;
		} else {
			low = mid;
		}
	}

	if (low < 0.001) {
		return { x, y, moved: false };
	}

	return { x: x + dx * low, y: y + dy * low, moved: true };
}

export function movementVector(left: boolean, right: boolean, up: boolean, down: boolean): { x: number; y: number } {
	let x = (right ? 1 : 0) - (left ? 1 : 0);
	let y = (down ? 1 : 0) - (up ? 1 : 0);
	const length = Math.hypot(x, y);

	if (length > 0) {
		x /= length;
		y /= length;
	}

	return { x, y };
}

/** Horizontal input wins when both axes are held, so diagonal facing stays stable. */
export function facingFromInput(x: number, y: number, previous: string): string {
	if (x < 0) {
		return 'left';
	}

	if (x > 0) {
		return 'right';
	}

	if (y < 0) {
		return 'up';
	}

	if (y > 0) {
		return 'down';
	}

	return previous;
}

export function integrateAvatar(
	x: number,
	y: number,
	velocityX: number,
	velocityY: number,
	deltaSeconds: number,
	obstacles: readonly CollisionRect[],
	worldWidth: number,
	worldHeight: number,
	footprint: Footprint = defaultFootprint,
): { x: number; y: number; moved: boolean } {
	const distanceX = velocityX * deltaSeconds;
	const distanceY = velocityY * deltaSeconds;
	const distance = Math.max(Math.abs(distanceX), Math.abs(distanceY));

	if (distance === 0) {
		return { x, y, moved: false };
	}

	const steps = Math.max(1, Math.ceil(distance / STEP_LIMIT));
	const stepX = distanceX / steps;
	const stepY = distanceY / steps;
	let moved = false;

	for (let step = 0; step < steps; step += 1) {
		const horizontal = moveAxis(x, y, stepX, 0, obstacles, worldWidth, worldHeight, footprint);
		x = horizontal.x;
		const vertical = moveAxis(x, y, 0, stepY, obstacles, worldWidth, worldHeight, footprint);
		y = vertical.y;
		moved = moved || horizontal.moved || vertical.moved;
	}

	return { x, y, moved };
}

export function readCollisions(data: unknown): { rects: CollisionRect[]; unsupported: UnsupportedCollision[] } {
	const rects: CollisionRect[] = [];
	const unsupported: UnsupportedCollision[] = [];

	for (const object of objectsOf(layerByName(data, 'Collisions'))) {
		const id = objectId(object);
		const name = objectName(object);
		const values = properties(object);

		if (values.collides === false) {
			continue;
		}

		let reason = '';

		if (object.ellipse === true) {
			reason = 'ellipse';
		} else if (object.polygon) {
			reason = 'polygon';
		} else if (object.polyline) {
			reason = 'polyline';
		} else if (object.point === true) {
			reason = 'point';
		} else if (typeof object.gid === 'number') {
			reason = 'tile object';
		} else if (typeof object.rotation === 'number' && object.rotation !== 0) {
			reason = `rotation ${object.rotation}`;
		} else if (typeof object.width !== 'number' || typeof object.height !== 'number' || object.width <= 0 || object.height <= 0) {
			reason = 'missing rectangle size';
		} else if (typeof object.x !== 'number' || typeof object.y !== 'number') {
			reason = 'missing position';
		}

		if (reason) {
			unsupported.push({ id, name, reason });
			continue;
		}

		rects.push({
			id,
			name,
			x: object.x as number,
			y: object.y as number,
			width: object.width as number,
			height: object.height as number,
		});
	}

	return { rects, unsupported };
}

export function readDefaultSpawn(data: unknown, directions: readonly string[]): AvatarSpawn {
	const layer = layerByName(data, 'Spawn Points');

	if (!layer) {
		throw new Error('The map has no Spawn Points object layer.');
	}

	const defaults = objectsOf(layer).filter((object) => properties(object).default === true);

	if (defaults.length === 0) {
		throw new Error('The Spawn Points layer has no object with default set to true.');
	}

	const object = defaults[0];
	const facing = properties(object).facing;

	if (typeof object.x !== 'number' || typeof object.y !== 'number') {
		throw new Error(`Spawn ${objectName(object)} (${objectId(object)}) has no position.`);
	}

	if (typeof facing !== 'string' || !directions.includes(facing)) {
		throw new Error(
			`Spawn ${objectName(object)} (${objectId(object)}) faces "${String(facing)}", which is not an avatar direction.`,
		);
	}

	if (defaults.length > 1) {
		console.warn(
			`Spawn Points has ${defaults.length} default objects. Using ${objectName(object)} (${objectId(object)}).`,
		);
	}

	return {
		id: objectId(object),
		name: objectName(object),
		x: object.x,
		y: object.y,
		facing,
	};
}

export function spawnConflicts(
	spawn: AvatarSpawn,
	obstacles: readonly CollisionRect[],
	worldWidth: number,
	worldHeight: number,
	footprint: Footprint = defaultFootprint,
): SpawnConflict {
	const body = footprintAt(spawn.x, spawn.y, footprint);

	return {
		outside: !insideWorld(body, worldWidth, worldHeight),
		overlaps: obstacles.filter((obstacle) => intersects(body, obstacle)),
	};
}
