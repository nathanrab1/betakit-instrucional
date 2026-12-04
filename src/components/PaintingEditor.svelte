<script lang="ts">
	import { onMount } from 'svelte';
	import { HANG_MESSAGE, PAINTING_MESSAGE, type HangMessage, type PaintingMessage } from '../painting/paintingMessage';
	import { loadEasel, loadWall } from '../painting/paintingStore';
	import { FRAME, FRAME_TOP, NAIL, drawFrame, readGalleryWall, slotCenter } from '../painting/galleryWall';
	import { publicUrl } from '../lib/publicUrl';

	/** The painting is pixel art: 18 by 24 squares, portrait, 3 by 4. */
	const COLS = 18;
	const ROWS = 24;
	/** Screen pixels per square in the editor's canvas, and in the downloaded PNG. */
	const SCALE = 20;
	const MAX_UNDO = 30;
	/** The editor shows the squares with a faint grid; downloads and the map show the painting without it. */
	const GRID = 'rgba(13, 14, 18, 0.12)';
	/** Under a mouse or pen, the squares the brush would paint are shaded with this gray, in the editor only. */
	const HOVER = 'rgba(13, 14, 18, 0.22)';

	function token(name: string, fallback: string): string {
		if (typeof document === 'undefined') {
			return fallback;
		}

		const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
		return raw.startsWith('#') ? raw : fallback;
	}

	/**
	 * A 3 × 3 palette from the project's colours: the primaries (the tilesets' red, the brand's yellow and blue),
	 * the secondaries (the tilesets' orange and green, the brand's purple), then black, a light gray and white.
	 */
	const COLORS = [
		{ name: 'vermelho', value: '#E2363A' },
		{ name: 'amarelo', value: token('--color-yellow', '#FAD01D') },
		{ name: 'azul', value: token('--color-blue', '#0254FF') },
		{ name: 'laranja', value: '#FA963C' },
		{ name: 'verde', value: '#2A9D4B' },
		{ name: 'roxo', value: token('--color-purple', '#6D18FF') },
		{ name: 'preto', value: token('--color-ink', '#0D0E12') },
		// A light gray, the gallery wall's, so it reads apart from black.
		{ name: 'cinza', value: '#9C99A3' },
		{ name: 'branco', value: token('--color-white', '#FFFFFF') },
	];
	const WHITE = token('--color-white', '#FFFFFF');

	let canvas: HTMLCanvasElement | undefined = $state();
	let tool = $state<'brush' | 'eraser'>('brush');
	let color = $state(COLORS[0].value);
	/** Brush and eraser size, in squares: 1 × 1, 2 × 2 or 3 × 3. */
	let brush = $state(1);
	const BRUSHES = [1, 2, 3];
	let cells = $state<string[]>(new Array(COLS * ROWS).fill(WHITE));
	let undoCount = $state(0);
	let picking = $state(false);
	/** Thumbnails of the paintings on the wall, by spot: those stored in this browser, then those hung here. */
	let hung = $state<(string | null)[]>(loadWall());
	const blank = $derived(cells.every((cell) => cell === WHITE));
	let history: string[][] = [];
	let painting = false;
	let last: { x: number; y: number } | null = null;
	/** The square under a mouse or pen, for the brush preview; null when it is outside the canvas or a finger. */
	let hover = $state<{ x: number; y: number } | null>(null);

	/**
	 * Calls `visit` for each square of the brush at a square: it is the brush's centre (for 2 × 2, the top-left
	 * of the middle). Squares outside the canvas are skipped.
	 */
	function brushSquares(x: number, y: number, visit: (index: number) => void): void {
		const reach = Math.floor((brush - 1) / 2);

		for (let dy = -reach; dy < brush - reach; dy += 1) {
			for (let dx = -reach; dx < brush - reach; dx += 1) {
				const px = x + dx;
				const py = y + dy;

				if (px >= 0 && py >= 0 && px < COLS && py < ROWS) {
					visit(py * COLS + px);
				}
			}
		}
	}

	function draw(): void {
		const ctx = canvas?.getContext('2d');

		if (!ctx) {
			return;
		}

		cells.forEach((cell, index) => {
			ctx.fillStyle = cell;
			ctx.fillRect((index % COLS) * SCALE, Math.floor(index / COLS) * SCALE, SCALE, SCALE);
		});

		ctx.fillStyle = GRID;

		for (let x = 1; x < COLS; x += 1) {
			ctx.fillRect(x * SCALE, 0, 1, ROWS * SCALE);
		}

		for (let y = 1; y < ROWS; y += 1) {
			ctx.fillRect(0, y * SCALE, COLS * SCALE, 1);
		}

		if (hover) {
			ctx.fillStyle = HOVER;
			brushSquares(hover.x, hover.y, (index) => {
				ctx.fillRect((index % COLS) * SCALE, Math.floor(index / COLS) * SCALE, SCALE, SCALE);
			});
		}
	}

	onMount(() => {
		draw();
		const saved = loadEasel();

		if (saved) {
			restore(saved);
		}
	});

	/** Continues the painting left on the easel: its PNG has one pixel per square, read back into the grid. */
	function restore(image: string): void {
		const picture = new Image();
		picture.onload = () => {
			const reader = document.createElement('canvas');
			reader.width = COLS;
			reader.height = ROWS;
			const ctx = reader.getContext('2d', { willReadFrequently: true });

			// Something painted meanwhile wins over the saved painting.
			if (!ctx || !blank || picture.width !== COLS || picture.height !== ROWS) {
				return;
			}

			ctx.drawImage(picture, 0, 0);
			const data = ctx.getImageData(0, 0, COLS, ROWS).data;
			const hex = (value: number) => value.toString(16).padStart(2, '0').toUpperCase();
			cells = Array.from({ length: COLS * ROWS }, (_, index) => `#${hex(data[index * 4])}${hex(data[index * 4 + 1])}${hex(data[index * 4 + 2])}`);
		};
		picture.src = image;
	}

	$effect(() => {
		void cells.length;
		draw();
	});

	function cellAt(event: PointerEvent): { x: number; y: number } | null {
		const bounds = (canvas as HTMLCanvasElement).getBoundingClientRect();
		const x = Math.floor(((event.clientX - bounds.left) / bounds.width) * COLS);
		const y = Math.floor(((event.clientY - bounds.top) / bounds.height) * ROWS);
		return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
	}

	function remember(): void {
		history.push([...cells]);

		if (history.length > MAX_UNDO) {
			history.shift();
		}

		undoCount = history.length;
	}

	/** Paints every square on the straight line between two squares, so a fast drag leaves no gaps. */
	function paintLine(from: { x: number; y: number }, to: { x: number; y: number }): void {
		const value = tool === 'eraser' ? WHITE : color;
		const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
		const next = [...cells];

		for (let step = 0; step <= steps; step += 1) {
			const x = Math.round(from.x + ((to.x - from.x) * step) / steps);
			const y = Math.round(from.y + ((to.y - from.y) * step) / steps);
			brushSquares(x, y, (index) => {
				next[index] = value;
			});
		}

		cells = next;
		draw();
	}

	function onPointerDown(event: PointerEvent): void {
		if (event.button !== 0 && event.pointerType === 'mouse') {
			return;
		}

		const cell = cellAt(event);

		if (!cell) {
			return;
		}

		canvas?.setPointerCapture(event.pointerId);
		remember();
		painting = true;
		last = cell;
		paintLine(cell, cell);
	}

	function onPointerMove(event: PointerEvent): void {
		const cell = cellAt(event);
		hover = event.pointerType === 'touch' ? null : cell;

		if (!painting) {
			return;
		}


		if (cell && last && (cell.x !== last.x || cell.y !== last.y)) {
			paintLine(last, cell);
			last = cell;
		}
	}

	function onPointerUp(): void {
		if (!painting) {
			return;
		}

		painting = false;
		last = null;
		announce();
	}

	function undo(): void {
		const previous = history.pop();
		undoCount = history.length;

		if (!previous) {
			return;
		}

		cells = previous;
		draw();
		announce();
	}

	function clear(): void {
		if (blank) {
			return;
		}

		remember();
		cells = new Array(COLS * ROWS).fill(WHITE);
		draw();
		announce();
	}

	/** The painting at `scale` pixels per square, as a PNG data URL or a canvas. */
	function render(scale: number): HTMLCanvasElement {
		const out = document.createElement('canvas');
		out.width = COLS * scale;
		out.height = ROWS * scale;
		const ctx = out.getContext('2d');

		if (ctx) {
			cells.forEach((cell, index) => {
				ctx.fillStyle = cell;
				ctx.fillRect((index % COLS) * scale, Math.floor(index / COLS) * scale, scale, scale);
			});
		}

		return out;
	}

	/** Inside the easel's dialog, the map shows the painting in progress on the easel, one pixel per square. */
	function announce(): void {
		if (window.parent === window) {
			return;
		}

		const message: PaintingMessage = { type: PAINTING_MESSAGE, image: blank ? null : render(1).toDataURL('image/png') };
		window.parent.postMessage(message, window.location.origin);
	}

	function download(): void {
		render(SCALE).toBlob((blob) => {
			if (!blob) {
				return;
			}

			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = 'pintura.png';
			document.body.append(link);
			link.click();
			link.remove();
			window.setTimeout(() => URL.revokeObjectURL(url), 1000);
		}, 'image/png');
	}

	/** The spot picker shows the gallery wall as on the map, three screen pixels per map pixel. */
	const WALL_SCALE = 3;
	/** The wall drawn at one pixel per map pixel, cropped to its drawing; null until loaded or when it fails. */
	let wall = $state<{ canvas: HTMLCanvasElement; left: number; top: number } | null>(null);
	let wallCanvas: HTMLCanvasElement | undefined = $state();
	let wallLoading = false;

	/** Reads the gallery wall's tiles from the runtime map and draws them once, cropped to what they show. */
	async function loadGalleryWall(): Promise<void> {
		if (wall || wallLoading) {
			return;
		}

		wallLoading = true;

		try {
			const tiles = readGalleryWall(await (await fetch(publicUrl('maps/makerspace.json'))).json());

			if (!tiles) {
				return;
			}

			const sheet = new Image();
			sheet.src = publicUrl(`maps/${tiles.image}`);
			await sheet.decode();
			const full = document.createElement('canvas');
			full.width = tiles.width;
			full.height = tiles.height;
			const ctx = full.getContext('2d', { willReadFrequently: true });

			if (!ctx) {
				return;
			}

			const size = tiles.tileSize;

			for (const cell of tiles.cells) {
				ctx.drawImage(sheet, (cell.tile % tiles.columns) * size, Math.floor(cell.tile / tiles.columns) * size, size, size, cell.x, cell.y, size, size);
			}

			// Crop to the drawn wall, so the tiles' transparent margins show nothing.
			const data = ctx.getImageData(0, 0, tiles.width, tiles.height).data;
			let left = tiles.width;
			let top = tiles.height;
			let right = -1;
			let bottom = -1;

			for (let index = 0; index < tiles.width * tiles.height; index += 1) {
				if (data[index * 4 + 3] > 0) {
					const x = index % tiles.width;
					const y = Math.floor(index / tiles.width);
					left = Math.min(left, x);
					top = Math.min(top, y);
					right = Math.max(right, x);
					bottom = Math.max(bottom, y);
				}
			}

			if (right < 0) {
				return;
			}

			const cropped = document.createElement('canvas');
			cropped.width = right - left + 1;
			cropped.height = bottom - top + 1;
			cropped.getContext('2d')?.drawImage(full, -left, -top);
			wall = { canvas: cropped, left, top };
		} catch {
			// The picker falls back to a plain row of spots.
		} finally {
			wallLoading = false;
		}
	}

	// Draws the wall with the hung paintings in their frames; an empty spot shows its nail and a dashed outline.
	$effect(() => {
		const target = wallCanvas;
		const shown = wall;
		const paintings = [...hung];

		if (!target || !shown) {
			return;
		}

		let cancelled = false;

		Promise.all(
			paintings.map(async (image) => {
				if (!image) {
					return null;
				}

				const picture = new Image();
				picture.src = image;
				await picture.decode();
				return picture;
			}),
		)
			.catch(() => paintings.map(() => null))
			.then((pictures) => {
				const ctx = target.getContext('2d');

				if (cancelled || !ctx) {
					return;
				}

				ctx.setTransform(1, 0, 0, 1, 0, 0);
				ctx.clearRect(0, 0, target.width, target.height);
				ctx.imageSmoothingEnabled = false;
				ctx.scale(WALL_SCALE, WALL_SCALE);
				ctx.drawImage(shown.canvas, 0, 0);
				pictures.forEach((picture, slot) => {
					const center = slotCenter(slot) - shown.left;
					const left = center - FRAME.width / 2;
					const top = FRAME_TOP - shown.top;

					if (picture) {
						drawFrame(ctx, left, top, picture);
						return;
					}

					ctx.fillStyle = '#0D0E12';
					ctx.fillRect(center - 1, NAIL.top - shown.top, NAIL.size, NAIL.size);
					ctx.strokeStyle = '#FFFFFF';
					ctx.lineWidth = 1;
					ctx.setLineDash([2, 2]);
					ctx.strokeRect(left + 0.5, top + 0.5, FRAME.width - 1, FRAME.height - 1);
					ctx.setLineDash([]);
				});
			});

		return () => {
			cancelled = true;
		};
	});

	/** Where a spot's button sits over the wall picture, in percent of the wall, so it follows the wall's size. */
	function spotStyle(slot: number): string {
		if (!wall) {
			return '';
		}

		const margin = 3;
		const left = slotCenter(slot) - wall.left - FRAME.width / 2 - margin;
		const top = FRAME_TOP - wall.top - margin;
		const width = FRAME.width + margin * 2;
		const height = FRAME.height + margin * 2;
		const w = wall.canvas.width;
		const h = wall.canvas.height;
		return `left:${(left / w) * 100}%;top:${(Math.max(0, top) / h) * 100}%;width:${(width / w) * 100}%;height:${(Math.min(height, h) / h) * 100}%`;
	}

	function openPicker(): void {
		picking = true;
		void loadGalleryWall();
	}

	/** Hangs the painting at a wall spot, then starts a fresh canvas. */
	function hang(slot: number): void {
		const image = render(1).toDataURL('image/png');
		hung[slot] = image;
		picking = false;

		if (window.parent !== window) {
			const message: HangMessage = { type: HANG_MESSAGE, slot, image };
			window.parent.postMessage(message, window.location.origin);
		}

		history = [];
		undoCount = 0;
		cells = new Array(COLS * ROWS).fill(WHITE);
		draw();
		announce();
	}

	function onKeyDown(event: KeyboardEvent): void {
		if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ') {
			event.preventDefault();
			undo();
		} else if (event.code === 'Escape' && picking) {
			picking = false;
		}
	}
