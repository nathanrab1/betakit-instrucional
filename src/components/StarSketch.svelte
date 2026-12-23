<script lang="ts">
	import { onMount } from 'svelte';
	import { markPart } from '../badges/badgeStore';
	import { PixelCanvas, loop } from '../games/canvas';
	import { HEIGHT, WIDTH, drawSky, starAt, type Line } from '../stars/sky';
	import { MAX_KEPT, MAX_NAME, readConstellations, writeConstellations, type Constellation } from '../stars/constellationStore';

	let stage: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	/** The constellations kept in this browser, the lines of the one being drawn and the name typed for it. */
	let kept: Constellation[] = $state([]);
	let lines: Line[] = $state([]);
	let name = $state('');
	/** The star the next line starts from, the star under the mouse, and the kept constellation picked to see. */
	let pen: number | null = $state(null);
	let hover: number | null = $state(null);
	let picked: number | null = $state(null);
	let ready = $state(false);

	const full = $derived(kept.length >= MAX_KEPT);

	function same(a: Line, b: Line): boolean {
		return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
	}

	/**
	 * A tap on a star puts the pen on it, or draws a line to it from the pen's star and moves the pen there; a tap on
	 * the pen's star or on the empty sky lifts the pen, so the next line can start somewhere else.
	 */
	function tap(x: number, y: number): void {
		const star = starAt(x, y);
		picked = null;

		if (star === null || star === pen) {
			pen = null;
			return;
		}

		if (pen !== null) {
			const line: Line = [pen, star];

			if (!lines.some((other) => same(other, line))) {
				lines = [...lines, line];
			}
		}

		pen = star;
	}

	function undo(): void {
		const last = lines[lines.length - 1];

		if (last) {
			lines = lines.slice(0, -1);
			pen = last[0];
		}
	}

	function clear(): void {
		lines = [];
		pen = null;
	}

	function keep(): void {
		if (lines.length === 0 || full) {
			return;
		}

		const title = name.trim().slice(0, MAX_NAME) || `Constelação ${kept.length + 1}`;
		kept = [...kept, { name: title, lines: [...lines] }];
		writeConstellations(kept);
		markPart('constellation');
		picked = kept.length - 1;
		lines = [];
		pen = null;
		name = '';
	}

	/** Removes the constellation picked in the list. */
	function forget(): void {
		if (picked === null) {
			return;
		}

		const index = picked;
		kept = kept.filter((_, other) => other !== index);
		writeConstellations(kept);
		picked = null;
	}

	onMount(() => {
		if (!canvas || !stage) {
			return;
		}

		kept = readConstellations();
		ready = true;
		const view = new PixelCanvas(canvas, WIDTH, HEIGHT, true);
		const resize = new ResizeObserver(() => view.fit());
		resize.observe(stage);
		const field = canvas;

		const onPointerDown = (event: PointerEvent) => {
			event.preventDefault();
			const point = view.toLogical(event.clientX, event.clientY);
			tap(point.x, point.y);
		};

		const onPointerMove = (event: PointerEvent) => {
			if (event.pointerType === 'mouse') {
				const point = view.toLogical(event.clientX, event.clientY);
				hover = starAt(point.x, point.y);
			}
		};

		const onPointerLeave = () => {
			hover = null;
		};

		field.addEventListener('pointerdown', onPointerDown);
		field.addEventListener('pointermove', onPointerMove);
		field.addEventListener('pointerleave', onPointerLeave);
		let clock = 0;

		const stop = loop((seconds) => {
			clock += seconds;
			drawSky(view, { kept, lines, pen, hover, picked, clock });
			field.style.cursor = hover !== null ? 'pointer' : 'crosshair';
		});

		return () => {
			stop();
			resize.disconnect();
			field.removeEventListener('pointerdown', onPointerDown);
			field.removeEventListener('pointermove', onPointerMove);
			field.removeEventListener('pointerleave', onPointerLeave);
		};
	});
</script>

