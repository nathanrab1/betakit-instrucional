<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { COLUMNS, ROWS, THREADS, emptyCells, readEmbroidery, sampleCells, writeEmbroidery } from '../embroidery/embroideryStore';
	import { DRESS_MESSAGE, GARMENT, KNITS, drawGarment, saveMannequin, type DressMessage } from '../embroidery/garment';

	/** A stitch's side, in px: it grows to fill the screen, between these limits. */
	const CELL_MAX = 80;
	const CELL_MIN = 12;
	const INK = '#0D0E12';

	// The last embroidery made in this browser, or a small heart the first time.
	let cells = $state(readEmbroidery() ?? sampleCells());
	let thread = $state(0);
	let cell = $state(28);
	/** The keyboard's needle: the stitch the arrow keys move and Space or Enter sews. */
	let cursor = $state(Math.floor(ROWS / 2) * COLUMNS + Math.floor(COLUMNS / 2));
	let focused = $state(false);
	let stage: HTMLDivElement | undefined = $state();
	let fabric: SVGSVGElement | undefined = $state();
	let helpOpen = $state(false);
	let helpButton: HTMLButtonElement | undefined = $state();
	let helpCard: HTMLElement | undefined = $state();
	/** The “vestir no manequim” card: open, the knit colour chosen, its preview canvas, and its button. */
	let dressOpen = $state(false);
	let knit = $state(0);
	let preview: HTMLCanvasElement | undefined = $state();
	let dressButton: HTMLButtonElement | undefined = $state();
	let dressCard: HTMLElement | undefined = $state();
	let dressed = $state(false);
	let dressedNote: HTMLParagraphElement | undefined = $state();
	/** Sizes the stitches to the stage; set on mount. */
	let refit: () => void = () => {};

	// The note above the fabric takes room from it: size the stitches again when it comes and goes.
	$effect(() => {
		void dressed;
		void tick().then(() => refit());
	});
	const stitched = $derived(cells.some((cell) => cell >= 0));
	/** While a finger or the mouse is down: whether this drag sews or unpicks, decided by the first stitch it touches. */
	let dragMode: 'sew' | 'unpick' | null = null;
	let dragPointer = -1;

	// Every change is kept at once.
	$effect(() => {
		writeEmbroidery($state.snapshot(cells));
	});

	const indices = Array.from({ length: COLUMNS * ROWS }, (_, index) => index);

	/** Sews with the chosen thread, or unpicks a stitch already in that thread. */
	function toggle(index: number): 'sew' | 'unpick' {
		const mode = cells[index] === thread ? 'unpick' : 'sew';
		apply(index, mode);
		return mode;
	}

	function apply(index: number, mode: 'sew' | 'unpick'): void {
		const next = mode === 'sew' ? thread : -1;

		if (cells[index] !== next) {
			cells[index] = next;
		}
	}

	function cellAt(event: PointerEvent): number {
		if (!fabric) {
			return -1;
		}

		const box = fabric.getBoundingClientRect();
		const column = Math.floor(((event.clientX - box.left) / box.width) * COLUMNS);
		const row = Math.floor(((event.clientY - box.top) / box.height) * ROWS);

		if (column < 0 || column >= COLUMNS || row < 0 || row >= ROWS) {
			return -1;
		}

		return row * COLUMNS + column;
	}

	function onDown(event: PointerEvent): void {
		if (event.button !== 0 || dragPointer !== -1) {
			return;
		}

		const index = cellAt(event);

		if (index < 0) {
			return;
		}

		event.preventDefault();
		dragPointer = event.pointerId;
		fabric?.setPointerCapture(event.pointerId);
		cursor = index;
		dragMode = toggle(index);
	}

	function onMove(event: PointerEvent): void {
		if (event.pointerId !== dragPointer || !dragMode) {
			return;
		}

		const index = cellAt(event);

		if (index >= 0) {
			apply(index, dragMode);
		}
	}

	function onUp(event: PointerEvent): void {
		if (event.pointerId !== dragPointer) {
			return;
		}

		dragPointer = -1;
		dragMode = null;
	}

	/** On the fabric: the arrow keys move the needle, Space or Enter sews there. */
	function onFabricKey(event: KeyboardEvent): void {
		const column = cursor % COLUMNS;
		const row = Math.floor(cursor / COLUMNS);
		const moves: Record<string, [number, number]> = {
			ArrowLeft: [-1, 0],
			ArrowRight: [1, 0],
			ArrowUp: [0, -1],
			ArrowDown: [0, 1],
		};
		const move = moves[event.key];

		if (move) {
			event.preventDefault();
			const nextColumn = Math.min(COLUMNS - 1, Math.max(0, column + move[0]));
			const nextRow = Math.min(ROWS - 1, Math.max(0, row + move[1]));
			cursor = nextRow * COLUMNS + nextColumn;
			return;
		}

		if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
			event.preventDefault();
			toggle(cursor);
		}
	}

	function clear(): void {
		cells = emptyCells();
	}

	// The preview follows the knit colour and the embroidery.
	$effect(() => {
		const context = preview?.getContext('2d');

		if (context && dressOpen) {
			drawGarment(context, KNITS[knit].color, $state.snapshot(cells));
		}
	});

	function openDress(): void {
		helpOpen = false;
		dressed = false;
		dressOpen = !dressOpen;
	}

	function closeDress(): void {
		dressOpen = false;
		dressButton?.focus();
	}

	/** Puts the knit on the mannequin: kept in this browser, and inside the map sent there, which closes this screen. */
	function dress(): void {
		const canvas = document.createElement('canvas');
		canvas.width = GARMENT.width;
		canvas.height = GARMENT.height;
		const context = canvas.getContext('2d');

		if (!context) {
			return;
		}

		drawGarment(context, KNITS[knit].color, $state.snapshot(cells));
		const image = canvas.toDataURL('image/png');
		saveMannequin(image);
		dressOpen = false;
		dressed = true;

		if (window.parent !== window) {
			const message: DressMessage = { type: DRESS_MESSAGE, image };
			window.parent.postMessage(message, window.location.origin);
		}
	}

	function closeHelp(): void {
		helpOpen = false;
		helpButton?.focus();
	}

	/** A click outside a card and its button closes the card. */
	function onPointer(event: PointerEvent): void {
		if (!(event.target instanceof Node)) {
			return;
		}

		if (helpOpen && !helpCard?.contains(event.target) && !helpButton?.contains(event.target)) {
			helpOpen = false;
		}

		if (dressOpen && !dressCard?.contains(event.target) && !dressButton?.contains(event.target)) {
			dressOpen = false;
		}
	}

	function onKey(event: KeyboardEvent): void {
		if (event.key === 'Escape' && helpOpen) {
			event.preventDefault();
			closeHelp();
		} else if (event.key === 'Escape' && dressOpen) {
			event.preventDefault();
			closeDress();
		}
	}

	/** The cross of one stitch, in its cell: two diagonals, ink under the thread so even white shows on the fabric. */
	function cross(index: number): string {
		const x = (index % COLUMNS) * cell;
		const y = Math.floor(index / COLUMNS) * cell;
		const inset = Math.max(2, cell * 0.16);
		const a = `M${x + inset} ${y + inset}L${x + cell - inset} ${y + cell - inset}`;
		const b = `M${x + cell - inset} ${y + inset}L${x + inset} ${y + cell - inset}`;
		return `${a}${b}`;
	}

	onMount(() => {
		const fit = (): void => {
			if (!stage) {
				return;
			}

			const style = getComputedStyle(stage);
			const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 12;
			// Room below the fabric for “vestir no manequim” and the gap above it.
			const gap = parseFloat(style.rowGap || '0');
			const below = (dressButton?.offsetHeight ?? 44) + gap + (dressedNote ? dressedNote.offsetHeight + gap : 0);
			const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 12 - below;
			cell = Math.floor(Math.max(CELL_MIN, Math.min(CELL_MAX, width / COLUMNS, height / ROWS)));
		};

		refit = fit;
		const observer = new ResizeObserver(fit);

		if (stage) {
			observer.observe(stage);
		}

		fit();
		return () => observer.disconnect();
	});
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} />

