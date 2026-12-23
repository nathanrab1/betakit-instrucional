<script lang="ts">
	import { onMount } from 'svelte';
	import { DEFAULT_COLOR, isHat, MAX_BLOCKS, MAX_STACKS, readProgram, STEP_MS, stepsFor, writeProgram, type Block, type BlockKind, type Hat, type Stack } from '../lamp/lampProgram';
	import { publicUrl } from '../lib/publicUrl';

	/**
	 * The block editor of a room's floor lamp (`/abajur/?abajur=<room>`, design 5 of
	 * `design/eletronica/propostas/1-abajur.png`): the four blocks on the left, that lamp's program on the right. A block dragged from the left onto the program
	 * becomes a new stack, or snaps under the block it is dropped below; a block dragged in the program takes the
	 * blocks under it along; dropped back on the left (or outside the program) it is deleted. A tap on a block of the
	 * left (or Enter on it, from the keyboard) adds it too: a hat as a new stack, an action under the last stack touched. Each change is kept at once
	 * (`lampProgram.ts`). The page has three columns: the blocks, the program and the test. An “acender” block in the program shows its colour in a round swatch: a tap on the swatch opens
	 * three sliders, red, green and blue, that mix it, like an RGB LED. "testar" plays the program on a small lamp, tinted
	 * as on the map: the day, then the night, over and over until "parar".
	 */

	const LABELS: Record<BlockKind, string> = {
		day: 'quando ficar dia',
		night: 'quando ficar noite',
		on: 'acender',
		off: 'apagar',
	};
	const PALETTE: BlockKind[] = ['day', 'night', 'on', 'off'];
	/** A block's size in the program, in CSS pixels; a hat's bump rises above its box. */
	const BLOCK_W = 196;
	const BLOCK_H = 40;
	/** How close (CSS pixels) a dragged block's top-left must come to a slot to snap there. */
	const SNAP = 28;
	/** How far a press must move before it counts as a drag and not a tap. */
	const DRAG_FROM = 5;
	/** How long the test shows each time of day after its program ran (milliseconds). */
	const TEST_HOLD = 900;

	type Drag = {
		blocks: Block[];
		/** Where the press started, and the pointer's offset inside the stack's top block. */
		startX: number;
		startY: number;
		offsetX: number;
		offsetY: number;
		x: number;
		y: number;
		moved: boolean;
		/** Where it came from: the palette (a tap adds it), or the program (a tap puts it back). */
		from: 'palette' | { stack: Stack; index: number };
		pointer: number;
	};

	let stacks: Stack[] = $state([]);
	let drag: Drag | null = $state(null);
	let workspace: HTMLDivElement | undefined = $state();
	/** The program's size, to keep every stack inside it when the screen is narrower than where a stack was put. */
	let programWidth = $state(0);
	let programHeight = $state(0);
	/** The stack touched last, which a tapped action joins. */
	let lastStack: Stack | null = null;
	/** The test: which time of day it shows, and the small lamp's state. */
	let testing: Hat | null = $state(null);
	let lampOn = $state(false);
	let lampColor = $state(parseInt(DEFAULT_COLOR.slice(1), 16));
	let timers: ReturnType<typeof setTimeout>[] = [];
	/** The “acender” block whose colour is being mixed, and where its sliders show in the program. */
	let mixing: { block: Block; x: number; y: number } | null = $state(null);
	let preview: HTMLCanvasElement | undefined = $state();
	let tiles: HTMLImageElement | null = $state(null);
	/** Which lamp: its room's name, from the address; its program is kept under it. */
	const lamp = new URLSearchParams(location.search).get('abajur')?.replace(/[^a-z0-9_-]/gi, '') || 'eletronica';

	onMount(() => {
		stacks = readProgram(lamp);
		const image = new Image();
		image.onload = () => (tiles = image);
		image.src = publicUrl('maps/tilesets/furniture.png');
		return () => stopTest();
	});

	function save(): void {
		stacks = stacks.filter((stack) => stack.blocks.length > 0);
		writeProgram(lamp, $state.snapshot(stacks) as Stack[]);
	}

	function newBlock(kind: BlockKind): Block {
		return kind === 'on' ? { kind, color: DEFAULT_COLOR } : { kind };
	}

	const hex = (value: number) => value.toString(16).padStart(2, '0');

	function channels(color: string | undefined): [number, number, number] {
		const value = parseInt((color ?? DEFAULT_COLOR).slice(1), 16);
		return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
	}

	function setChannel(channel: 0 | 1 | 2, value: number): void {
		if (!mixing) {
			return;
		}

		const rgb = channels(mixing.block.color);
		rgb[channel] = value;
		mixing.block.color = `#${rgb.map(hex).join('')}`;
		save();
	}

	function openMixer(event: MouseEvent, block: Block, x: number, y: number): void {
		event.stopPropagation();
		mixing = mixing?.block === block ? null : { block, x, y };
	}

	$effect(() => {
		const width = programWidth;
		const height = programHeight;

		if (width === 0 || height === 0) {
			return;
		}

		for (const stack of stacks) {
			const x = Math.max(0, Math.min(stack.x, width - BLOCK_W - 8));
			const y = Math.max(12, Math.min(stack.y, height - BLOCK_H * stack.blocks.length - 8));

			if (x !== stack.x || y !== stack.y) {
				stack.x = x;
				stack.y = y;
			}
		}
	});

	/** The small lamp of the test, drawn from the map's tiles; when on, its shade tinted like the map's (multiplied by the colour). */
	$effect(() => {
		const canvas = preview;
		const image = tiles;
		const on = lampOn;
		const color = lampColor;
		const context = canvas?.getContext('2d');

		if (!canvas || !image || !context) {
			return;
		}

		context.clearRect(0, 0, 32, 64);
		const first = on ? 2 : 0;
		context.drawImage(image, first * 32, 672, 32, 32, 0, 0, 32, 32);
		context.drawImage(image, (first + 1) * 32, 672, 32, 32, 0, 32, 32, 32);

		if (on) {
			const pixels = context.getImageData(0, 0, 32, 64);
			const tint = [(color >> 16) & 255, (color >> 8) & 255, color & 255];

			for (let index = 0; index < pixels.data.length; index += 4) {
				for (let channel = 0; channel < 3; channel += 1) {
					pixels.data[index + channel] = (pixels.data[index + channel] * tint[channel]) / 255;
				}
			}

			context.putImageData(pixels, 0, 0);
		}
	});

	function workspaceBox(): DOMRect | null {
		return workspace?.getBoundingClientRect() ?? null;
	}

	/** A free spot for a new stack: down the program's left side, then in a second column. */
	function freeSpot(): { x: number; y: number } {
		const box = workspaceBox();
		const height = box?.height ?? 400;

		for (let column = 0; column < 4; column += 1) {
			for (let y = 24; y + BLOCK_H * 2 < height; y += BLOCK_H) {
				const x = 20 + column * (BLOCK_W + 30);
				const taken = stacks.some((stack) => Math.abs(stack.x - x) < BLOCK_W && y + BLOCK_H * 2 > stack.y - 12 && y < stack.y + stack.blocks.length * BLOCK_H + 24);

				if (!taken) {
					return { x, y };
				}
			}
		}

		return { x: 20, y: 24 };
	}

	function addFromPalette(kind: BlockKind): void {
		if (!isHat(kind) && lastStack && stacks.includes(lastStack) && lastStack.blocks.length < MAX_BLOCKS) {
			lastStack.blocks.push(newBlock(kind));
		} else if (stacks.length < MAX_STACKS) {
			const stack = { ...freeSpot(), blocks: [newBlock(kind)] };
			stacks.push(stack);
			lastStack = stacks[stacks.length - 1];
		}

		save();
	}

	function pressPalette(event: PointerEvent, kind: BlockKind): void {
		const target = event.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		startDrag(event, [newBlock(kind)], event.clientX - rect.left, event.clientY - rect.top, 'palette');
	}

	function pressBlock(event: PointerEvent, stack: Stack, index: number): void {
		const target = event.currentTarget as HTMLElement;
		const rect = target.getBoundingClientRect();
		startDrag(event, stack.blocks.slice(index), event.clientX - rect.left, event.clientY - rect.top, { stack, index });
	}

	function startDrag(event: PointerEvent, blocks: Block[], offsetX: number, offsetY: number, from: Drag['from']): void {
		if (event.button !== 0) {
			return;
		}

		// A drag whose release never came (its pointer was lost) is dropped, so it never blocks the next one.
		drag = null;
		event.preventDefault();
		mixing = null;
		const target = event.currentTarget as HTMLElement;

		try {
			target.setPointerCapture(event.pointerId);
		} catch {
			// The pointer is already gone: the window's handlers still follow it.
		}

		drag = { blocks, startX: event.clientX, startY: event.clientY, offsetX, offsetY, x: event.clientX, y: event.clientY, moved: false, from, pointer: event.pointerId };
	}

	function move(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointer) {
			return;
		}

		drag.x = event.clientX;
		drag.y = event.clientY;

		if (!drag.moved && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > DRAG_FROM) {
			// Blocks lifted out of the program stay in place, hidden, until the release: the element pressed must stay, since a touch's
			// events all go to it, and a removed element would never hear the finger lift.
			drag.moved = true;
		}
	}

	/** Whether a block of the program is being dragged, so it shows hidden in its place. */
	function lifted(stack: Stack, index: number): boolean {
		return drag !== null && drag.moved && drag.from !== 'palette' && drag.from.stack === stack && index >= drag.from.index;
	}

	/** The browser took the pointer away (a scroll, a call): the drag is dropped and nothing changes. */
	function cancel(event: PointerEvent): void {
		if (drag && event.pointerId === drag.pointer) {
			drag = null;
		}
	}

	function release(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointer) {
			return;
		}

		const ended = drag;
		drag = null;

		if (!ended.moved) {
			if (ended.from === 'palette') {
				addFromPalette(ended.blocks[0].kind);
			} else {
				lastStack = ended.from.stack;
			}

			return;
		}

		// Blocks lifted out of the program leave their stack now.
		if (ended.from !== 'palette') {
			const { stack, index } = ended.from;
			stack.blocks.splice(index);
			stacks = stacks.filter((entry) => entry.blocks.length > 0);
		}

		const box = workspaceBox();
		const left = ended.x - ended.offsetX - (box?.left ?? 0);
		const top = ended.y - ended.offsetY - (box?.top ?? 0);
		const inside = box !== null && ended.x >= box.left && ended.x <= box.right && ended.y >= box.top && ended.y <= box.bottom;

		if (!inside) {
			// Dropped on the blocks' column or outside the program: deleted.
			save();
			return;
		}

		const target = isHat(ended.blocks[0].kind) ? null : snapTarget(left, top, ended.blocks.length);

		if (target) {
			target.stack.blocks.splice(target.after + 1, 0, ...ended.blocks);
			lastStack = target.stack;
		} else if (stacks.length < MAX_STACKS) {
			const width = box?.width ?? 600;
			const height = box?.height ?? 400;
			const stack = {
				x: Math.round(Math.max(0, Math.min(width - BLOCK_W, left))),
				y: Math.round(Math.max(12, Math.min(height - BLOCK_H * ended.blocks.length, top))),
				blocks: ended.blocks,
			};
			stacks.push(stack);
			lastStack = stacks[stacks.length - 1];
		}

		save();
	}

	/** The slot nearest to (left, top), under one of the program's blocks, if it is close enough and the stack has room. */
	function snapTarget(left: number, top: number, count: number, skip: { stack: Stack; index: number } | null = null): { stack: Stack; after: number } | null {
		let best: { stack: Stack; after: number; distance: number } | null = null;

		for (const stack of stacks) {
			// Blocks being dragged (`skip`) are no slots, and do not count in their stack's size.
			const length = skip?.stack === stack ? skip.index : stack.blocks.length;

			if (length + count > MAX_BLOCKS) {
				continue;
			}

			stack.blocks.slice(0, length).forEach((_, index) => {
				const distance = Math.hypot(left - stack.x, top - (stack.y + (index + 1) * BLOCK_H));

				if (distance < SNAP && (!best || distance < best.distance)) {
					best = { stack, after: index, distance };
				}
			});
		}

		return best ? { stack: (best as { stack: Stack }).stack, after: (best as { after: number }).after } : null;
	}

	/** Where the dragged blocks would snap, drawn as a shadow under the block they would join. */
	const snapShadow = $derived.by(() => {
		if (!drag?.moved || isHat(drag.blocks[0].kind)) {
			return null;
		}

		const box = workspaceBox();

		if (!box) {
			return null;
		}

		const skip = drag.from === 'palette' ? null : drag.from;
		const target = snapTarget(drag.x - drag.offsetX - box.left, drag.y - drag.offsetY - box.top, drag.blocks.length, skip);
		return target ? { x: target.stack.x, y: target.stack.y + (target.after + 1) * BLOCK_H } : null;
	});

	function clearAll(): void {
		mixing = null;
		stacks = [];
		lastStack = null;
		save();
	}

	function stopTest(): void {
		for (const timer of timers) {
			clearTimeout(timer);
		}

		timers = [];
	}

	/** Plays one time of day's program on the small lamp, then calls `next`. */
	function play(hat: Hat, next: () => void): void {
		testing = hat;
		const steps = stepsFor(stacks, hat);
		steps.forEach((step, index) => {
			timers.push(
				setTimeout(() => {
					lampOn = step.on;

					if (step.on) {
						lampColor = step.color;
					}
				}, 300 + index * STEP_MS),
			);
		});
		timers.push(setTimeout(next, 300 + steps.length * STEP_MS + TEST_HOLD));
	}

	/** "parar": the test ends at once and the small lamp goes off. */
	function stop(): void {
		stopTest();
		testing = null;
		lampOn = false;
	}

	function test(): void {
		stopTest();
		lampOn = false;
		// Day, night, day, night… until "parar".
		const cycle = (): void => play('day', () => play('night', cycle));
		cycle();
	}
