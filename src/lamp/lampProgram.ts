/**
 * The programs of the floor lamps, one in each finished room, made of snap-together blocks in `/abajur/`
 * (`LampBlocks.svelte`, design 5 of `design/eletronica/propostas/1-abajur.png`). Each lamp keeps its own program in
 * this browser's localStorage, like the constellations, under its room's name, so it stays between visits. A missing
 * or broken record counts as an empty program, and a browser that refuses storage only loses the keeping.
 *
 * There are six blocks: two hats, “quando ficar dia” and “quando ficar noite”, which start a stack; two actions,
 * “acender”, which carries a colour mixed from red, green and blue, like an RGB LED, and “apagar”; “esperar”, which
 * carries a time from 0,1 to 1,0 s in tenths; and “repetir sempre” (options 2 and 4 of
 * `design/eletronica/propostas/4-blocos-controle.png`), a C-shaped block that holds every block under it in its
 * stack and repeats them until the time of day changes. Blocks snap under a hat or under another block; “repetir
 * sempre” ends a stack, so a block snapped under it goes inside it. The editor lets each hat and “repetir sempre” be
 * used once in a program. A stack is a column of blocks at a spot of the workspace, kept flat: the blocks after a
 * “repetir sempre” are its inside. Only a stack that starts with a hat runs. When the day/night switch turns day or
 * night on, the stacks under that hat run top to bottom: an action takes `STEP_MS` (so “acender, apagar, acender”
 * blinks), unless an “esperar” follows it, whose time it takes instead.
 */

export type Hat = 'day' | 'night';
export type BlockKind = Hat | 'on' | 'off' | 'wait' | 'forever';
/** A block; an “acender” block carries its colour, `#rrggbb`, and an “esperar” block its time in tenths of a second. */
export type Block = { kind: BlockKind; color?: string; tenths?: number };
export type Stack = { x: number; y: number; blocks: Block[] };
/** What one action does: turn the lamp on in a colour (a number, 0xRRGGBB), or off. */
export type LampStep = { on: true; color: number } | { on: false };
/** One thing of a program in time: an action, or a pause (milliseconds). */
export type LampItem = LampStep | { wait: number };
/** What a hat runs: the blocks once, then the inside of its “repetir sempre” over and over (empty: nothing repeats). */
export type LampPlan = { once: LampItem[]; loop: LampItem[] };
/** An item at its time (milliseconds from the start of its run). */
export type Timed = { at: number; step: LampStep };

/** The colour a new “acender” block lights: a warm light yellow. */
export const DEFAULT_COLOR = '#ffe27a';
/** At most this many stacks, of at most this many blocks each, are kept. */
export const MAX_STACKS = 12;
export const MAX_BLOCKS = 12;
/** The time between two actions of a stack, in milliseconds. */
export const STEP_MS = 450;
/** The time a new “esperar” block waits, and its range, in tenths of a second. */
export const DEFAULT_TENTHS = 5;
export const MIN_TENTHS = 1;
export const MAX_TENTHS = 10;
/** The blocks a program may hold only once. */
export const SINGLE_USE: readonly BlockKind[] = ['day', 'night', 'forever'];

type Stored = { version: 1; stacks: Stack[] };

function keyFor(lamp: string): string {
	return `betakit.lamp.${lamp}.v1`;
}

export function isHat(kind: BlockKind): kind is Hat {
	return kind === 'day' || kind === 'night';
}

export function isColor(value: unknown): value is string {
	return typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
}

function validBlock(block: unknown, first: boolean): block is Block {
	if (!block || typeof block !== 'object') {
		return false;
	}

	const { kind, color, tenths } = block as Partial<Block>;

	if (kind === 'on') {
		return isColor(color);
	}

	if (kind === 'wait') {
		return Number.isInteger(tenths) && (tenths as number) >= MIN_TENTHS && (tenths as number) <= MAX_TENTHS;
	}

	return kind === 'off' || kind === 'forever' || (first && (kind === 'day' || kind === 'night'));
}

function valid(entry: unknown): entry is Stack {
	if (!entry || typeof entry !== 'object') {
		return false;
	}

	const { x, y, blocks } = entry as Partial<Stack>;
	return (
		typeof x === 'number' &&
		Number.isFinite(x) &&
		typeof y === 'number' &&
		Number.isFinite(y) &&
		Array.isArray(blocks) &&
		blocks.length > 0 &&
		blocks.length <= MAX_BLOCKS &&
		blocks.every((block, index) => validBlock(block, index === 0))
	);
}

/** The program of the lamp of room `lamp`. */
export function readProgram(lamp: string): Stack[] {
	try {
		const raw = localStorage.getItem(keyFor(lamp));

		if (!raw) {
			return [];
		}

		const stored = JSON.parse(raw) as Partial<Stored>;

		if (stored.version !== 1 || !Array.isArray(stored.stacks)) {
			return [];
		}

		return stored.stacks.filter(valid).slice(0, MAX_STACKS);
	} catch {
		return [];
	}
}

export function writeProgram(lamp: string, stacks: Stack[]): void {
	const stored: Stored = { version: 1, stacks: stacks.slice(0, MAX_STACKS) };

	try {
		localStorage.setItem(keyFor(lamp), JSON.stringify(stored));
	} catch {
		// Storage refused: the program lasts until the page closes.
	}
}

function itemFor(block: Block): LampItem | null {
	if (block.kind === 'on') {
		return { on: true, color: parseInt((block.color ?? DEFAULT_COLOR).slice(1), 16) };
	}

	if (block.kind === 'off') {
		return { on: false };
	}

	return block.kind === 'wait' ? { wait: (block.tenths ?? DEFAULT_TENTHS) * 100 } : null;
}

/** What runs when `hat` happens: the stacks under that hat, in the stacks' order; the blocks after a “repetir sempre” repeat. */
export function planFor(stacks: readonly Stack[], hat: Hat): LampPlan {
	const plan: LampPlan = { once: [], loop: [] };

	for (const stack of stacks) {
		if (stack.blocks[0]?.kind !== hat) {
			continue;
		}

		const loopAt = stack.blocks.findIndex((block) => block.kind === 'forever');
		const items = (blocks: Block[]) => blocks.map(itemFor).filter((item): item is LampItem => item !== null);
		plan.once.push(...items(stack.blocks.slice(1, loopAt === -1 ? undefined : loopAt)));

		if (loopAt !== -1) {
			plan.loop.push(...items(stack.blocks.slice(loopAt + 1)));
		}
	}

	return plan;
}

/** Whether a plan does anything: an action, once or repeated. */
export function hasActions(plan: LampPlan): boolean {
	return [...plan.once, ...plan.loop].some((item) => !('wait' in item));
}

/**
 * The actions of `items` at their times, and how long the run lasts: an action takes `STEP_MS`, unless an “esperar”
 * follows it (`following` is what comes after the last item), and an “esperar” its own time.
 */
export function timeline(items: readonly LampItem[], following?: LampItem): { steps: Timed[]; duration: number } {
	const steps: Timed[] = [];
	let at = 0;

	items.forEach((item, index) => {
		if ('wait' in item) {
			at += item.wait;
			return;
		}

		steps.push({ at, step: item });
		const next = index + 1 < items.length ? items[index + 1] : following;

		if (!next || !('wait' in next)) {
			at += STEP_MS;
		}
	});

	return { steps, duration: at };
}