<div class="sky">
	<main>
		<div class="bar">
			<h1>telescópio</h1>
			<form
				class="tools"
				onsubmit={(event) => {
					event.preventDefault();
					keep();
				}}
			>
				<button type="button" onclick={undo} disabled={lines.length === 0}>desfazer</button>
				<button type="button" onclick={clear} disabled={lines.length === 0 && pen === null}>limpar</button>
				<input bind:value={name} maxlength={MAX_NAME} placeholder="Constelação {kept.length + 1}" autocomplete="off" aria-label="nome da constelação" />
				<button type="submit" disabled={lines.length === 0 || full}>guardar no céu</button>
			</form>
			<div class="kept">
				<!-- The kept constellations in a list: picking one lights it up in yellow and shows the button that erases it. -->
				<select
					aria-label="constelações guardadas"
					disabled={!ready || kept.length === 0}
					value={picked === null ? '' : String(picked)}
					onchange={(event) => {
						const value = event.currentTarget.value;
						picked = value === '' ? null : Number(value);
					}}
				>
					<option value="">no céu: {kept.length}</option>
					{#each kept as constellation, index (index)}
						<option value={String(index)}>{constellation.name}</option>
					{/each}
				</select>
				{#if picked !== null}
					<button type="button" onclick={forget}>apagar</button>
				{/if}
			</div>
		</div>
		<div class="stage" bind:this={stage}>
			<canvas bind:this={canvas} tabindex="-1" aria-label="telescópio: um céu de noite cheio de estrelas, para ligar umas às outras e criar uma constelação"></canvas>
		</div>
		<p class="hint">
			{#if full}
				O céu está cheio: escolha uma constelação na lista e apague para guardar outra.
			{:else}
				Toque numa estrela e depois em outra para ligar as duas; toque no céu vazio para começar em outro lugar. Fica guardado neste navegador.
			{/if}
		</p>
	</main>
</div>

<style>
	.sky {
		position: fixed;
		inset: 0;
		display: flex;
		/* The cool gray of the beat maker, the embroidery and the garden games. */
		background: #B4B4C7;
		color: var(--color-fg);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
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

	h1 {
		margin: 0 var(--space-2) 0 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	/* Everything but the sky on one line at the top, so the sky takes all the height left. */
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.tools,
	.kept {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}

	.kept {
		margin-left: auto;
	}

	.stage {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}

	canvas {
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		touch-action: none;
		outline: none;
	}

	button,
	input,
	select {
		box-sizing: border-box;
		min-height: 36px;
		padding: var(--space-1) var(--space-3);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		line-height: var(--leading-none);
	}

	/* Every button is the same yellow, as in the beat maker's bar. */
	button {
		background: var(--color-bg-highlight);
		box-shadow: var(--shadow-hard-sm);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	button:active {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	button:disabled {
		opacity: 0.45;
		cursor: default;
		box-shadow: none;
		transform: none;
	}

	button:focus-visible,
	input:focus-visible,
	select:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	input {
		width: 12rem;
		background: var(--color-white);
		font-family: var(--font-body);
	}

	select {
		max-width: 14rem;
		background: #D9CCF5;
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	select:disabled {
		cursor: default;
		opacity: 0.7;
	}

	.hint {
		margin: 0;
		font-size: 12px;
		line-height: 1.35;
		text-align: center;
	}

	/* A short screen, such as a phone held sideways: the controls in a column on the left, the sky on the right. */
	@media (max-height: 480px) {
		main {
			display: grid;
			grid-template-columns: minmax(0, 12rem) minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
			gap: var(--space-2);
			padding: var(--space-2);
		}

		.bar {
			flex-direction: column;
			align-items: stretch;
			flex-wrap: nowrap;
		}

		h1 {
			font-size: var(--text-body-lg);
		}

		.tools {
			flex-wrap: wrap;
		}

		.tools input {
			order: -1;
			flex: 1 1 100%;
			width: auto;
		}

		.tools button[type='submit'] {
			flex: 1 1 100%;
		}

		.kept {
			margin: 0;
		}

		.kept select {
			flex: 1;
			max-width: none;
			min-width: 0;
		}

		button,
		input,
		select {
			min-height: 30px;
			padding: 2px var(--space-2);
			font-size: 12px;
		}

		.stage {
			grid-column: 2;
			grid-row: 1 / span 2;
		}

		.hint {
			grid-column: 1;
			grid-row: 2;
			text-align: left;
		}
	}
</style>