</script>

{#snippet icon(kind: BlockKind)}
	<svg class="icon" viewBox="0 0 16 16" aria-hidden="true">
		{#if kind === 'day'}
			<circle cx="8" cy="8" r="3.5" fill="#ffe25a" />
			<path d="M8 0.8v2.4M8 12.8v2.4M0.8 8h2.4M12.8 8h2.4M2.9 2.9l1.7 1.7M11.4 11.4l1.7 1.7M2.9 13.1l1.7-1.7M11.4 4.6l1.7-1.7" stroke="#ffe25a" stroke-width="1.6" stroke-linecap="round" />
		{:else if kind === 'night'}
			<path d="M10.5 1.5A6.5 6.5 0 1 0 14.5 11 5.2 5.2 0 0 1 10.5 1.5z" fill="#ffe25a" />
		{:else if kind === 'on'}
			<circle cx="8" cy="6" r="5" fill="#0d0e12" />
			<rect x="5.8" y="10.5" width="4.4" height="4" rx="1" fill="#0d0e12" />
		{:else}
			<circle cx="8" cy="6" r="4.2" fill="none" stroke="#ffffff" stroke-width="1.6" />
			<rect x="5.8" y="10.5" width="4.4" height="4" rx="1" fill="#ffffff" />
		{/if}
	</svg>
{/snippet}

<svelte:window onpointermove={move} onpointerup={release} onpointercancel={cancel} onblur={() => (drag = null)} />

<div class="lamp-editor" class:dragging={drag?.moved}>
	<main>
		<div class="bar">
			<h1>abajur</h1>
			<button type="button" onclick={clearAll} disabled={stacks.length === 0}>limpar</button>
		</div>
		<div class="area">
			<section class="palette" aria-label="blocos">
				<h2>blocos</h2>
				{#each PALETTE as kind (kind)}
					<button type="button" class="block {kind}" class:hat={isHat(kind)} onpointerdown={(event) => pressPalette(event, kind)} onclick={(event) => event.detail === 0 && addFromPalette(kind)}>
						{@render icon(kind)}
						{LABELS[kind]}
					</button>
				{/each}
			</section>
			<section class="program" aria-label="programa do abajur" bind:this={workspace} bind:clientWidth={programWidth} bind:clientHeight={programHeight}>
				<h2>programa do abajur</h2>
				{#if stacks.length === 0 && !drag}
					<p class="empty">Arraste os blocos para cá. Comece por um “quando”.</p>
				{/if}
				{#each stacks as stack, stackIndex (stack)}
					{#each stack.blocks as block, index (index)}
						<div
							class="block placed {block.kind}"
							class:hat={isHat(block.kind)}
							class:loose={!isHat(stack.blocks[0].kind)}
							class:lifted={lifted(stack, index)}
							style="left: {stack.x}px; top: {stack.y + index * BLOCK_H}px; z-index: {stackIndex * 20 + 20 - index};"
							role="button"
							tabindex="-1"
							onpointerdown={(event) => pressBlock(event, stack, index)}
						>
							{@render icon(block.kind)}
							{LABELS[block.kind]}
							{#if block.kind === 'on'}
								<button
									type="button"
									class="swatch"
									style="background: {block.color};"
									aria-label="mudar a cor"
									onpointerdown={(event) => event.stopPropagation()}
									onclick={(event) => openMixer(event, block, stack.x, stack.y + (index + 1) * BLOCK_H + 8)}
								></button>
							{/if}
						</div>
					{/each}
				{/each}
				{#if snapShadow}
					<span class="slot" style="left: {snapShadow.x}px; top: {snapShadow.y}px;"></span>
				{/if}
				{#if mixing}
					{@const rgb = channels(mixing.block.color)}
					<button type="button" class="mixer-backdrop" aria-label="fechar a cor" onclick={() => (mixing = null)}></button>
					<div class="mixer" style="left: {mixing.x}px; top: {mixing.y}px;" role="group" aria-label="cor da luz">
						<span class="mixed" style="background: {mixing.block.color};"></span>
						{#each [['R', 'vermelho', 0], ['G', 'verde', 1], ['B', 'azul', 2]] as const as [letter, name, channel] (letter)}
							<label class="channel {letter}">
								<span aria-hidden="true">{letter}</span>
								<input type="range" min="0" max="255" value={rgb[channel]} aria-label={name} oninput={(event) => setChannel(channel, Number(event.currentTarget.value))} />
							</label>
						{/each}
						<button type="button" class="done" onclick={() => (mixing = null)}>ok</button>
					</div>
				{/if}
			</section>
			<section class="tester" aria-label="teste do abajur">
				<h2>teste</h2>
				<div class="preview" class:night={testing === 'night'} class:day={testing === 'day'} aria-live="polite">
					<span class="time">
						{#if testing === 'day'}
							<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></svg>
							dia
						{:else if testing === 'night'}
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15A8 8 0 1 1 9 4a7 7 0 0 0 11 11z" /></svg>
							noite
						{/if}
					</span>
					<span class="lamp" class:on={lampOn} style="--glow: #{lampColor.toString(16).padStart(6, '0')};">
						<canvas bind:this={preview} width="32" height="64" role="img" aria-label={lampOn ? 'abajur aceso' : 'abajur apagado'}></canvas>
					</span>
				</div>
				<button type="button" class="test" class:stop={testing !== null} onclick={testing === null ? test : stop}>{testing === null ? 'testar' : 'parar'}</button>
			</section>
		</div>
		<p class="caption">Arraste um bloco de volta para a esquerda para apagar.</p>
	</main>
	{#if drag?.moved}
		<div class="floating" style="left: {drag.x - drag.offsetX}px; top: {drag.y - drag.offsetY}px;">
			{#each drag.blocks as block, index (index)}
				<span class="block {block.kind}" class:hat={isHat(block.kind)} style="top: {index * BLOCK_H}px; z-index: {20 - index};">
					{@render icon(block.kind)}
					{LABELS[block.kind]}
					{#if block.kind === 'on'}<span class="swatch" style="background: {block.color};"></span>{/if}
				</span>
			{/each}
		</div>
	{/if}
</div>

<style>
	.lamp-editor {
		position: fixed;
		inset: 0;
		display: flex;
		background: #b4b4c7;
		color: var(--color-fg);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
		user-select: none;
		-webkit-user-select: none;
	}

	.dragging {
		cursor: grabbing;
	}

	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		padding: var(--space-3);
		gap: var(--space-2);
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	h1 {
		margin: 0 auto 0 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	h2 {
		margin: 0 0 var(--space-2);
		font-family: var(--font-label);
		font-size: 11px;
		font-weight: var(--weight-regular);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	.bar button {
		padding: var(--space-1) var(--space-3);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	.test.stop {
		background: #e2363a;
	}

	/* On a large screen "testar" stands at the top of its column, under the title; on a phone, under the lamp. */
	.tester h2 {
		order: -2;
	}

	.tester .test {
		order: -1;
	}

	.bar button:disabled {
		opacity: 0.5;
		cursor: default;
	}

	/* The test column, right of the program: the lamp on a sky that turns to day or night, and "testar" under it. */
	.tester {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		width: 190px;
		flex: none;
		background: #ecebf4;
	}

	/* "testar" is green; while the test plays it turns red and says "parar". */
	.test {
		padding: var(--space-1) var(--space-3);
		background: #2a9d4b;
		color: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	.preview {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 36px var(--space-3) var(--space-3);
		background: #eeeade;
		border: var(--stroke-button) solid var(--color-border);
		overflow: hidden;
		transition: background 0.3s;
	}

	.preview.day {
		background: #cdebfb;
	}

	.preview.night {
		background: #1a2050;
		color: var(--color-white);
	}

	/* The lamp large in the middle of the sky, with room around it (keeping its 1 : 2 shape); when on, a round light of its colour behind it. */
	.lamp {
		position: relative;
		width: 60%;
		height: 60%;
	}

	.lamp canvas {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		image-rendering: pixelated;
	}

	.lamp.on::before {
		content: '';
		position: absolute;
		left: -80%;
		top: -12%;
		width: 260%;
		height: 90%;
		background: radial-gradient(closest-side, var(--glow), transparent);
		opacity: 0.7;
	}

	.time {
		position: absolute;
		top: var(--space-2);
		left: var(--space-2);
		display: flex;
		align-items: center;
		gap: 4px;
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
	}

	.time svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}

	.area {
		flex: 1;
		display: flex;
		gap: var(--space-2);
		min-height: 0;
	}

	.palette,
	.program,
	.tester {
		position: relative;
		padding: var(--space-2) var(--space-3);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
	}

	.palette {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		width: 220px;
		flex: none;
		background: #ecebf4;
		overflow: hidden;
	}

	.program {
		flex: 1;
		min-width: 0;
		background: var(--color-white);
		overflow: hidden;
		touch-action: none;
	}

	.empty {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		margin: 0;
		padding: var(--space-3);
		color: #8e8a99;
		text-align: center;
	}

	/*
	 * A block, style 3 of `design/eletronica/propostas/3-blocos.png`: a rounded box with an icon, a round knob under it
	 * that sits on the block below, and a soft shadow; a hat has a round dome on top. Upper blocks are drawn over lower
	 * ones, so each knob shows.
	 */
	.block {
		position: relative;
		display: flex;
		align-items: center;
		gap: 8px;
		box-sizing: border-box;
		width: 196px;
		height: 40px;
		padding: 0 12px;
		border: none;
		border-radius: 10px;
		box-shadow: 2px 4px 0 rgba(13, 14, 18, 0.16);
		color: var(--color-white);
		font-family: var(--font-subheading);
		font-size: 15px;
		font-weight: var(--weight-bold);
		text-align: left;
		white-space: nowrap;
		cursor: grab;
		touch-action: none;
	}

	.block::after {
		content: '';
		position: absolute;
		left: 18px;
		bottom: -6px;
		width: 16px;
		height: 12px;
		background: inherit;
		border-radius: 50%;
		z-index: 1;
	}

	.block.hat {
		margin-top: 14px;
		border-top-left-radius: 0;
	}

	.block.hat::before {
		content: '';
		position: absolute;
		left: 0;
		top: -12px;
		width: 96px;
		height: 24px;
		background: inherit;
		border-radius: 48px 48px 0 0 / 24px 24px 0 0;
		z-index: -1;
	}

	/* Each block of the left column is its own layer, so a hat's dome shows over the column. */
	.palette .block {
		z-index: 0;
	}

	.icon {
		flex: none;
		width: 16px;
		height: 16px;
	}

	.block.day {
		background: #0254ff;
	}

	.block.night {
		background: #2a246e;
	}

	.block.on {
		background: var(--color-yellow);
		color: var(--color-fg-strong);
	}

	.block.off {
		background: #5c6070;
	}

	.placed {
		position: absolute;
		margin: 0;
	}

	/* The colour of an “acender” block, a round swatch at its right end; a tap opens the mixer. */
	.swatch {
		position: absolute;
		right: 8px;
		top: 8px;
		width: 24px;
		height: 24px;
		box-sizing: border-box;
		padding: 0;
		border: 3px solid var(--color-white);
		border-radius: 50%;
		box-shadow: 0 0 0 1px rgba(13, 14, 18, 0.25);
		cursor: pointer;
	}

	/* The colour mixer: the colour, then a slider for each of red, green and blue. */
	.mixer {
		position: absolute;
		z-index: 500;
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: 6px 10px;
		width: 220px;
		padding: var(--space-2);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
	}

	.mixed {
		grid-column: 1 / -1;
		height: 22px;
		border: 2px solid var(--color-border);
	}

	.channel {
		display: contents;
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
	}

	.channel input {
		width: 100%;
	}

	.channel.R input {
		accent-color: #e2363a;
	}

	.channel.G input {
		accent-color: #2a9d4b;
	}

	.channel.B input {
		accent-color: var(--color-blue);
	}

	.done {
		grid-column: 1 / -1;
		justify-self: end;
		padding: 2px var(--space-3);
		background: var(--color-purple);
		color: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	.placed.hat {
		margin-top: 0;
	}

	/* Blocks being dragged keep their place, hidden, until they are dropped. */
	.placed.lifted {
		visibility: hidden;
	}

	/* Blocks without a "quando" on top do not run: they show faded. */
	.placed.loose {
		opacity: 0.6;
	}

	.slot {
		position: absolute;
		width: 196px;
		height: 40px;
		border-radius: 10px;
		background: rgba(13, 14, 18, 0.12);
		border: 2px dashed rgba(13, 14, 18, 0.35);
		box-sizing: border-box;
		pointer-events: none;
	}

	.floating {
		position: fixed;
		z-index: 100;
		pointer-events: none;
		filter: drop-shadow(3px 5px 0 rgba(13, 14, 18, 0.2));
	}

	.floating .block {
		position: absolute;
		left: 0;
		margin: 0;
	}

	.caption {
		margin: 0;
		text-align: center;
		font-size: var(--text-body-sm);
	}

	button:focus-visible {
		outline: 3px solid var(--color-border);
		outline-offset: 2px;
	}

	/* Short screens (a phone on its side): a narrower blocks column and a smaller lamp strip. */
	@media (max-height: 480px) {
		main {
			padding: var(--space-2);
		}

		.palette {
			width: 208px;
			gap: 6px;
		}

		.tester {
			width: 130px;
		}

		.tester .test {
			order: 1;
		}

		/* On a phone the lamp fills the sky, as tall as it allows. */
		.preview {
			justify-content: flex-end;
			padding: var(--space-2) var(--space-2) 12px;
		}

		.lamp {
			width: 100%;
			height: calc(100% - 28px);
		}
	}

	/* The colour mixer's backdrop shows only on small screens, where the mixer opens as a window over everything. */
	.mixer-backdrop {
		display: none;
	}

	@media (max-height: 480px), (max-width: 700px) {
		.mixer-backdrop {
			display: block;
			position: fixed;
			inset: 0;
			z-index: 999;
			padding: 0;
			border: none;
			background: rgba(13, 14, 18, 0.45);
			cursor: default;
		}

		.mixer {
			position: fixed;
			left: 50% !important;
			top: 50% !important;
			z-index: 1000;
			width: min(320px, calc(100vw - 32px));
			transform: translate(-50%, -50%);
			box-shadow: 8px 8px 0 rgba(13, 14, 18, 0.35);
		}

		.mixer .mixed {
			height: 32px;
		}

		.channel input {
			height: 28px;
		}

		.caption {
			display: none;
		}
	}
</style>
