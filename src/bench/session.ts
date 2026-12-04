import { moduleDef } from './catalog';
import type { Bench, Cable, Controls, JackRef, Part, Turn } from './geometry';

/** The bench lasts while the tab is open, like the avatar: `sessionStorage`, never `localStorage`. */
export const benchSessionKey = 'betakit.bench.session.v1';

type Record = { version: 1; bench: Bench };

function isObject(value: unknown): value is { [key: string]: unknown } {
	return typeof value === 'object' && value !== null;
}

function readRef(value: unknown): JackRef | null {
	return isObject(value) && typeof value.part === 'string' && typeof value.jack === 'string'
		? { part: value.part, jack: value.jack }
		: null;
}

function readPart(value: unknown): Part | null {
	if (
		!isObject(value) ||
		typeof value.uid !== 'string' ||
		typeof value.type !== 'string' ||
		!moduleDef(value.type) ||
		!Number.isFinite(value.x) ||
		!Number.isFinite(value.y) ||
		![0, 1, 2, 3].includes(value.rot as number)
	) {
		return null;
	}

	const part: Part = { uid: value.uid, type: value.type, x: value.x as number, y: value.y as number, rot: value.rot as Turn };
	const attach = readRef(value.attach);

	if (attach) {
		part.attach = attach;
	}

	if (isObject(value.controls)) {
		const controls: Controls = {};

		if (typeof value.controls.on === 'boolean') {
			controls.on = value.controls.on;
		}

		if (typeof value.controls.reverse === 'boolean') {
			controls.reverse = value.controls.reverse;
		}

		if (typeof value.controls.value === 'number' && value.controls.value >= 0 && value.controls.value <= 1) {
			controls.value = value.controls.value;
		}

		part.controls = controls;
	}

	return part;
}

function readCable(value: unknown): Cable | null {
	const a = isObject(value) ? readRef(value.a) : null;
	const b = isObject(value) ? readRef(value.b) : null;
	return isObject(value) && typeof value.uid === 'string' && a && b ? { uid: value.uid, a, b } : null;
}

/** Reads the saved bench. Anything unreadable is dropped; a missing or broken record gives an empty bench. */
export function readBenchSession(): Bench {
	try {
		const raw = sessionStorage.getItem(benchSessionKey);
		const record: unknown = raw ? JSON.parse(raw) : null;

		if (!isObject(record) || record.version !== 1 || !isObject(record.bench)) {
			return { parts: [], cables: [] };
		}

		const rawParts = Array.isArray(record.bench.parts) ? record.bench.parts : [];
		const rawCables = Array.isArray(record.bench.cables) ? record.bench.cables : [];
		const parts = rawParts.map(readPart).filter((part): part is Part => part !== null);
		const known = new Set(parts.map((part) => part.uid));
		const cables = rawCables
			.map(readCable)
			.filter((cable): cable is Cable => cable !== null && known.has(cable.a.part) && known.has(cable.b.part));

		for (const part of parts) {
			if (part.attach && !known.has(part.attach.part)) {
				delete part.attach;
			}
		}

		return { parts, cables };
	} catch {
		return { parts: [], cables: [] };
	}
}

export function writeBenchSession(bench: Bench): void {
	try {
		const record: Record = { version: 1, bench };
		sessionStorage.setItem(benchSessionKey, JSON.stringify(record));
	} catch {
		// A full or blocked storage only loses the bench when the tab closes.
	}
}
