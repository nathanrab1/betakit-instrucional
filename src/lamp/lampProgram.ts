/**
 * The programs of the floor lamps, one in each finished room, made of snap-together blocks in `/abajur/`
 * (`LampBlocks.svelte`, design 5 of `design/eletronica/propostas/1-abajur.png`). Each lamp keeps its own program in
 * this browser's localStorage, like the constellations, under its room's name, so it stays between visits. A missing
 * or broken record counts as an empty program, and a browser that refuses storage only loses the keeping.
 *
 * There are four blocks: two hats, “quando ficar dia” and “quando ficar noite”, which start a stack, and two actions,
 * “acender”, which carries a colour mixed from red, green and blue, like an RGB LED, and “apagar”; actions snap under a
 * hat or under another action. A stack is a column of blocks at a spot of the workspace; only a stack that starts with
 * a hat runs. When the day/night switch turns day or night on, every stack under that hat runs, top to bottom, one
 * action every `STEP_MS` (so “acender, apagar, acender” blinks).
 */

export type Hat = 'day' | 'night';
export type BlockKind = Hat | 'on' | 'off';
/** A block; an “acender” block carries its colour, `#rrggbb`. */
export type Block = { kind: BlockKind; color?: string };
export type Stack = { x: number; y: number; blocks: Block[] };
/** What one action does: turn the lamp on in a colour (a number, 0xRRGGBB), or off. */
export type LampStep = { on: true; color: number } | { on: false };

/** The colour a new “acender” block lights: a warm light yellow. */
export const DEFAULT_COLOR = '#ffe27a';
/** At most this many stacks, of at most this many blocks each, are kept. */
export const MAX_STACKS = 12;
export const MAX_BLOCKS = 12;
/** The time between two actions of a stack, in milliseconds. */
export const STEP_MS = 450;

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

	const { kind, color } = block as Partial<Block>;

	if (kind === 'on') {
		return isColor(color);
	}

	return kind === 'off' || (first && (kind === 'day' || kind === 'night'));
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

/** The steps to run when `hat` happens: the actions of every stack under that hat, in the stacks' order. */
export function stepsFor(stacks: readonly Stack[], hat: Hat): LampStep[] {
	return stacks
		.filter((stack) => stack.blocks[0]?.kind === hat)
		.flatMap((stack) => stack.blocks.slice(1))
		.map((block) => (block.kind === 'on' ? { on: true, color: parseInt((block.color ?? DEFAULT_COLOR).slice(1), 16) } : { on: false }));
}
