import { moduleDef, type JackDef } from './catalog';

/** Quarter turns, clockwise. */
export type Turn = 0 | 1 | 2 | 3;

export type JackRef = { part: string; jack: string };

/** What the participant has set on a module: a switch's position, a slider's level, the motor's direction. */
export type Controls = { on?: boolean; value?: number; reverse?: boolean };

export type Part = {
	uid: string;
	type: string;
	/** World position of the part's middle, in millimetres. */
	x: number;
	y: number;
	rot: Turn;
	/** A benjamim whose plug sits in another part's jack follows that part. */
	attach?: JackRef;
	controls?: Controls;
};

export type Cable = { uid: string; a: JackRef; b: JackRef };

export type Bench = { parts: Part[]; cables: Cable[] };

export type Frame = { x: number; y: number; rot: Turn };

/** A jack's mouth in the world and the way it faces, as a unit vector. */
export type JackPose = { x: number; y: number; dx: number; dy: number };

export function rotate(x: number, y: number, rot: Turn): { x: number; y: number } {
	switch (rot) {
		case 1:
			return { x: -y, y: x };
		case 2:
			return { x: -x, y: -y };
		case 3:
			return { x: y, y: -x };
		default:
			return { x, y };
	}
}

function facingVector(jack: JackDef): { x: number; y: number } {
	return jack.facing === 'up' ? { x: 0, y: -1 } : { x: 0, y: 1 };
}

/** Where a part is drawn. An attached benjamim is placed from the jack it is plugged into. */
export function partFrame(part: Part, parts: Part[], depth = 0): Frame {
	if (!part.attach || depth > parts.length) {
		return { x: part.x, y: part.y, rot: part.rot };
	}

	const host = parts.find((candidate) => candidate.uid === part.attach?.part);
	const pose = host ? jackPose(host, part.attach.jack, parts, depth + 1) : null;
	const def = moduleDef(part.type);
	const plug = def?.jacks.find((jack) => jack.plug);

	if (!pose || !plug) {
		return { x: part.x, y: part.y, rot: part.rot };
	}

	return plugFrame(plug, pose);
}

/** The frame that puts a plug's tip in a jack's mouth, pointing into it. */
export function plugFrame(plug: JackDef, pose: JackPose): Frame {
	const into = { x: -pose.dx, y: -pose.dy };
	const out = facingVector(plug);
	let rot: Turn = 0;

	for (const turn of [0, 1, 2, 3] as Turn[]) {
		const turned = rotate(out.x, out.y, turn);

		if (Math.round(turned.x) === into.x && Math.round(turned.y) === into.y) {
			rot = turn;
		}
	}

	const tip = rotate(plug.x, plug.y, rot);
	return { x: pose.x - tip.x, y: pose.y - tip.y, rot };
}

export function jackPose(part: Part, jackId: string, parts: Part[], depth = 0): JackPose | null {
	const def = moduleDef(part.type);
	const jack = def?.jacks.find((candidate) => candidate.id === jackId);

	if (!jack) {
		return null;
	}

	const frame = partFrame(part, parts, depth);
	const mouth = rotate(jack.x, jack.y, frame.rot);
	const facing = facingVector(jack);
	const direction = rotate(facing.x, facing.y, frame.rot);
	return { x: frame.x + mouth.x, y: frame.y + mouth.y, dx: Math.round(direction.x), dy: Math.round(direction.y) };
}

export function sameJack(a: JackRef, b: JackRef): boolean {
	return a.part === b.part && a.jack === b.jack;
}

/** A jack is taken when a cable ends in it or a benjamim is plugged into it. A plug is never free for a cable. */
export function jackTaken(bench: Bench, ref: JackRef): boolean {
	const part = bench.parts.find((candidate) => candidate.uid === ref.part);
	const jack = part ? moduleDef(part.type)?.jacks.find((candidate) => candidate.id === ref.jack) : undefined;

	if (!jack || jack.plug) {
		return true;
	}

	return (
		bench.cables.some((cable) => sameJack(cable.a, ref) || sameJack(cable.b, ref)) ||
		bench.parts.some((candidate) => candidate.attach && sameJack(candidate.attach, ref))
	);
}

/** True when `part` is `ancestor` or is plugged, directly or through benjamins, into it. */
export function hangsFrom(part: Part, ancestor: string, parts: Part[]): boolean {
	let current: Part | undefined = part;

	for (let step = 0; current && step <= parts.length; step += 1) {
		if (current.uid === ancestor) {
			return true;
		}

		current = current.attach ? parts.find((candidate) => candidate.uid === current?.attach?.part) : undefined;
	}

	return false;
}