<main class="embroidery">
	<header class="bar">
		<h1>bordado em ponto-cruz</h1>
		<button
			type="button"
			class="help-toggle"
			bind:this={helpButton}
			aria-expanded={helpOpen}
			aria-controls="embroidery-help"
			onclick={() => {
				dressOpen = false;
				helpOpen = !helpOpen;
			}}
		>
			como usar
		</button>
		<div class="threads" role="radiogroup" aria-label="Cor da linha">
			{#each THREADS as entry, index (entry.name)}
				<button
					type="button"
					class="thread"
					role="radio"
					aria-checked={thread === index}
					aria-label="Linha {entry.name}"
					style:--thread={entry.color}
					onclick={() => (thread = index)}
				></button>
			{/each}
		</div>
		<button type="button" onclick={clear}>limpar</button>
	</header>

	<div class="stage" bind:this={stage}>
		<section class="help" id="embroidery-help" bind:this={helpCard} hidden={!helpOpen} aria-labelledby="embroidery-help-title">
			<div class="help-head">
				<h2 id="embroidery-help-title">Como bordar</h2>
				<button type="button" class="small" aria-label="Fechar" onclick={closeHelp}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			<ol>
				<li>Escolha a <b>cor da linha</b> nas bolinhas lá em cima.</li>
				<li>Toque num <b>quadradinho do tecido</b> para dar um ponto em X. Arraste para bordar vários de uma vez.</li>
				<li>Tocar num ponto da <b>mesma cor</b> desmancha o ponto. Arrastando a partir dele, desmancha vários.</li>
				<li><b>limpar</b> desmancha o bordado inteiro.</li>
			</ol>
			<p>O seu bordado fica salvo neste navegador.</p>
		</section>
		<section class="help dress" id="embroidery-dress" bind:this={dressCard} hidden={!dressOpen} aria-labelledby="embroidery-dress-title">
			<div class="help-head">
				<h2 id="embroidery-dress-title">Vestir no manequim</h2>
				<button type="button" class="small" aria-label="Fechar" onclick={closeDress}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			<p class="dress-lead">O seu bordado vira a estampa de uma malha. Escolha a cor da malha:</p>
			<div class="dress-body">
				<canvas class="garment" bind:this={preview} width={GARMENT.width} height={GARMENT.height} aria-label="Prévia da malha com o bordado"></canvas>
				<div class="knits" role="radiogroup" aria-label="Cor da malha">
					{#each KNITS as entry, index (entry.name)}
						<button
							type="button"
							class="knit"
							role="radio"
							aria-checked={knit === index}
							style:--knit={entry.color}
							onclick={() => (knit = index)}
						>
							<span aria-hidden="true"></span>
							{entry.name}
						</button>
					{/each}
				</div>
			</div>
			<button type="button" class="primary dress-go" onclick={dress}>vestir</button>
		</section>
		{#if dressed}
			<p class="dressed" role="status" bind:this={dressedNote}>A malha está no manequim, ao lado da máquina.</p>
		{/if}
		<svg
			class="fabric"
			class:focused
			bind:this={fabric}
			width={COLUMNS * cell}
			height={ROWS * cell}
			viewBox="0 0 {COLUMNS * cell} {ROWS * cell}"
			role="application"
			aria-label="Tecido de bordado, {COLUMNS} por {ROWS} pontos. Setas movem a agulha, espaço borda."
			tabindex="0"
			onpointerdown={onDown}
			onpointermove={onMove}
			onpointerup={onUp}
			onpointercancel={onUp}
			onkeydown={onFabricKey}
			onfocus={() => (focused = true)}
			onblur={() => (focused = false)}
		>
			<defs>
				<pattern id="aida" width={cell} height={cell} patternUnits="userSpaceOnUse">
					<rect width={cell} height={cell} fill="#F4F1E8" />
					<rect x="0" y="0" width={cell} height="1" fill="#E2DCCB" />
					<rect x="0" y="0" width="1" height={cell} fill="#E2DCCB" />
					<rect x="0" y="0" width={Math.max(2, cell * 0.1)} height={Math.max(2, cell * 0.1)} fill="#C9C1AA" />
				</pattern>
			</defs>
			<rect width={COLUMNS * cell} height={ROWS * cell} fill="url(#aida)" />
			{#each indices as index (index)}
				{#if cells[index] >= 0}
					<path d={cross(index)} stroke={INK} stroke-width={Math.max(3, cell * 0.3)} stroke-linecap="round" />
					<path d={cross(index)} stroke={THREADS[cells[index]].color} stroke-width={Math.max(1.5, cell * 0.18)} stroke-linecap="round" />
				{/if}
			{/each}
			{#if focused}
				<rect
					class="needle"
					x={(cursor % COLUMNS) * cell + 1}
					y={Math.floor(cursor / COLUMNS) * cell + 1}
					width={cell - 2}
					height={cell - 2}
				/>
			{/if}
		</svg>
		<button
			type="button"
			class="primary dress-open"
			bind:this={dressButton}
			disabled={!stitched}
			aria-expanded={dressOpen}
			aria-controls="embroidery-dress"
			onclick={openDress}
		>
			vestir no manequim
		</button>
	</div>
</main>

<style>
	:global(html),
	:global(body) {
		height: 100%;
	}

	.embroidery {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		height: 100%;
		color: var(--color-fg);
		font-family: var(--font-body);
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		background: var(--color-bg-brand);
		border-bottom: var(--stroke-button) solid var(--color-border);
	}

	h1 {
		margin: 0;
		color: var(--color-fg-on-brand);
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
	}

	/* “como usar” sits right after the title; everything after it goes to the right. */
	.help-toggle {
		margin-right: auto;
	}

	/* The swatches sit on a yellow strip, like the bar's buttons, so the purple thread shows on the purple bar. */
	.threads {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-2);
		background: var(--color-bg-highlight);
		border: var(--stroke-button) solid var(--color-border);
	}

	button {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: 44px;
		padding: var(--space-2) var(--space-4);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	button:hover {
		transform: translateY(var(--motion-hover-offset));
	}

	button:active {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	button:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.bar button:focus-visible {
		outline-color: var(--color-white);
	}

	button svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linejoin: round;
	}

	.small {
		width: 44px;
		padding: 0;
	}

	/* A spool of thread: a round swatch; the chosen one is ringed in the brand's purple, which shows on the yellow strip. */
	.thread {
		width: 36px;
		min-height: 36px;
		height: 36px;
		padding: 0;
		background: var(--thread);
		border-radius: 50%;
	}

	.thread[aria-checked='true'] {
		outline: var(--stroke-button) solid var(--color-bg-brand);
		outline-offset: 2px;
		box-shadow: none;
	}

	/* Every button of the bar and of the “como usar” card is the brand's yellow, like the beat maker's. */
	.bar button:not(.thread),
	.help:not(.dress) button,
	.primary {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	button:disabled {
		opacity: 0.45;
		box-shadow: none;
		cursor: default;
		transform: none;
	}

	.dress-lead {
		margin: 0 0 var(--space-3) !important;
		font-size: var(--text-body-md) !important;
	}

	.dress-body {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: var(--space-4);
	}

	/* The preview, enlarged eight times with hard pixels, on the fabric's cream. */
	.garment {
		width: 180px;
		height: 156px;
		padding: var(--space-2);
		background: #F4F1E8;
		border: var(--stroke-button) solid var(--color-border);
		image-rendering: pixelated;
	}

	.knits {
		display: grid;
		grid-template-columns: repeat(2, auto);
		gap: var(--space-2);
	}

	.knit {
		justify-content: flex-start;
		min-height: 36px;
		padding: var(--space-1) var(--space-3);
		font-size: var(--text-body-sm);
	}

	.knit span {
		width: 18px;
		height: 18px;
		background: var(--knit);
		border: var(--stroke-1) solid var(--color-border);
	}

	.knit[aria-checked='true'] {
		outline: var(--stroke-button) solid var(--color-yellow);
		outline-offset: 2px;
		box-shadow: none;
	}

	.dress-go {
		margin-top: var(--space-4);
		min-width: 120px;
	}

	/* Above the fabric, in the column, so it never covers the stitches. */
	.dressed {
		flex: none;
		margin: 0;
		padding: var(--space-1) var(--space-3);
		background: var(--color-yellow);
		border: var(--stroke-button) solid var(--color-border);
		color: var(--color-fg-strong);
		font-weight: var(--weight-bold);
		font-size: var(--text-body-sm);
	}

	.stage {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		align-items: center;
		justify-content: center;
		min-height: 0;
		padding: var(--space-5);
		overflow: hidden;
	}

	.fabric {
		display: block;
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		touch-action: none;
		cursor: crosshair;
		user-select: none;
	}

	.fabric:focus {
		outline: none;
	}

	.fabric.focused {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.needle {
		fill: none;
		stroke: var(--color-yellow);
		stroke-width: 3;
		pointer-events: none;
	}

	/* The card opens over the fabric and stays until closed. */
	.help {
		position: absolute;
		z-index: 2;
		top: var(--space-3);
		left: 50%;
		transform: translateX(-50%);
		box-sizing: border-box;
		width: min(560px, calc(100% - 2 * var(--space-4)));
		max-height: calc(100% - 2 * var(--space-3));
		overflow: auto;
		padding: var(--space-4) var(--space-5);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		color: var(--color-fg);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	.help[hidden] {
		display: none;
	}

	.help-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
	}

	.help h2 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
	}

	.help ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-left: var(--space-5);
	}

	.help b {
		color: var(--color-fg-strong);
	}

	.help p {
		margin: var(--space-3) 0 0;
		font-size: var(--text-body-sm);
	}

	@media (max-height: 500px) {
		.bar {
			gap: var(--space-2);
			padding: var(--space-2) var(--space-3);
		}

		h1 {
			font-size: var(--text-body-md);
		}

		button {
			min-height: 32px;
			padding: var(--space-1) var(--space-3);
			font-size: var(--text-body-sm);
		}

		.small {
			width: 32px;
		}

		.thread {
			width: 28px;
			min-height: 28px;
			height: 28px;
		}

		.stage {
			padding: var(--space-3);
		}

		.help {
			padding: var(--space-3) var(--space-4);
			font-size: var(--text-body-sm);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button:hover,
		button:active {
			transform: none;
		}
	}
</style>
