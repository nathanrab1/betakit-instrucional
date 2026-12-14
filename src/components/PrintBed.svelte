<script lang="ts">
	import { onMount } from 'svelte';
	import { publicUrl } from '../lib/publicUrl';
	import { arrangeFromCentre } from '../print3d/arrange';
	import { bedToStl, readBinaryStl, type PrintCatalogue, type PrintPiece } from '../print3d/stl';
	import { BED_SIDE, PRINT_MESSAGE, printSilhouette, type PrintMessage } from '../print3d/printMessage';
	import { BedViewer, DEFAULT_VIEW, MAX_ZOOM, hexColor, pieceThumbnail } from '../print3d/viewer';

	/** The printer's bed: 20 × 20 cm. */
	const SIDE = BED_SIDE;
	/** A piece keeps this distance, in millimetres, from the bed edge and from the other pieces. */
	const MARGIN = 5;
	const GAP = 4;
	/** One press of a view button turns or leans the camera this much. */
	const PAN_STEP = Math.PI / 12;
	const TILT_STEP = Math.PI / 18;
	/** One press of a zoom button or key multiplies or divides the zoom by this. */
	const ZOOM_STEP = 1.25;
	/** A wheel turn of this many pixels doubles or halves the zoom. */
	const WHEEL_PIXELS = 460;
	/** Dragging across the view by this many pixels turns it by one radian. */
	const DRAG_PIXELS = 160;
	const EXPORT_NAME = 'mesa-3d';
	const MAX_NAME = 120;
	const BACKGROUND = '#EEEADE';
	/** Pieces take the brand colours in catalogue order; purple stays for what can be used. */
	const COLOURS = ['#FAD01D', '#0254FF', '#E2363A', '#2E9E57'];

	let catalogue = $state<PrintCatalogue | null>(null);
	let loadFailed = $state(false);
	let noWebgl = $state(false);
	let fileName = $state(EXPORT_NAME);
	/** The pieces on the bed, by catalogue id, in the order they were added; their places are worked out from it. */
	let order = $state<string[]>([]);
	/** The piece whose last + found no room, until the bed changes again. */
	let full = $state<string | null>(null);
	let thumbs = $state<Record<string, string>>({});
	let canvas: HTMLCanvasElement | undefined = $state();
	let zoom = $state(1);
	let viewer: BedViewer | null = null;
	const meshes = new Map<string, Float32Array>();
	let drag: { pointerId: number; x: number; y: number } | null = null;

	const pieces = $derived(new Map((catalogue?.pieces ?? []).map((piece) => [piece.id, piece])));
	const colours = $derived(new Map((catalogue?.pieces ?? []).map((piece, index) => [piece.id, COLOURS[index % COLOURS.length]])));
	const placed = $derived.by(() => {
		const list = order.flatMap((id) => {
			const piece = pieces.get(id);
			return piece ? [piece] : [];
		});
		const spots = arrangeFromCentre(list, SIDE, MARGIN, GAP);
		return list.flatMap((piece, index) => {
			const spot = spots[index];
			return spot ? [{ piece, ...spot }] : [];
		});
	});
	const counts = $derived(order.reduce((map, id) => map.set(id, (map.get(id) ?? 0) + 1), new Map<string, number>()));
	const canExport = $derived(placed.length > 0 && placed.every((entry) => meshes.has(entry.piece.id)));

	onMount(() => {
		let cancelled = false;

		if (canvas) {
			try {
				viewer = new BedViewer(canvas, BACKGROUND);
				viewer.setBed(SIDE);
			} catch {
				noWebgl = true;
			}
		}

		const observer = new ResizeObserver(() => viewer?.requestRender());
		// The wheel zooms the view, not the page: the listener must be allowed to cancel the scroll.
		const view = canvas;
		const onWheel = (event: WheelEvent) => {
			event.preventDefault();
			const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
			const box = view?.getBoundingClientRect();
			zoomBy(2 ** (-pixels / WHEEL_PIXELS), box ? { x: event.clientX - box.left, y: event.clientY - box.top } : undefined);
		};

		if (view) {
			observer.observe(view);
			view.addEventListener('wheel', onWheel, { passive: false });
		}

		fetch(publicUrl('impressao3d/pieces.json'))
			.then(async (response) => {
				if (!response.ok) {
					throw new Error(`Piece catalogue request failed with ${response.status}.`);
				}

				const data = (await response.json()) as PrintCatalogue;

				if (cancelled) {
					return;
				}

				catalogue = data;
				// Every thumbnail is drawn at the scale that fits the largest piece.
				const radius = Math.max(1, ...data.pieces.map((piece) => Math.hypot(piece.width, piece.depth, piece.height) / 2));
				await Promise.all(data.pieces.map((piece, index) => loadPiece(piece, COLOURS[index % COLOURS.length], radius)));
			})
			.catch(() => {
				if (!cancelled) {
					loadFailed = true;
				}
			});

		return () => {
			cancelled = true;
			observer.disconnect();
			view?.removeEventListener('wheel', onWheel);
			viewer?.destroy();
			viewer = null;
		};
	});

	async function loadPiece(piece: PrintPiece, colour: string, radius: number): Promise<void> {
		const response = await fetch(publicUrl(`impressao3d/${piece.file}`));

		if (!response.ok) {
			throw new Error(`Piece ${piece.id} request failed with ${response.status}.`);
		}

		const triangles = readBinaryStl(await response.arrayBuffer());
		meshes.set(piece.id, triangles);
		viewer?.addMesh(piece.id, triangles);

		if (!noWebgl) {
			try {
				thumbs[piece.id] = pieceThumbnail(triangles, piece, radius, hexColor(colour), '#FFFFFF', { width: 120, height: 84 });
			} catch {
				// Without a thumbnail the card still shows the piece's name and size.
			}
		}

		// The bed may already hold this piece, added before its triangles arrived.
		order = [...order];
	}

	$effect(() => {
		viewer?.setPlaced(
			placed.map((entry) => ({
				id: entry.piece.id,
				x: entry.x,
				y: entry.y,
				color: hexColor(colours.get(entry.piece.id) ?? COLOURS[0]),
			})),
		);
	});

	/** Adds a copy of the piece, unless the bed has no room left for it. */
	function add(piece: PrintPiece): void {
		const next = [...order, piece.id];
		const list = next.flatMap((id) => {
			const entry = pieces.get(id);
			return entry ? [entry] : [];
		});
		const spots = arrangeFromCentre(list, SIDE, MARGIN, GAP);

		if (spots.at(-1) === null) {
			full = piece.id;
			return;
		}

		full = null;
		order = next;
	}

	/** Takes the last copy of the piece off; the others close in toward the centre. */
	function remove(piece: PrintPiece): void {
		const index = order.lastIndexOf(piece.id);

		if (index < 0) {
			return;
		}

		full = null;
		order = order.filter((_, at) => at !== index);
	}

	function clearBed(): void {
		full = null;
		order = [];
	}

	function turn(pan: number, tilt: number): void {
		if (!viewer) {
			return;
		}

		const view = viewer.getView();
		viewer.setView({ pan: view.pan + pan, tilt: view.tilt + tilt });
	}

	function resetView(): void {
		viewer?.reset({ ...DEFAULT_VIEW });
		zoom = viewer?.getZoom() ?? 1;
	}

	/** Zooms toward the bed spot under `at` (wheel), or toward the middle of the view (buttons and keys). */
	function zoomBy(factor: number, at?: { x: number; y: number }): void {
		if (!viewer) {
			return;
		}

		viewer.zoomBy(factor, at);
		zoom = viewer.getZoom();
	}

	function onPointerDown(event: PointerEvent): void {
		if (drag || !canvas) {
			return;
		}

		drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
		canvas.setPointerCapture(event.pointerId);
	}

	function onPointerMove(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}

		// Dragging sideways turns the bed with the pointer; dragging up leans the camera over it.
		turn(-(event.clientX - drag.x) / DRAG_PIXELS, (event.clientY - drag.y) / DRAG_PIXELS);
		drag = { ...drag, x: event.clientX, y: event.clientY };
	}

	function onPointerUp(event: PointerEvent): void {
		if (drag && event.pointerId === drag.pointerId) {
			drag = null;
		}
	}

	function onViewKey(event: KeyboardEvent): void {
		const moves: Record<string, [number, number]> = {
			ArrowLeft: [PAN_STEP, 0],
			ArrowRight: [-PAN_STEP, 0],
			ArrowUp: [0, TILT_STEP],
			ArrowDown: [0, -TILT_STEP],
		};
		const move = moves[event.key];

		if (event.key === '+' || event.key === '=' || event.key === '-') {
			event.preventDefault();
			zoomBy(event.key === '-' ? 1 / ZOOM_STEP : ZOOM_STEP);
			return;
		}

		if (move) {
			event.preventDefault();
			turn(move[0], move[1]);
		}
	}

	/** The typed name without an .stl ending, with characters that file systems reject turned into hyphens. */
	function fileBase(): string {
		const cleaned = fileName
			.trim()
			.replace(/\.stl$/i, '')
			.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
			.replace(/^[.\s]+/, '')
			.trim()
			.slice(0, MAX_NAME);
		return cleaned || EXPORT_NAME;
	}

	function downloadFile(): void {
		const data = bedToStl(
			placed.flatMap((entry) => {
				const triangles = meshes.get(entry.piece.id);
				return triangles ? [{ triangles, x: entry.x, y: entry.y }] : [];
			}),
		);
		const url = URL.createObjectURL(new Blob([data], { type: 'model/stl' }));
		const link = document.createElement('a');
		link.href = url;
		link.download = `${fileBase()}.stl`;
		document.body.append(link);
		link.click();
		link.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
		announcePrint();
	}

	/** Inside the makerspace's Impressão 3D computer, the map then plays the print on the 3D printer. */
	function announcePrint(): void {
		if (window.parent === window) {
			return;
		}

		const job = printSilhouette(
			placed.flatMap((entry) => {
				const triangles = meshes.get(entry.piece.id);
				const colour = colours.get(entry.piece.id) ?? COLOURS[0];
				return triangles ? [{ triangles, x: entry.x, y: entry.y, colour }] : [];
			}),
		);
		const message: PrintMessage = { type: PRINT_MESSAGE, ...job };
		window.parent.postMessage(message, window.location.origin);
	}

	function mm(value: number): string {
		return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
	}
