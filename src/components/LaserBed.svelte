<script lang="ts">
	import { onMount } from 'svelte';
	import { publicUrl } from '../lib/publicUrl';
	import { bedToCutPaths, bedToDxf, bedToPdf, bedToSvg } from '../laser/exportBed';
	import { LASER_CUT_MESSAGE, type LaserCutMessage } from '../laser/cutMessage';
	import { FIT_CHOICES, fitPiece, type Fit } from '../laser/fit';
	import {
		clamp,
		findFreeSpot,
		outside,
		overlaps,
		pathData,
		placedBox,
		placedSize,
		svgTransform,
		type LaserPiece,
		type PieceCatalogue,
		type Placement,
		type Rotation,
	} from '../laser/geometry';

	/** Default bed: 60 × 40 cm. */
	const DEFAULT_WIDTH = 600;
	const DEFAULT_HEIGHT = 400;
	/** A PDF is always one landscape A4 page, so the bed takes that fixed size. */
	const A4_LANDSCAPE = { width: 297, height: 210 };
	type ExportFormat = 'dxf' | 'svg' | 'pdf';
	const FORMATS: { value: ExportFormat; label: string }[] = [
		{ value: 'dxf', label: 'DXF' },
		{ value: 'svg', label: 'SVG' },
		{ value: 'pdf', label: 'PDF' },
	];
	const MIN_SIDE = 50;
	const MAX_SIDE = 3000;
	/** A new piece keeps this distance, in millimetres, from the bed edge and from the other pieces. */
	const MARGIN = 5;
	const GAP = 3;
	/** Room around the bed in the drawing, in millimetres. */
	const PAD = 6;
	/** Download name when the file name field is empty. */
	const EXPORT_NAME = 'mesa-de-corte';
	const MAX_NAME = 120;

	let catalogue = $state<PieceCatalogue | null>(null);
	let loadFailed = $state(false);
	let widthInput = $state<number | null>(DEFAULT_WIDTH);
	let heightInput = $state<number | null>(DEFAULT_HEIGHT);
	let fileName = $state(EXPORT_NAME);
	let format = $state<ExportFormat>('dxf');
	/** Slot and hole fit for every piece in the downloaded file; the drawing on screen stays as designed. */
	let fit = $state<Fit>('normal');
	let placements = $state<Placement[]>([]);
	let selectedKey = $state<string | null>(null);
	/** The piece being dragged while the pointer is off the bed: letting go there takes it off the bed. */
	let leavingKey = $state<string | null>(null);
	let bedSvg: SVGSVGElement | undefined = $state();
	let bedEdge: SVGRectElement | undefined = $state();
	let topBar: HTMLDivElement | undefined = $state();
	let frameBox: HTMLDivElement | undefined = $state();
	/** Side margins that line the top bar up with the drawn bed's outer edges, in pixels. */
	let barInset = $state({ left: 0, right: 0 });
	/** A short screen, such as a phone held sideways: the controls move under the pieces and the bed takes the right side. */
	let compact = $state(false);
	let drag: { key: string; pointerId: number; dx: number; dy: number } | null = null;
	let nextKey = 1;

	function side(value: number | null, fallback: number): number {
		return typeof value === 'number' && Number.isFinite(value) && value > 0 ? clamp(value, MIN_SIDE, MAX_SIDE) : fallback;
	}

	// The width and height fields keep their values while PDF is chosen, so DXF or SVG gets the old size back.
	/**
	 * The bed is drawn to fit its frame, so its edges move with the window and the bed size. The top bar takes
	 * matching side margins, measured from the bed's outer border, so its controls span exactly the bed.
	 */
	function alignTopBar(): void {
		if (!bedEdge || !frameBox) {
			return;
		}

		const edge = bedEdge.getBoundingClientRect();
		const frame = frameBox.getBoundingClientRect();
		const stroke = Number.parseFloat(getComputedStyle(bedEdge).strokeWidth) || 0;
		barInset = {
			left: Math.max(0, Math.round(edge.left - stroke / 2 - frame.left)),
			right: Math.max(0, Math.round(frame.right - edge.right - stroke / 2)),
		};
	}

	$effect(() => {
		const query = window.matchMedia('(max-height: 480px)');
		const update = () => (compact = query.matches);
		update();
		query.addEventListener('change', update);
		return () => query.removeEventListener('change', update);
	});

	$effect(() => {
		const frame = frameBox;

		if (!frame) {
			return;
		}

		const observer = new ResizeObserver(() => alignTopBar());
		observer.observe(frame);
		return () => observer.disconnect();
	});

	$effect(() => {
		// A new bed size or format redraws the bed at a new scale.
		void bed.width;
		void bed.height;
		requestAnimationFrame(() => alignTopBar());
	});

	const bed = $derived(
		format === 'pdf' ? A4_LANDSCAPE : { width: side(widthInput, DEFAULT_WIDTH), height: side(heightInput, DEFAULT_HEIGHT) },
	);
	const pieces = $derived(new Map((catalogue?.pieces ?? []).map((piece) => [piece.id, piece])));
	const placed = $derived(
		placements.flatMap((placement) => {
			const piece = pieces.get(placement.piece);
			return piece ? [{ piece, placement }] : [];
		}),
	);
	/** The cards draw every shape at one scale, so the longest shape fills its card. */
	const longest = $derived(Math.max(1, ...(catalogue?.pieces ?? []).map((piece) => Math.max(piece.width, piece.height))));
	const problems = $derived.by(() => {
		const off = new Set<string>();
		const stacked = new Set<string>();
		const boxes = placed
			.filter((entry) => entry.placement.key !== leavingKey)
			.map((entry) => ({ key: entry.placement.key, box: placedBox(entry.piece, entry.placement) }));

		for (const entry of boxes) {
			if (outside(entry.box, bed)) {
				off.add(entry.key);
			}
		}

		for (let index = 0; index < boxes.length; index += 1) {
			for (let other = index + 1; other < boxes.length; other += 1) {
				if (overlaps(boxes[index].box, boxes[other].box)) {
					stacked.add(boxes[index].key);
					stacked.add(boxes[other].key);
				}
			}
		}

		return { off, stacked };
	});
	const flagged = $derived(new Set([...problems.off, ...problems.stacked]));
	const messages = $derived([
		...(problems.off.size === 1 ? ['Uma peça passa da borda da mesa.'] : []),
		...(problems.off.size > 1 ? [`${problems.off.size} peças passam da borda da mesa.`] : []),
		...(problems.stacked.size > 0 ? [`${problems.stacked.size} peças estão uma em cima da outra.`] : []),
	]);
	const canExport = $derived(placed.length > 0 && flagged.size === 0 && leavingKey === null);
	const selected = $derived(selectedKey ? (placements.find((placement) => placement.key === selectedKey) ?? null) : null);

	onMount(() => {
		let cancelled = false;

		fetch(publicUrl('laser/pieces.json'))
			.then(async (response) => {
				if (!response.ok) {
					throw new Error(`Piece catalogue request failed with ${response.status}.`);
				}

				const data = (await response.json()) as PieceCatalogue;

				if (!cancelled) {
					catalogue = data;
				}
			})
			.catch((error: unknown) => {
				console.error(error);

				if (!cancelled) {
					loadFailed = true;
				}
			});

		return () => {
			cancelled = true;
		};
	});

	function find(key: string): Placement | undefined {
		return placements.find((placement) => placement.key === key);
	}

	function shapeOf(placement: Placement): LaserPiece | undefined {
		return pieces.get(placement.piece);
	}

	function snapHalf(value: number): number {
		return Math.round(value * 2) / 2;
	}

	/** Every press of a card's + adds another copy, at the first free spot on the bed. */
	function add(piece: LaserPiece): void {
		const others = placed.map((entry) => placedBox(entry.piece, entry.placement));
		let spot: { x: number; y: number; rotation: Rotation } = { x: MARGIN, y: MARGIN, rotation: 0 };

		for (const rotation of [0, 90] as Rotation[]) {
			const free = findFreeSpot(placedSize(piece, rotation), others, bed, GAP, MARGIN);

			if (free) {
				spot = { ...free, rotation };
				break;
			}
		}

		const key = `p${nextKey}`;
		nextKey += 1;
		placements.push({ key, piece: piece.id, ...spot });
		selectedKey = key;
	}

	/** Takes every piece off the bed. */
	function clearBed(): void {
		placements = [];
		selectedKey = null;
		leavingKey = null;
		drag = null;
	}

	function remove(key: string): void {
		placements = placements.filter((placement) => placement.key !== key);

		if (selectedKey === key) {
			selectedKey = null;
		}
	}

	function rotate(key: string): void {
		const placement = find(key);
		const piece = placement && shapeOf(placement);

		if (!placement || !piece) {
			return;
		}

		const before = placedSize(piece, placement.rotation);
		const rotation = ((placement.rotation + 90) % 360) as Rotation;
		const after = placedSize(piece, rotation);
		const centerX = placement.x + before.width / 2;
		const centerY = placement.y + before.height / 2;
		placement.rotation = rotation;
		placement.x = clamp(snapHalf(centerX - after.width / 2), 0, bed.width - after.width);
		placement.y = clamp(snapHalf(centerY - after.height / 2), 0, bed.height - after.height);
	}

	function nudge(key: string, dx: number, dy: number): void {
		const placement = find(key);
		const piece = placement && shapeOf(placement);

		if (!placement || !piece) {
			return;
		}

		const size = placedSize(piece, placement.rotation);
		placement.x = clamp(placement.x + dx, 0, bed.width - size.width);
		placement.y = clamp(placement.y + dy, 0, bed.height - size.height);
	}

	function pointOnBed(event: PointerEvent): { x: number; y: number } | null {
		const matrix = bedSvg?.getScreenCTM();

		if (!matrix) {
			return null;
		}

		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		return { x: point.x, y: point.y };
	}

	function onBed(point: { x: number; y: number }): boolean {
		return point.x >= 0 && point.y >= 0 && point.x <= bed.width && point.y <= bed.height;
	}

	function startDrag(event: PointerEvent, key: string): void {
		const placement = find(key);
		const point = pointOnBed(event);

		if (event.button !== 0 || !placement || !point) {
			return;
		}

		const target = event.currentTarget as SVGGElement;
		selectedKey = key;
		target.focus({ preventScroll: true });
		target.setPointerCapture(event.pointerId);
		drag = { key, pointerId: event.pointerId, dx: point.x - placement.x, dy: point.y - placement.y };
	}

	/** On the bed the piece stays inside it; with the pointer off the bed, the piece follows freely. */
	function moveDrag(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}

		const placement = find(drag.key);
		const piece = placement && shapeOf(placement);
		const point = pointOnBed(event);

		if (!placement || !piece || !point) {
			return;
		}

		const size = placedSize(piece, placement.rotation);
		const x = Math.round(point.x - drag.dx);
		const y = Math.round(point.y - drag.dy);

		if (onBed(point)) {
			leavingKey = null;
			placement.x = clamp(x, 0, bed.width - size.width);
			placement.y = clamp(y, 0, bed.height - size.height);
		} else {
			leavingKey = drag.key;
			placement.x = x;
			placement.y = y;
		}
	}

	function endDrag(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}

		const key = drag.key;
		drag = null;

		if (leavingKey === key) {
			leavingKey = null;
			remove(key);
		}
	}

	/** An interrupted drag never removes a piece: one left off the bed comes back inside it. */
	function cancelDrag(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}

		const placement = find(drag.key);
		const piece = placement && shapeOf(placement);
		drag = null;
		leavingKey = null;

		if (placement && piece) {
			const size = placedSize(piece, placement.rotation);
			placement.x = clamp(placement.x, 0, bed.width - size.width);
			placement.y = clamp(placement.y, 0, bed.height - size.height);
		}
	}

	function onPieceKey(event: KeyboardEvent, key: string): void {
		const step = event.shiftKey ? 10 : 1;

		switch (event.key) {
			case 'ArrowLeft':
				nudge(key, -step, 0);
				break;
			case 'ArrowRight':
				nudge(key, step, 0);
				break;
			case 'ArrowUp':
				nudge(key, 0, -step);
				break;
			case 'ArrowDown':
				nudge(key, 0, step);
				break;
			case 'r':
			case 'R':
				rotate(key);
				break;
			case 'Delete':
			case 'Backspace':
				remove(key);
				break;
			case 'Escape':
				selectedKey = null;
				(event.currentTarget as SVGGElement).blur();
				break;
			default:
				return;
		}

		event.preventDefault();
	}

	function onBedPointerDown(event: PointerEvent): void {
		if (!(event.target instanceof Element) || !event.target.closest('.placed')) {
			selectedKey = null;
		}
	}

	function download(name: string, text: string, type: string): void {
		const url = URL.createObjectURL(new Blob([text], { type }));
		const link = document.createElement('a');
		link.href = url;
		link.download = name;
		document.body.append(link);
		link.click();
		link.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	/**
	 * The typed name without a .dxf or .svg ending, with characters that file systems reject turned into
	 * hyphens. An empty field falls back to the default name.
	 */
	function fileBase(): string {
		const cleaned = fileName
			.trim()
			.replace(/\.(dxf|svg|pdf)$/i, '')
			.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
			.replace(/^[.\s]+/, '')
			.trim()
			.slice(0, MAX_NAME);
		return cleaned || EXPORT_NAME;
	}

	/** Inside the makerspace's laser computer, the map then plays the cut on the laser cutter. */
	function announceCut(): void {
		if (window.parent === window) {
			return;
		}

		const message: LaserCutMessage = {
			type: LASER_CUT_MESSAGE,
			width: bed.width,
			height: bed.height,
			paths: bedToCutPaths(placed),
		};
		window.parent.postMessage(message, window.location.origin);
	}

	function downloadFile(): void {
		const name = `${fileBase()}${FIT_CHOICES.find((choice) => choice.value === fit)?.suffix ?? ''}`;
		const fitted = placed.map((entry) => ({ piece: fitPiece(entry.piece, fit), placement: entry.placement }));

		if (format === 'pdf') {
			download(`${name}.pdf`, bedToPdf(bed, fitted), 'application/pdf');
		} else if (format === 'svg') {
			download(`${name}.svg`, bedToSvg(bed, fitted), 'image/svg+xml');
		} else {
			download(`${name}.dxf`, bedToDxf(bed, fitted), 'application/dxf');
		}

		announceCut();
	}


	function size(value: number): string {
		return `${Math.round(value)}`;
	}
</script>

{#snippet statusLine()}
	<div class="status" aria-live="polite">
		{#if leavingKey}
			<p>Solte fora da mesa para tirar a peça.</p>
		{:else if messages.length > 0}
			<ul class="problems">
				{#each messages as message (message)}
					<li>{message}</li>
				{/each}
			</ul>
		{:else if !catalogue}
			<p>&nbsp;</p>
		{:else if placed.length === 0}
			<p>Use o + para colocar peças na mesa.</p>
		{:else}
			<p>{placed.length} {placed.length === 1 ? 'peça' : 'peças'} na mesa. Pronto para baixar.</p>
		{/if}
	</div>
{/snippet}

{#snippet exportControls()}
	<div class="export" role="group" aria-label="baixar para a laser">
		<div class="field" role="radiogroup" aria-label="formato">
			<span class="field-title" aria-hidden="true">baixar</span>
			<div class="formats">
				{#each FORMATS as option (option.value)}
					<label class="format">
						<input type="radio" name="format" value={option.value} bind:group={format} />
						<span>{option.label}</span>
					</label>
				{/each}
			</div>
		</div>
		<div class="field" role="radiogroup" aria-labelledby="fit-title">
			<span class="field-title" id="fit-title">encaixe</span>
			<div class="formats">
				{#each FIT_CHOICES as option (option.value)}
					<label class="format">
						<input type="radio" name="fit" value={option.value} bind:group={fit} />
						<span>{option.label}</span>
					</label>
				{/each}
			</div>
		</div>
		<label class="field file-name">
			<span class="field-title">nome do arquivo</span>
			<input type="text" bind:value={fileName} maxlength={MAX_NAME} placeholder={EXPORT_NAME} spellcheck="false" autocomplete="off" />
		</label>
		<button type="button" class="primary" disabled={!canExport} onclick={downloadFile}>baixar</button>
	</div>
{/snippet}

{#snippet bedControls()}
	<div class="bed-size" role="group" aria-label="tamanho da mesa">
		{#if format === 'pdf'}
			<p class="fixed-size">A4 deitado, {A4_LANDSCAPE.width} × {A4_LANDSCAPE.height} mm</p>
		{:else}
			<label>
				<span class="axis" aria-hidden="true">L</span>
				<input type="number" aria-label="largura" min={MIN_SIDE} max={MAX_SIDE} step="1" bind:value={widthInput} />
			</label>
			<label>
				<span class="axis" aria-hidden="true">A</span>
				<input type="number" aria-label="altura" min={MIN_SIDE} max={MAX_SIDE} step="1" bind:value={heightInput} />
			</label>
			<span class="unit">mm</span>
		{/if}
	</div>
	<div class="selection" role="group" aria-label="peça selecionada">
		<button type="button" class="secondary" disabled={!selected} onclick={() => selectedKey && rotate(selectedKey)}>
			girar 90°
		</button>
		<button type="button" class="primary" aria-label="limpar a mesa" disabled={placed.length === 0} onclick={clearBed}>
			limpar
		</button>
	</div>
{/snippet}

<div class="laser">
	<aside class="panel">
		<header>
			<h1>mesa de corte</h1>
			{#if catalogue}
				<p class="source">peças de {catalogue.sources.join(' e ')}</p>
			{/if}
		</header>

		<section aria-labelledby="pieces-title">
			<h2 id="pieces-title">peças</h2>
			{#if loadFailed}
				<p class="note">Não foi possível carregar as peças.</p>
			{:else if !catalogue}
				<p class="note">Carregando as peças…</p>
			{:else}
				<ul class="catalogue">
					{#each catalogue.pieces as piece (piece.id)}
						<li class="card">
							<div class="thumb">
								<svg
									viewBox="-1 -1 {piece.width + 2} {piece.height + 2}"
									style:width="{((piece.width + 2) / (longest + 2)) * 100}%"
									aria-hidden="true"
								>
									<path d={pathData(piece.contours)} fill-rule="evenodd" vector-effect="non-scaling-stroke" />
								</svg>
							</div>
							<button type="button" class="primary add" aria-label="colocar {piece.label}" title={piece.label} onclick={() => add(piece)}>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M12 5v14M5 12h14" />
								</svg>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#if compact}
			<section class="controls" aria-label="mesa e arquivo">
				{@render statusLine()}
				{@render exportControls()}
				{@render bedControls()}
			</section>
		{/if}
	</aside>

	<main class="work">
		{#if !compact}
			<div class="toolbar top" bind:this={topBar} style:margin-left="{barInset.left}px" style:margin-right="{barInset.right}px">
				{@render statusLine()}
				{@render exportControls()}
			</div>
		{/if}

		<div class="frame" bind:this={frameBox}>
			<svg
				bind:this={bedSvg}
				class="bed"
				viewBox="{-PAD} {-PAD} {bed.width + PAD * 2} {bed.height + PAD * 2}"
				role="group"
				aria-label="mesa de {size(bed.width)} por {size(bed.height)} milímetros"
				onpointerdown={onBedPointerDown}
			>
				<defs>
					<pattern id="bed-grid" width="10" height="10" patternUnits="userSpaceOnUse">
						<path d="M10 0H0V10" class="grid-minor" vector-effect="non-scaling-stroke" />
					</pattern>
					<pattern id="bed-grid-major" width="50" height="50" patternUnits="userSpaceOnUse">
						<path d="M50 0H0V50" class="grid-major" vector-effect="non-scaling-stroke" />
					</pattern>
					<pattern id="bed-hazard" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
						<rect width="3" height="6" class="hazard-light" />
						<rect x="3" width="3" height="6" class="hazard-dark" />
					</pattern>
				</defs>
				<rect class="sheet" width={bed.width} height={bed.height} />
				<rect width={bed.width} height={bed.height} fill="url(#bed-grid)" />
				<rect width={bed.width} height={bed.height} fill="url(#bed-grid-major)" />
				<rect class="edge" bind:this={bedEdge} width={bed.width} height={bed.height} vector-effect="non-scaling-stroke" />

				{#each placed as entry (entry.placement.key)}
					<g
						class="placed"
						class:selected={selectedKey === entry.placement.key}
						class:leaving={leavingKey === entry.placement.key}
						transform={svgTransform(entry.piece, entry.placement)}
						tabindex="0"
						role="button"
						aria-label="{entry.piece.label} em x {size(entry.placement.x)}, y {size(entry.placement.y)} milímetros, girada {entry.placement.rotation} graus"
						aria-pressed={selectedKey === entry.placement.key}
						onpointerdown={(event) => startDrag(event, entry.placement.key)}
						onpointermove={moveDrag}
						onpointerup={endDrag}
						onpointercancel={cancelDrag}
						onfocus={() => (selectedKey = entry.placement.key)}
						onkeydown={(event) => onPieceKey(event, entry.placement.key)}
					>
						<rect class="grab" width={entry.piece.width} height={entry.piece.height} />
						<path class="shape" d={pathData(entry.piece.contours)} fill-rule="evenodd" vector-effect="non-scaling-stroke" />
						{#if flagged.has(entry.placement.key)}
							<path class="hazard" d={pathData(entry.piece.contours)} fill-rule="evenodd" fill="url(#bed-hazard)" />
						{/if}
					</g>
				{/each}
			</svg>
		</div>

		{#if !compact}
			<div class="toolbar bottom" style:margin-left="{barInset.left}px" style:margin-right="{barInset.right}px">
				{@render bedControls()}
			</div>
		{/if}
	</main>
</div>

<style>
	.laser {
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-columns: minmax(11rem, 14rem) minmax(0, 1fr);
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

	/* The panel's scroll bar stays in sight, so it is clear there is more below: a light track with an ink edge and
	   a purple thumb, the colour of usable things. */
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

	@supports not selector(::-webkit-scrollbar) {
		.panel {
			scrollbar-color: var(--color-purple) var(--color-white);
			scrollbar-width: auto;
		}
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

	.note {
		margin: 0 0 var(--space-2);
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
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
	}

	.thumb {
		min-width: 0;
	}

	.thumb svg {
		display: block;
		height: auto;
	}

	.thumb path,
	.shape {
		fill: #deb47a;
		stroke: var(--color-ink);
		stroke-width: 1.5;
	}

	input {
		box-sizing: border-box;
		width: 5.5rem;
		min-height: 44px;
		padding: 0 var(--space-2);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-1) solid var(--color-border);
		border-radius: var(--radius-none);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
	}

	label {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--text-body-sm);
	}

	.unit {
		font-size: var(--text-body-sm);
	}

	.file-name input {
		width: 12rem;
	}

	.formats {
		display: inline-flex;
	}

	/* Three radio buttons drawn as one segmented control: the chosen format is highlighted. */
	.format input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.format span {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 var(--space-3);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-1) solid var(--color-border);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	/* A control with its title above it, aligned left, in the same label style as the section titles. */
	.field {
		display: inline-flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-1);
	}

	.field-title {
		color: var(--color-fg-strong);
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		letter-spacing: var(--tracking-label);
		line-height: var(--leading-none);
		text-transform: uppercase;
	}

	.format + .format span {
		border-left: 0;
	}

	.format input:checked + span {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	.format input:focus-visible + span {
		outline: var(--stroke-button) solid var(--color-border);
		outline-offset: 2px;
	}

	.fixed-size {
		margin: 0;
		font-size: var(--text-body-sm);
	}

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	/*
	 * Above the bed, the export controls stay on one line that spans the bed exactly: format, fit, file name and
	 * the download button. The file name field takes the room that is left, so the line fits a narrow bed too.
	 */
	.toolbar.top .export {
		flex: 1 1 100%;
		flex-wrap: nowrap;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.toolbar.top .export > * {
		flex: none;
	}

	.toolbar.top .export > .file-name {
		flex: 1 1 auto;
		min-width: 0;
		align-items: stretch;
	}

	.toolbar.top .file-name input {
		width: 100%;
		min-width: 6rem;
	}

	.toolbar.top .format span {
		padding: 0 var(--space-2);
	}

	.bed-size,
	.selection,
	.export {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	/* The titled fields are taller, so the export row lines its controls up along the bottom. */
	.export {
		align-items: flex-end;
	}

	.selection {
		justify-content: flex-end;
	}

	.axis {
		color: var(--color-fg-strong);
		font-weight: var(--weight-bold);
	}

	/* Below the bed, one line spanning the bed: the bed size at its left edge, the buttons at its right edge. */
	.toolbar.bottom {
		flex-wrap: nowrap;
	}

	.toolbar.bottom .bed-size,
	.toolbar.bottom .selection {
		flex: none;
		flex-wrap: nowrap;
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

	.add {
		width: 44px;
		height: 44px;
		padding: 0;
	}

	.add svg {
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

	button:focus-visible,
	input:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.work {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
		min-height: 0;
		padding: var(--space-4);
	}

	.status {
		min-height: 1.5em;
		color: var(--color-fg-strong);
		font-size: var(--text-body-sm);
	}

	.status p,
	.problems {
		margin: 0;
	}

	.problems {
		padding-left: var(--space-4);
	}

	.frame {
		flex: 1;
		min-height: 0;
		display: flex;
	}

	.bed {
		width: 100%;
		height: 100%;
		touch-action: none;
		user-select: none;
	}

	.sheet {
		fill: var(--color-white);
	}

	.grid-minor {
		fill: none;
		stroke: var(--color-paper);
		stroke-width: 1;
	}

	.grid-major {
		fill: none;
		stroke: #d6d1c4;
		stroke-width: 1;
	}

	.edge {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2;
	}

	.hazard-light {
		fill: var(--color-yellow);
	}

	.hazard-dark {
		fill: var(--color-ink);
	}

	.hazard {
		opacity: 0.55;
		pointer-events: none;
	}

	.placed {
		cursor: grab;
		outline: none;
	}

	.placed:active {
		cursor: grabbing;
	}

	/* Holes and slots would let a press fall through to the bed; the whole piece box can be grabbed. */
	.grab {
		fill: transparent;
	}

	.placed.selected .shape {
		stroke: var(--color-purple);
		stroke-width: 3;
	}

	.placed.leaving {
		opacity: 0.4;
	}

	/*
	 * A short screen, such as a phone held sideways: everything is smaller, the left column holds the pieces in
	 * two columns and, under them, the status, export and bed controls (it scrolls if it must), and the bed takes
	 * the whole right side.
	 */
	@media (max-height: 480px) {
		.laser {
			grid-template-columns: 14rem minmax(0, 1fr);
			font-size: var(--text-body-sm);
		}

		.panel {
			gap: var(--space-3);
			padding: var(--space-3);
		}

		h1 {
			font-size: var(--text-body-lg);
		}

		/* The bar above already says what this is; the source files' names give way to the controls. */
		.source {
			display: none;
		}

		.status,
		.note {
			font-size: 12px;
		}

		h2,
		.field-title {
			margin-bottom: var(--space-1);
			font-size: 12px;
		}

		.catalogue {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 6px;
		}

		.card {
			gap: var(--space-1);
			padding: var(--space-1);
		}

		.add {
			width: 28px;
			height: 28px;
			min-height: 28px;
		}

		.add svg {
			width: var(--space-4);
			height: var(--space-4);
		}

		.controls {
			display: flex;
			flex-direction: column;
			gap: var(--space-2);
		}

		.controls .export {
			flex-direction: column;
			align-items: stretch;
			gap: var(--space-2);
		}

		.field {
			gap: 0;
		}

		.file-name {
			align-items: stretch;
		}

		.file-name input {
			width: 100%;
		}

		button,
		.format span {
			min-height: 28px;
			padding: 0 var(--space-2);
			font-size: 12px;
		}

		input {
			width: 3.75rem;
			min-height: 28px;
			font-size: var(--text-body-sm);
		}

		.bed-size {
			flex-wrap: nowrap;
			gap: var(--space-1);
		}

		.selection {
			justify-content: flex-start;
		}

		.work {
			padding: var(--space-3);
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
