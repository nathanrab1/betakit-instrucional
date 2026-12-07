import { moduleDef } from './catalog';
import type { Bench, Part } from './geometry';

/**
 * The bench's rules, from `design/eletronica/catalogo-modulos.md`. A P2 cable carries ground, energy and a signal
 * from 0 to 1. The Power, switched on, sends energy and a full signal. An input takes both in through its bottom
 * jack (`in`) and sends them on through its top jack (`out`): the energy always, the signal only as far as its own
 * condition allows, so inputs in a row act as AND (the smallest wins). Jacks joined by a cable, or by a benjamim,
 * share one line; two signals on one line give the larger (OR). An output shows the signal that reaches it.
 */

/** Momentary modules act while they are held: the button and the touch pads. */
export const HELD_TYPES = new Set(['push', 'contato']);
/** Modules a tap switches: Power and Switch on or off, the tilt sensor tilted or upright, the Motor DC's direction. */
export const TOGGLE_TYPES = new Set(['power', 'switch', 'inclinacao', 'motor-dc']);
/** Modules set with a slider: the potentiometer's turn and the light on the LDR. */
export const SLIDER_TYPES = new Set(['potenciometro', 'ldr']);

export const DEFAULT_LEVEL = 0.5;

/** How a module is drawn: its controls, and while the simulation runs, what reaches it. */
export type Look = {
	energy: boolean;
	signal: number;
	held: boolean;
	on: boolean;
	value: number;
	reverse: boolean;
	/** The Motor DC's propeller angle, in degrees. */
	spin: number;
};

/** Mixes two `#RRGGBB` colours: 0 gives `from`, 1 gives `to`. */
export function mix(from: string, to: string, amount: number): string {
	const t = Math.min(1, Math.max(0, amount));
	const channel = (hex: string, index: number) => Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
	return (
		'#' +
		[0, 1, 2]
			.map((index) => Math.round(channel(from, index) + (channel(to, index) - channel(from, index)) * t))
			.map((value) => value.toString(16).padStart(2, '0'))
			.join('')
	);
}

export type Reading = {
	/** Energy reaches the module: its blue LED is on. The Power: it is switched on. */
	energy: boolean;
	/** An input: the signal it sends on (its yellow LED). An output: the signal that reaches it. */
	signal: number;
	/** An input fed through its top jack: it does not work, and the participant is told to turn the cable. */
	reversed: boolean;
};

/** How far an input lets the signal through, from its controls. */
function allowance(part: Part, held: ReadonlySet<string>): number {
	switch (part.type) {
		case 'push':
		case 'contato':
			return held.has(part.uid) ? 1 : 0;
		case 'switch':
		case 'inclinacao':
			return part.controls?.on ? 1 : 0;
		case 'potenciometro':
			return part.controls?.value ?? DEFAULT_LEVEL;
		case 'ldr':
			// A night light: the darker it is, the stronger the signal.
			return 1 - (part.controls?.value ?? DEFAULT_LEVEL);
		default:
			return 0;
	}
}

export function simulate(bench: Bench, held: ReadonlySet<string>): Map<string, Reading> {
	// Lines: jacks joined by cables and by benjamins, found with union–find.
	const parent = new Map<string, string>();
	const find = (key: string): string => {
		let root = key;

		while (parent.has(root) && parent.get(root) !== root) {
			root = parent.get(root) as string;
		}

		parent.set(key, root);
		return root;
	};
	const join = (a: string, b: string) => {
		parent.set(find(a), find(b));
	};
	const key = (part: string, jack: string) => `${part}:${jack}`;

	for (const part of bench.parts) {
		for (const jack of moduleDef(part.type)?.jacks ?? []) {
			parent.set(key(part.uid, jack.id), key(part.uid, jack.id));
		}

		if (part.type === 'benjamim') {
			join(key(part.uid, 'a'), key(part.uid, 'plug'));
			join(key(part.uid, 'b'), key(part.uid, 'plug'));
		}

		if (part.attach) {
			join(key(part.uid, 'plug'), key(part.attach.part, part.attach.jack));
		}
	}

	for (const cable of bench.cables) {
		join(key(cable.a.part, cable.a.jack), key(cable.b.part, cable.b.jack));
	}

	const inputs = bench.parts.filter((part) => moduleDef(part.type)?.family === 'entradas');
	let energy = new Map<string, boolean>();
	let signal = new Map<string, number>();

	// Each round passes energy and signal one module further; a chain is never longer than the bench.
	for (let round = 0; round <= bench.parts.length; round += 1) {
		const nextEnergy = new Map<string, boolean>();
		const nextSignal = new Map<string, number>();
		const feed = (line: string, level: number) => {
			nextEnergy.set(line, true);
			nextSignal.set(line, Math.max(nextSignal.get(line) ?? 0, level));
		};

		for (const part of bench.parts) {
			if (part.type === 'power' && part.controls?.on) {
				feed(find(key(part.uid, 'out')), 1);
			}
		}

		for (const part of inputs) {
			const inLine = find(key(part.uid, 'in'));

			if (energy.get(inLine)) {
				feed(find(key(part.uid, 'out')), Math.min(signal.get(inLine) ?? 0, allowance(part, held)));
			}
		}

		const settled =
			nextEnergy.size === energy.size &&
			[...nextEnergy.keys()].every((line) => energy.has(line)) &&
			[...nextSignal].every(([line, level]) => Math.abs((signal.get(line) ?? 0) - level) < 1e-9);
		energy = nextEnergy;
		signal = nextSignal;

		if (settled) {
			break;
		}
	}

	const readings = new Map<string, Reading>();

	for (const part of bench.parts) {
		const def = moduleDef(part.type);

		if (!def || part.type === 'benjamim') {
			continue;
		}

		if (part.type === 'power') {
			readings.set(part.uid, { energy: !!part.controls?.on, signal: part.controls?.on ? 1 : 0, reversed: false });
			continue;
		}

		const inLine = find(key(part.uid, 'in'));
		const powered = !!energy.get(inLine);

		if (def.family === 'entradas') {
			const outLine = find(key(part.uid, 'out'));
			readings.set(part.uid, {
				energy: powered,
				signal: powered ? Math.min(signal.get(inLine) ?? 0, allowance(part, held)) : 0,
				reversed: !powered && !!energy.get(outLine),
			});
		} else {
			readings.set(part.uid, { energy: powered, signal: powered ? (signal.get(inLine) ?? 0) : 0, reversed: false });
		}
	}

	return readings;
}