</script>

<svelte:window onkeydown={onKeyDown} />

<div class="easel">
	<aside class="panel">
		<h1>cavalete</h1>
		<section aria-labelledby="brush-title">
			<h2 id="brush-title">pincel</h2>
			<div class="brushes" role="radiogroup" aria-labelledby="brush-title">
				{#each BRUSHES as option (option)}
					<button
						type="button"
						class="brush"
						class:on={brush === option}
						role="radio"
						aria-checked={brush === option}
						aria-label="{option} por {option}"
						title="{option} × {option}"
						onclick={() => (brush = option)}
					>
						<span style:--brush={option}></span>
					</button>
				{/each}
			</div>
		</section>
		<section aria-labelledby="colors-title">
			<h2 id="colors-title">cores</h2>
			<div class="swatches" role="radiogroup" aria-labelledby="colors-title">
				{#each COLORS as option (option.name)}
					<button
						type="button"
						class="swatch"
						class:on={tool === 'brush' && color === option.value}
						role="radio"
						aria-checked={tool === 'brush' && color === option.value}
						aria-label={option.name}
						title={option.name}
						style:background={option.value}
						onclick={() => {
							color = option.value;
							tool = 'brush';
						}}
					></button>
				{/each}
			</div>
		</section>
		<section aria-labelledby="tools-title">
			<h2 id="tools-title">ferramentas</h2>
			<div class="tools">
				<button type="button" class="secondary" class:on={tool === 'eraser'} aria-pressed={tool === 'eraser'} onclick={() => (tool = tool === 'eraser' ? 'brush' : 'eraser')}>
					borracha
				</button>
				<button type="button" class="secondary" disabled={undoCount === 0} onclick={undo}>desfazer</button>
				<button type="button" class="secondary" disabled={blank} onclick={clear}>limpar</button>
			</div>
		</section>
	</aside>

	<main class="work">
		<div class="actions">
			<button type="button" class="primary" disabled={blank} onclick={download}>baixar</button>
			<button type="button" class="primary" disabled={blank} onclick={openPicker}>pendurar na parede</button>
		</div>
		<div class="frame">
			<canvas
				bind:this={canvas}
				width={COLS * SCALE}
				height={ROWS * SCALE}
				aria-label="tela de pintura"
				onpointerdown={onPointerDown}
				onpointermove={onPointerMove}
				onpointerup={onPointerUp}
				onpointercancel={onPointerUp}
				onpointerleave={() => (hover = null)}
			></canvas>
		</div>
	</main>

	{#if picking}
		<div class="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
			<div class="picker-box">
				<h2 id="picker-title">onde pendurar?</h2>
				<p>Escolha um lugar na parede da Criatividade. Um lugar ocupado troca de quadro.</p>
				{#if wall}
					<div class="gallery">
						<canvas
							bind:this={wallCanvas}
							width={wall.canvas.width * WALL_SCALE}
							height={wall.canvas.height * WALL_SCALE}
							aria-hidden="true"
						></canvas>
						{#each hung as image, slot (slot)}
							<button
								type="button"
								class="gallery-spot"
								style={spotStyle(slot)}
								aria-label="lugar {slot + 1}{image ? ', ocupado' : ''}"
								onclick={() => hang(slot)}
							></button>
						{/each}
						<div class="gallery-numbers" aria-hidden="true">
							{#each hung as _, slot (slot)}
								<span style="left:{((slotCenter(slot) - wall.left) / wall.canvas.width) * 100}%">{slot + 1}</span>
							{/each}
						</div>
					</div>
				{:else}
				<div class="wall">
					{#each hung as image, slot (slot)}
						<button type="button" class="spot" aria-label="lugar {slot + 1}{image ? ', ocupado' : ''}" onclick={() => hang(slot)}>
							{#if image}
								<img src={image} alt="" />
							{:else}
								<span class="empty"></span>
							{/if}
							<span class="number">{slot + 1}</span>
						</button>
					{/each}
				</div>
				{/if}
				<button type="button" class="secondary" onclick={() => (picking = false)}>cancelar</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.easel {
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-columns: minmax(11rem, 13rem) minmax(0, 1fr);
		background: var(--color-bg-editorial);
		color: var(--color-fg);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	.panel {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		padding: var(--space-4);
		overflow-y: auto;
		border-right: var(--stroke-button) solid var(--color-border);
	}

	h1 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	h2 {
		margin: 0 0 var(--space-2);
		color: var(--color-fg-strong);
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-regular);
		letter-spacing: var(--tracking-label);
		line-height: var(--leading-none);
		text-transform: uppercase;
	}

	button {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: var(--space-2) var(--space-4);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.45;
		box-shadow: none;
		cursor: default;
	}

	button:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.primary {
		background: var(--color-bg-highlight);
	}

	.secondary {
		background: var(--color-white);
	}

	.secondary.on {
		background: var(--color-bg-highlight);
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.tools button {
		flex: 1 1 100%;
	}

	.brushes {
		display: grid;
		grid-template-columns: repeat(3, 44px);
		gap: var(--space-2);
	}

	.brush {
		width: 44px;
		padding: 0;
		background: var(--color-white);
	}

	.brush.on {
		background: var(--color-bg-highlight);
	}

	.brush span {
		display: block;
		width: calc(var(--brush) * 8px);
		height: calc(var(--brush) * 8px);
		background: var(--color-ink);
	}

	.swatches {
		display: grid;
		grid-template-columns: repeat(3, 44px);
		gap: var(--space-2);
	}

	.swatch {
		width: 44px;
		padding: 0;
	}

	.swatch.on {
		outline: var(--stroke-button) solid var(--color-border);
		outline-offset: 3px;
	}

	.work {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		min-height: 0;
		padding: var(--space-4);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	.frame {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	/* The painting canvas; the picker's wall picture has its own rule. */
	.frame canvas {
		height: 100%;
		max-width: 100%;
		aspect-ratio: 3 / 4;
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		cursor: crosshair;
		image-rendering: pixelated;
		touch-action: none;
	}

	.picker {
		position: fixed;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgb(13 14 18 / 35%);
	}

	.picker-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		max-width: 30rem;
		padding: var(--space-5);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard);
		text-align: center;
	}

	.picker-box p {
		margin: 0;
	}

	.picker-box:has(.gallery) {
		max-width: min(52rem, calc(100vw - 2 * var(--space-4)));
	}

	/* The gallery wall as on the map, with a transparent button over each spot. */
	.gallery {
		position: relative;
		width: 100%;
		padding-bottom: var(--space-6);
	}

	.gallery canvas {
		display: block;
		width: 100%;
		height: auto;
		border: var(--stroke-button) solid var(--color-border);
		image-rendering: pixelated;
	}

	.gallery-spot {
		position: absolute;
		min-height: 0;
		padding: 0;
		background: transparent;
		border: 0;
		box-shadow: none;
		outline: none;
	}

	.gallery-spot:hover,
	.gallery-spot:focus-visible {
		outline: var(--stroke-button) solid var(--color-yellow);
		outline-offset: 0;
		box-shadow: 0 0 0 calc(var(--stroke-button) * 2) var(--color-ink);
	}

	.gallery-numbers span {
		position: absolute;
		bottom: 0;
		color: var(--color-ink);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		transform: translateX(-50%);
	}

	/* The wall seen from the front: four spots in a row on a beige strip under an ink wall line. */
	.wall {
		display: flex;
		gap: var(--space-4);
		padding: var(--space-3) var(--space-4) var(--space-4);
		background: var(--color-bg-editorial);
		border-top: 6px solid var(--color-ink);
	}

	.spot {
		position: relative;
		flex-direction: column;
		gap: var(--space-1);
		width: 64px;
		min-height: 104px;
		padding: var(--space-2);
		background: #c8894a;
	}

	.spot img,
	.spot .empty {
		display: block;
		width: 42px;
		height: 56px;
		border: 2px solid var(--color-ink);
		background: var(--color-white);
		image-rendering: pixelated;
	}

	.spot .empty {
		border-style: dashed;
		background: transparent;
	}

	.spot .number {
		color: var(--color-ink);
	}

	/*
	 * A short screen, such as a phone held sideways: everything fits without scrolling and the canvas takes the
	 * full height. The title is already in the dialog's bar, the buttons and swatches shrink, the colours sit in
	 * two rows, and "baixar" and "pendurar na parede" move to a column beside the canvas.
	 */
	@media (max-height: 480px) {
		.easel {
			grid-template-columns: 12.5rem minmax(0, 1fr);
		}

		.panel {
			gap: var(--space-3);
			padding: var(--space-3);
		}

		h1 {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		h2 {
			margin-bottom: var(--space-1);
		}

		button {
			min-height: 32px;
			padding: var(--space-1) var(--space-2);
			font-size: var(--text-body-sm);
		}

		.brushes {
			grid-template-columns: repeat(3, 28px);
			gap: 6px;
		}

		.swatches {
			grid-template-columns: repeat(5, 28px);
			gap: 6px;
		}

		.brush,
		.swatch {
			width: 28px;
			min-height: 28px;
			height: 28px;
		}

		.brush span {
			width: calc(var(--brush) * 6px);
			height: calc(var(--brush) * 6px);
		}

		.swatch.on {
			outline-offset: 2px;
		}

		.tools {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 6px;
		}

		.tools button:first-child {
			grid-column: 1 / -1;
		}

		.work {
			flex-direction: row;
			padding: var(--space-3);
		}

		.actions {
			order: 1;
			flex-direction: column;
			justify-content: flex-start;
		}
	}
</style>