</script>

<div class="printer">
	<aside class="panel">
		<header>
			<h1>impressora 3D</h1>
			<p class="source">mesa de 20 × 20 cm</p>
		</header>

		<section aria-labelledby="pieces-title">
			<h2 id="pieces-title">peças</h2>
			{#if loadFailed}
				<p class="note">Não foi possível carregar as peças.</p>
			{:else if !catalogue}
				<p class="note">Carregando as peças…</p>
			{:else if catalogue.pieces.length === 0}
				<p class="note">Ainda não há peças.</p>
			{:else}
				<ul class="catalogue">
					{#each catalogue.pieces as piece (piece.id)}
						<li class="card">
							<div class="thumb">
								{#if thumbs[piece.id]}
									<img src={thumbs[piece.id]} alt="" />
								{/if}
							</div>
							<div class="about">
								<p class="name">{piece.label}</p>
								<p class="size">{mm(piece.width)} × {mm(piece.depth)} × {mm(piece.height)} mm</p>
							</div>
							<div class="count" role="group" aria-label={piece.label}>
								<button
									type="button"
									class="secondary step"
									aria-label="tirar {piece.label}"
									disabled={!counts.get(piece.id)}
									onclick={() => remove(piece)}
								>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path d="M5 12h14" />
									</svg>
								</button>
								<span class="number" aria-label="{counts.get(piece.id) ?? 0} na mesa">{counts.get(piece.id) ?? 0}</span>
								<button type="button" class="primary step" aria-label="colocar {piece.label}" onclick={() => add(piece)}>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path d="M12 5v14M5 12h14" />
									</svg>
								</button>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</aside>

	<main class="work">
		<div class="toolbar top">
			<div class="status" aria-live="polite">
				{#if full}
					<p>Não cabe mais {pieces.get(full)?.label ?? 'esta peça'} na mesa.</p>
				{:else if !catalogue}
					<p>&nbsp;</p>
				{:else if placed.length === 0}
					<p>Use o + para colocar peças na mesa.</p>
				{:else}
					<p>{placed.length} {placed.length === 1 ? 'peça' : 'peças'} na mesa. Pronto para baixar.</p>
				{/if}
			</div>
			<div class="export" role="group" aria-label="baixar para a impressora">
				<label class="field file-name">
					<span class="field-title">nome do arquivo</span>
					<input type="text" bind:value={fileName} maxlength={MAX_NAME} placeholder={EXPORT_NAME} spellcheck="false" autocomplete="off" />
				</label>
				<button type="button" class="primary" disabled={!canExport} onclick={downloadFile}>baixar STL</button>
			</div>
		</div>

		<div class="frame">
			<canvas
				bind:this={canvas}
				class="view"
				tabindex="0"
				aria-label="mesa da impressora 3D com {placed.length} {placed.length === 1 ? 'peça' : 'peças'}; arraste ou use as setas para girar e inclinar, e a rodinha ou + e − para aproximar"
				onpointerdown={onPointerDown}
				onpointermove={onPointerMove}
				onpointerup={onPointerUp}
				onpointercancel={onPointerUp}
				onkeydown={onViewKey}
			></canvas>
			<div class="zoom" role="group" aria-label="zoom">
				<button type="button" class="secondary icon" aria-label="aproximar" disabled={zoom >= MAX_ZOOM} onclick={() => zoomBy(ZOOM_STEP)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
				</button>
				<button type="button" class="secondary icon" aria-label="afastar" disabled={zoom <= 1} onclick={() => zoomBy(1 / ZOOM_STEP)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
				</button>
			</div>
			{#if noWebgl}
				<p class="no-webgl">Este navegador não consegue mostrar a mesa em 3D, mas as peças podem ser baixadas.</p>
			{/if}
		</div>

		<div class="toolbar bottom">
			<div class="views" role="group" aria-label="vista da mesa">
				<button type="button" class="primary icon" aria-label="girar para a esquerda" onclick={() => turn(PAN_STEP, 0)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
				</button>
				<button type="button" class="primary icon" aria-label="girar para a direita" onclick={() => turn(-PAN_STEP, 0)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
				</button>
				<button type="button" class="primary icon" aria-label="ver mais de cima" onclick={() => turn(0, TILT_STEP)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7" /></svg>
				</button>
				<button type="button" class="primary icon" aria-label="ver mais de lado" onclick={() => turn(0, -TILT_STEP)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
				</button>
				<button type="button" class="primary" onclick={resetView}>vista inicial</button>
			</div>
			<button type="button" class="primary" aria-label="limpar a mesa" disabled={order.length === 0} onclick={clearBed}>limpar</button>
		</div>
	</main>
</div>

<style>
	.printer {
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-columns: minmax(13rem, 17rem) minmax(0, 1fr);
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

	.panel::-webkit-scrollbar {
		width: 14px;
	}

	.panel::-webkit-scrollbar-track {
		background: var(--color-white);
		border-left: var(--stroke-1) solid var(--color-border);
	}

	.panel::-webkit-scrollbar-thumb {
		background: var(--color-purple);
		border: var(--stroke-1) solid var(--color-border);
		border-right: 0;
	}

	h1 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	.source {
		margin: var(--space-1) 0 0;
		font-size: var(--text-body-sm);
	}

	h2,
	.field-title {
		margin: 0 0 var(--space-2);
		color: var(--color-fg-strong);
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-regular);
		letter-spacing: var(--tracking-label);
		line-height: var(--leading-none);
		text-transform: uppercase;
	}

	.note {
		margin: 0;
		font-size: var(--text-body-sm);
	}

	.catalogue {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		padding: var(--space-2);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
	}

	.thumb {
		display: flex;
		justify-content: center;
		min-height: 84px;
	}

	.thumb img {
		display: block;
		width: 120px;
		height: 84px;
	}

	.about p {
		margin: 0;
	}

	.name {
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		line-height: var(--leading-tight);
	}

	.size {
		font-size: var(--text-body-sm);
	}

	.count {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	.number {
		min-width: 2ch;
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		text-align: center;
	}

	input {
		box-sizing: border-box;
		width: 100%;
		min-width: 6rem;
		min-height: 44px;
		padding: 0 var(--space-2);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-1) solid var(--color-border);
		border-radius: var(--radius-none);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
	}

	.field {
		display: inline-flex;
		flex-direction: column;
		align-items: stretch;
	}

	.field-title {
		margin-bottom: var(--space-1);
	}

	button {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: var(--space-2) var(--space-4);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
		cursor: pointer;
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
	}

	.primary {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	.secondary {
		background: var(--color-white);
		color: var(--color-fg-strong);
	}

	.step,
	.icon {
		width: 44px;
		height: 44px;
		padding: 0;
	}

	.step svg,
	.icon svg {
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: square;
	}

	button:hover:not(:disabled) {
		transform: translateY(var(--motion-hover-offset));
		box-shadow: var(--shadow-hard);
	}

	button:active:not(:disabled) {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	button:disabled {
		opacity: 0.4;
		box-shadow: none;
		cursor: default;
	}

	input:focus-visible,
	.view:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.work {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		min-height: 0;
		padding: var(--space-4);
	}

	.toolbar {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.toolbar.bottom {
		align-items: center;
	}

	.status {
		flex: 1 1 auto;
		min-width: 0;
		align-self: center;
		color: var(--color-fg-strong);
		font-size: var(--text-body-sm);
	}

	.status p {
		margin: 0;
	}

	.export {
		display: flex;
		align-items: flex-end;
		gap: var(--space-2);
	}

	.file-name {
		width: 14rem;
	}

	.views {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.frame {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
	}

	.view {
		width: 100%;
		height: 100%;
		border: var(--stroke-1) solid var(--color-border);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}

	.view:active {
		cursor: grabbing;
	}

	/* The zoom buttons float over the view's bottom-right corner, like the map's. */
	.zoom {
		position: absolute;
		right: var(--space-3);
		bottom: var(--space-3);
		display: flex;
		gap: var(--space-2);
	}

	/* A disabled button stays solid over the bed, so it does not mix with the pieces behind it. */
	.zoom button:disabled {
		opacity: 1;
		color: #b4b4c7;
	}

	.no-webgl {
		position: absolute;
		inset: auto var(--space-4) var(--space-4);
		margin: 0;
		padding: var(--space-3);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
		font-size: var(--text-body-sm);
	}

	/* A short screen, such as a phone held sideways: smaller controls, and the view keeps the most room. */
	@media (max-height: 480px) {
		.printer {
			grid-template-columns: 12rem minmax(0, 1fr);
			font-size: var(--text-body-sm);
		}

		.panel,
		.work {
			gap: var(--space-2);
			padding: var(--space-3);
		}

		h1 {
			font-size: var(--text-body-lg);
		}

		.source,
		.thumb {
			display: none;
		}

		button,
		input {
			min-height: 32px;
			font-size: 12px;
		}

		.step,
		.icon {
			width: 32px;
			height: 32px;
		}

		.file-name {
			width: 9rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}

		button:hover:not(:disabled),
		button:active:not(:disabled) {
			transform: none;
		}
	}
</style>
