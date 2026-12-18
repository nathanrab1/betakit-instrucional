<script lang="ts">
	import { onMount } from 'svelte';
	import {
		LIGHTS,
		MAX_SHAPES,
		SHAPES,
		SIZE,
		WALL,
		readLight,
		sampleShapes,
		shapePath,
		starArm,
		writeLight,
		type LightId,
		type LightShape,
		type ShapeKind,
	} from '../light/lightStore';

	/** How close to a shape's edge, in screen pixels, a press grabs the edge to resize instead of the middle to move. */
	const EDGE_GRAB = 12;
	/** Keyboard steps, in wall units: arrows move, + and − resize; with Shift, four times as far. */
	const KEY_STEP = 6;
	/** A new shape's size, in wall units. */
	const START_SIZE: Record<ShapeKind, number> = { circle: 140, square: 110, heart: 130, star: 140 };
	/** How far apart new shapes of one kind land, so a second one does not hide the first. */
	const NEW_SHIFT = 16;
	/** The chosen square's handles, in wall units. */
	const HANDLE = 9;

	type Edges = { left: boolean; right: boolean; top: boolean; bottom: boolean };
	type Grab = { index: number; mode: 'move' } | { index: number; mode: 'scale' } | { index: number; mode: 'stretch'; edges: Edges };
	type Drag = Grab & { pointer: number; dx: number; dy: number; start: LightShape; reach: number };

	let shapes = $state<LightShape[]>(sampleShapes());
	let selected = $state<number | null>(null);
	let light = $state<LightId>('red');
	let wall: SVGSVGElement | undefined = $state();
	let drag: Drag | null = null;
	let cursor = $state('default');
	/** The wall shows a focus ring only when reached with the keyboard, never after a click or a touch on it. */
	let keyboardFocus = $state(false);
	let pressing = false;
	/** A shape being moved with the pointer outside the wall: let go, it is taken away. */
	let trashing = $state(false);
	/** The “i” card with how to use the table. */
	let helpOpen = $state(false);
	let helpButton: HTMLButtonElement | undefined = $state();
	let helpCard: HTMLElement | undefined = $state();
	/** A canvas only for asking whether a point is inside a shape or on its edge. */
	let probe: CanvasRenderingContext2D | null = null;

	const colors = new Map<string, string>(LIGHTS.map((entry) => [entry.id, entry.color]));
	const full = $derived(shapes.length >= MAX_SHAPES);
	const chosen = $derived(selected === null ? null : shapes[selected] ?? null);

	onMount(() => {
		shapes = readLight() ?? sampleShapes();
		probe = document.createElement('canvas').getContext('2d');
		// Delete takes the chosen shape away wherever the focus is, not only on the wall.
		const onDelete = (event: KeyboardEvent): void => {
			if (event.key === 'Escape' && helpOpen) {
				event.preventDefault();
				closeHelp();
				return;
			}

			if ((event.key === 'Delete' || event.key === 'Backspace') && !event.defaultPrevented && selected !== null) {
				event.preventDefault();
				remove();
			}
		};
		// A press outside the card and its button closes the card.
		const onOutside = (event: PointerEvent): void => {
			if (helpOpen && event.target instanceof Node && !helpCard?.contains(event.target) && !helpButton?.contains(event.target)) {
				helpOpen = false;
			}
		};
		window.addEventListener('keydown', onDelete);
		window.addEventListener('pointerdown', onOutside, true);
		return () => {
			window.removeEventListener('keydown', onDelete);
			window.removeEventListener('pointerdown', onOutside, true);
		};
	});

	function closeHelp(): void {
		helpOpen = false;
		helpButton?.focus();
	}

	/** Whether the pointer is off the wall: over the panel or anywhere around it. */
	function offWall(event: PointerEvent): boolean {
		const box = wall?.getBoundingClientRect();
		return !box || event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
	}

	function save(): void {
		writeLight($state.snapshot(shapes));
	}

	function clamp(value: number, low: number, high: number): number {
		return Math.min(high, Math.max(low, value));
	}

	/** The colour for new shapes; with a shape chosen, it takes the colour too. */
	function pickLight(id: LightId): void {
		light = id;

		if (chosen) {
			chosen.light = id;
			save();
		}
	}

	function add(kind: ShapeKind): void {
		if (full) {
			return;
		}

		const same = shapes.filter((shape) => shape.kind === kind).length;
		const shift = ((same % 5) - 2) * NEW_SHIFT;
		const size = START_SIZE[kind];
		shapes.push({ light, kind, x: WALL.width / 2 + shift, y: WALL.height / 2 + shift, w: size, h: size });
		selected = shapes.length - 1;
		save();
	}

	function remove(): void {
		if (selected === null) {
			return;
		}

		shapes.splice(selected, 1);
		selected = null;
		save();
	}

	function clearWall(): void {
		shapes = [];
		selected = null;
		save();
	}

	/** The pointer in wall units, and how many wall units one screen pixel is. */
	function wallPoint(event: PointerEvent): { x: number; y: number; unit: number } | null {
		const matrix = wall?.getScreenCTM();

		if (!wall || !matrix) {
			return null;
		}

		const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
		return { x: point.x, y: point.y, unit: 1 / matrix.a };
	}

	/** Which of the square's sides the point is on, within `band`; none when it is not near the square. */
	function squareEdges(shape: LightShape, x: number, y: number, band: number): Edges | null {
		const left = shape.x - shape.w / 2;
		const right = shape.x + shape.w / 2;
		const top = shape.y - shape.h / 2;
		const bottom = shape.y + shape.h / 2;

		if (x < left - band || x > right + band || y < top - band || y > bottom + band) {
			return null;
		}

		const nearLeft = Math.abs(x - left) <= band;
		const nearRight = Math.abs(x - right) <= band;
		const nearTop = Math.abs(y - top) <= band;
		const nearBottom = Math.abs(y - bottom) <= band;
		// A square smaller than two bands: take the nearer side.
		return {
			left: nearLeft && (!nearRight || x < shape.x),
			right: nearRight && (!nearLeft || x >= shape.x),
			top: nearTop && (!nearBottom || y < shape.y),
			bottom: nearBottom && (!nearTop || y >= shape.y),
		};
	}

	/** The topmost shape under the point, and whether the press moves it, resizes it evenly or stretches its sides. */
	function hit(x: number, y: number, unit: number): Grab | null {
		const band = EDGE_GRAB * unit;

		for (let index = shapes.length - 1; index >= 0; index -= 1) {
			const shape = shapes[index];

			if (shape.kind === 'square') {
				const edges = squareEdges(shape, x, y, band);

				if (edges) {
					return edges.left || edges.right || edges.top || edges.bottom ? { index, mode: 'stretch', edges } : { index, mode: 'move' };
				}

				continue;
			}

			if (!probe) {
				continue;
			}

			const path = new Path2D(shapePath(shape));
			probe.lineWidth = band * 2;

			if (probe.isPointInStroke(path, x, y)) {
				return { index, mode: 'scale' };
			}

			if (probe.isPointInPath(path, x, y)) {
				return { index, mode: 'move' };
			}
		}

		return null;
	}

	/** A resize cursor along the line from the shape's centre through the pointer. */
	function angleCursor(shape: LightShape, x: number, y: number): string {
		const angle = ((Math.atan2(y - shape.y, x - shape.x) * 180) / Math.PI + 180) % 180;

		if (angle < 22.5 || angle >= 157.5) {
			return 'ew-resize';
		}

		if (angle < 67.5) {
			return 'nwse-resize';
		}

		return angle < 112.5 ? 'ns-resize' : 'nesw-resize';
	}

	function edgesCursor(edges: Edges): string {
		const across = edges.left || edges.right;
		const down = edges.top || edges.bottom;

		if (across && down) {
			return (edges.left && edges.top) || (edges.right && edges.bottom) ? 'nwse-resize' : 'nesw-resize';
		}

		return across ? 'ew-resize' : 'ns-resize';
	}

	function grabCursor(grab: Grab | null, x: number, y: number): string {
		if (!grab) {
			return 'default';
		}

		if (grab.mode === 'stretch') {
			return edgesCursor(grab.edges);
		}

		return grab.mode === 'scale' ? angleCursor(shapes[grab.index], x, y) : 'move';
	}

	function onPointerDown(event: PointerEvent): void {
		pressing = true;
		keyboardFocus = false;
		const point = wallPoint(event);

		if (!point || !wall) {
			return;
		}

		const grab = hit(point.x, point.y, point.unit);

		if (!grab) {
			selected = null;
			return;
		}

		event.preventDefault();
		// The pressed shape comes to the top, so it stays the one grabbed where shapes overlap.
		const [shape] = shapes.splice(grab.index, 1);
		shapes.push(shape);
		const index = shapes.length - 1;
		selected = index;
		light = shape.light;
		drag = {
			...grab,
			index,
			pointer: event.pointerId,
			dx: shape.x - point.x,
			dy: shape.y - point.y,
			start: { ...shape },
			reach: Math.max(1, Math.hypot(point.x - shape.x, point.y - shape.y)),
		};
		wall.setPointerCapture(event.pointerId);
	}

	function onPointerMove(event: PointerEvent): void {
		const point = wallPoint(event);

		if (!point) {
			return;
		}

		if (!drag || drag.pointer !== event.pointerId) {
			cursor = grabCursor(hit(point.x, point.y, point.unit), point.x, point.y);
			return;
		}

		const shape = shapes[drag.index];
		const { start } = drag;

		if (drag.mode === 'move') {
			// Off the wall the shape follows freely and fades: let go there, it is taken away.
			trashing = offWall(event);
			shape.x = trashing ? point.x + drag.dx : clamp(point.x + drag.dx, 0, WALL.width);
			shape.y = trashing ? point.y + drag.dy : clamp(point.y + drag.dy, 0, WALL.height);
			cursor = trashing ? 'no-drop' : 'move';
		} else if (drag.mode === 'scale') {
			// The edge follows the pointer: the size grows with the pointer's distance from the centre.
			const size = clamp((start.w * Math.hypot(point.x - start.x, point.y - start.y)) / drag.reach, SIZE.min, SIZE.max);
			shape.w = size;
			shape.h = size;
			cursor = angleCursor(shape, point.x, point.y);
		} else {
			// The grabbed sides follow the pointer; the opposite sides stay put.
			let left = start.x - start.w / 2;
			let right = start.x + start.w / 2;
			let top = start.y - start.h / 2;
			let bottom = start.y + start.h / 2;

			if (drag.edges.left) {
				left = clamp(point.x, right - SIZE.max, right - SIZE.min);
			} else if (drag.edges.right) {
				right = clamp(point.x, left + SIZE.min, left + SIZE.max);
			}

			if (drag.edges.top) {
				top = clamp(point.y, bottom - SIZE.max, bottom - SIZE.min);
			} else if (drag.edges.bottom) {
				bottom = clamp(point.y, top + SIZE.min, top + SIZE.max);
			}

			shape.x = (left + right) / 2;
			shape.y = (top + bottom) / 2;
			shape.w = right - left;
			shape.h = bottom - top;
		}
	}

	function onPointerUp(event: PointerEvent): void {
		pressing = false;

		if (!drag || drag.pointer !== event.pointerId) {
			return;
		}

		drag = null;

		if (trashing) {
			trashing = false;
			cursor = 'default';
			remove();
			return;
		}

		save();
	}

	function onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();

			if (shapes.length > 0) {
				selected = selected === null ? shapes.length - 1 : (selected + shapes.length - 1) % shapes.length;
				light = shapes[selected].light;
			}

			return;
		}

		if (!chosen) {
			return;
		}

		const step = KEY_STEP * (event.shiftKey ? 4 : 1);
		const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
		const move = moves[event.key];

		if (move) {
			chosen.x = clamp(chosen.x + move[0] * step, 0, WALL.width);
			chosen.y = clamp(chosen.y + move[1] * step, 0, WALL.height);
		} else if (event.key === '+' || event.key === '=' || event.key === '-' || event.key === '_') {
			const grow = event.key === '+' || event.key === '=' ? step : -step;
			chosen.w = clamp(chosen.w + grow, SIZE.min, SIZE.max);
			chosen.h = clamp(chosen.h + grow, SIZE.min, SIZE.max);
		} else if (event.key === 'Delete' || event.key === 'Backspace') {
			remove();
		} else if (event.key === 'Escape') {
			selected = null;
			return;
		} else {
			return;
		}

		event.preventDefault();
		save();
	}

	/** Where the chosen shape's yellow handles go: the square's corners and sides, the others' right edge. */
	function handles(shape: LightShape): { x: number; y: number }[] {
		const rx = shape.w / 2;
		const ry = shape.h / 2;

		if (shape.kind === 'star') {
			return [starArm(shape)];
		}

		if (shape.kind !== 'square') {
			return [{ x: shape.x + rx, y: shape.kind === 'heart' ? shape.y - ry * 0.35 : shape.y }];
		}

		const spots: { x: number; y: number }[] = [];

		for (const dy of [-1, 0, 1]) {
			for (const dx of [-1, 0, 1]) {
				if (dx !== 0 || dy !== 0) {
					spots.push({ x: shape.x + dx * rx, y: shape.y + dy * ry });
				}
			}
		}

		return spots;
	}

	function lightLabel(id: LightId): string {
		return LIGHTS.find((entry) => entry.id === id)?.label ?? id;
	}

	function shapeLabel(kind: ShapeKind): string {
		return SHAPES.find((entry) => entry.id === kind)?.label ?? kind;
	}

	/** A shape's icon for the panel, in a 24-unit box. */
	function iconPath(kind: ShapeKind): string {
		return shapePath({ light: 'red', kind, x: 12, y: 12, w: kind === 'square' ? 16 : 18, h: kind === 'square' ? 16 : 18 });
	}
</script>

<div class="light">
	<aside class="panel" class:drop={trashing}>
		{#if trashing}
			<p class="drop-note">solte para tirar</p>
		{/if}
		<header>
			<h1>mesa de luz</h1>
			<button
				type="button"
				class="primary info"
				bind:this={helpButton}
				aria-label="como usar"
				title="como usar"
				aria-expanded={helpOpen}
				aria-controls="light-help"
				onclick={() => (helpOpen = !helpOpen)}
			>i</button>
		</header>

		<section aria-labelledby="color-title">
			<h2 id="color-title">cor</h2>
			<div class="colors" role="radiogroup" aria-labelledby="color-title">
				{#each LIGHTS as entry (entry.id)}
					<button
						type="button"
						class="color"
						role="radio"
						aria-checked={light === entry.id}
						aria-label="luz {entry.label}"
						title="luz {entry.label}"
						style:--light={entry.color}
						onclick={() => pickLight(entry.id)}
					></button>
				{/each}
			</div>
		</section>

		<section aria-labelledby="shapes-title">
			<h2 id="shapes-title">formas</h2>
			<ul class="catalogue">
				{#each SHAPES as shape (shape.id)}
					<li class="card">
						<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
							<path d={iconPath(shape.id)} fill={colors.get(light)} />
						</svg>
						<span class="name">{shape.label}</span>
						<button
							type="button"
							class="primary add"
							aria-label="colocar {shape.label} de luz {lightLabel(light)}"
							title="colocar {shape.label}"
							disabled={full}
							onclick={() => add(shape.id)}
						>
							<svg class="plus" viewBox="0 0 24 24" aria-hidden="true">
								<path d="M12 5v14M5 12h14" />
							</svg>
							<!-- On a short screen the card shrinks to this button, so it shows the shape itself. -->
							<svg class="mini" viewBox="0 0 24 24" aria-hidden="true">
								<path d={iconPath(shape.id)} fill={colors.get(light)} />
							</svg>
						</button>
					</li>
				{/each}
			</ul>
			{#if full}
				<p class="hint">A parede está cheia: tire uma forma para colocar outra.</p>
			{/if}
		</section>

		<section class="actions" aria-label="forma escolhida e parede">
			<button type="button" class="secondary" disabled={selected === null} onclick={remove}>tirar</button>
			<button type="button" class="primary" aria-label="limpar a parede" disabled={shapes.length === 0} onclick={clearWall}>limpar</button>
		</section>
	</aside>

	<section class="help" id="light-help" bind:this={helpCard} hidden={!helpOpen} aria-labelledby="light-help-title">
		<div class="help-head">
			<h2 id="light-help-title">Como usar a mesa de luz</h2>
			<button type="button" class="secondary close" aria-label="Fechar" onclick={closeHelp}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
			</button>
		</div>
		<ol>
			<li>Escolha a <b>cor</b> nos quadradinhos: vermelho, verde ou azul.</li>
			<li>Toque no <b>+</b> de uma forma para colocá-la na parede.</li>
			<li>Arraste o <b>meio</b> da forma para mover e a <b>borda</b> para mudar o tamanho. O quadrado estica e vira retângulo.</li>
			<li>Onde as luzes se cruzam, as cores se misturam: vermelho + verde = amarelo, verde + azul = ciano, azul + vermelho = magenta, e as três juntas = branco.</li>
			<li>Para tirar uma forma, arraste para fora da parede ou aperte <b>Delete</b>. <b>limpar</b> tira todas.</li>
		</ol>
		<p>A sua parede fica salva neste navegador.</p>
	</section>

	<main class="work">
		<div class="frame">
			<svg
				bind:this={wall}
				class="wall"
				class:ringed={keyboardFocus}
				viewBox="0 0 {WALL.width} {WALL.height}"
				role="application"
				tabindex="0"
				aria-label="Parede de luz com {shapes.length} {shapes.length === 1 ? 'forma' : 'formas'}. Enter escolhe uma forma, setas movem, mais e menos mudam o tamanho, Delete tira."
				style:cursor
				onpointerdown={onPointerDown}
				onpointermove={onPointerMove}
				onpointerup={onPointerUp}
				onpointercancel={onPointerUp}
				onkeydown={onKeyDown}
				onfocus={() => (keyboardFocus = !pressing)}
				onblur={() => (keyboardFocus = false)}
			>
				<rect width={WALL.width} height={WALL.height} fill="#000" />
				<g class="lights">
					{#each shapes as shape, index (index)}
						<path d={shapePath(shape)} fill={colors.get(shape.light)} class:leaving={trashing && index === selected} />
					{/each}
				</g>
				{#if chosen}
					<path class="chosen" d={shapePath(chosen)} />
					{#each handles(chosen) as spot, index (index)}
						<rect class="handle" x={spot.x - HANDLE / 2} y={spot.y - HANDLE / 2} width={HANDLE} height={HANDLE} />
					{/each}
				{/if}
			</svg>
		</div>
		<p class="visually-hidden" role="status">
			{chosen ? `${shapeLabel(chosen.kind)} de luz ${lightLabel(chosen.light)} escolhido` : ''}
		</p>
	</main>
</div>

<style>
	.light {
		user-select: none;
		-webkit-user-select: none;
		-webkit-tap-highlight-color: transparent;
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-columns: minmax(12rem, 15rem) minmax(0, 1fr);
		background: var(--color-bg-editorial);
		color: var(--color-fg);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	.panel {
		position: relative;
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

	.hint {
		margin: var(--space-2) 0 0;
		font-size: var(--text-body-sm);
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.info {
		flex: none;
		width: 40px;
		min-height: 40px;
		height: 40px;
		padding: 0;
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
	}

	.help {
		position: absolute;
		z-index: 2;
		top: var(--space-4);
		left: 50%;
		transform: translateX(-50%);
		box-sizing: border-box;
		width: min(560px, calc(100% - 2 * var(--space-4)));
		max-height: calc(100% - 2 * var(--space-4));
		overflow: auto;
		padding: var(--space-4) var(--space-5);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		color: var(--color-fg);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
		user-select: text;
		-webkit-user-select: text;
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
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
		letter-spacing: 0;
		text-transform: none;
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

	.close {
		width: 40px;
		min-height: 40px;
		height: 40px;
		padding: 0;
	}

	.close svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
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
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
	}

	.icon {
		width: 28px;
		height: 28px;
	}

	.icon path {
		stroke: var(--color-ink);
		stroke-width: 1.5;
	}

	.colors {
		display: flex;
		gap: var(--space-3);
	}

	/* A square of light; the chosen one is ringed in yellow, like the embroidery's thread. */
	.color {
		width: 40px;
		min-height: 40px;
		height: 40px;
		padding: 0;
		background: var(--light);
	}

	.color[aria-checked='true'] {
		outline: var(--stroke-button) solid var(--color-yellow);
		outline-offset: 2px;
		box-shadow: none;
	}

	.name {
		color: var(--color-fg-strong);
		font-weight: var(--weight-bold);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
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

	.add .mini {
		display: none;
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

	.wall:focus {
		outline: none;
	}

	button:focus-visible,
	.wall.ringed {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.work {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		min-height: 0;
		padding: var(--space-6);
		background: #B4B4C7;
	}

	.frame {
		container-type: size;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
	}

	/* As large as fits, keeping the wall's shape. */
	.wall {
		display: block;
		width: min(100cqw, 100cqh * 480 / 270);
		height: auto;
		aspect-ratio: 480 / 270;
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard);
		touch-action: none;
		user-select: none;
	}

	/* Light adds up where circles overlap: screen blending of pure red, green and blue is exactly that sum. */
	.lights {
		isolation: isolate;
	}

	.lights path {
		mix-blend-mode: screen;
	}

	.lights path.leaving {
		opacity: 0.35;
	}

	/* While a shape is dragged off the wall, the panel says it can be dropped there to take it away. */
	.panel.drop {
		outline: var(--stroke-2) dashed var(--color-border);
		outline-offset: calc(-1 * var(--space-2));
	}

	.drop-note {
		position: absolute;
		inset: var(--space-4) var(--space-4) auto;
		z-index: 1;
		margin: 0;
		padding: var(--space-3);
		background: var(--color-yellow);
		color: var(--color-fg-on-highlight);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		text-align: center;
	}

	.chosen {
		fill: none;
		stroke: var(--color-white);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		vector-effect: non-scaling-stroke;
		pointer-events: none;
	}

	.handle {
		fill: var(--color-yellow);
		stroke: var(--color-ink);
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
		pointer-events: none;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media (max-width: 640px), (max-height: 480px) and (max-width: 900px) {
		.light {
			grid-template-columns: minmax(9rem, 11rem) minmax(0, 1fr);
		}

		.panel {
			gap: var(--space-3);
			padding: var(--space-3);
		}

		h1 {
			font-size: var(--text-heading-sm);
		}

		.work {
			padding: var(--space-3);
		}
	}

	/* A phone held sideways: the hint goes, and the shapes become a row of buttons showing each shape, so the colours,
	   the shapes and the actions all fit beside the wall. */
	@media (max-height: 480px) {
		.light {
			grid-template-columns: 12.5rem minmax(0, 1fr);
		}

		.panel {
			gap: var(--space-3);
			padding: var(--space-3);
			overflow-x: hidden;
		}

		h1 {
			white-space: nowrap;
		}

		.actions {
			flex-wrap: nowrap;
		}

		h1 {
			font-size: var(--text-body-lg);
		}

		h2 {
			margin-bottom: var(--space-1);
		}

		.colors {
			gap: var(--space-2);
		}

		.color {
			width: 36px;
			min-height: 36px;
			height: 36px;
		}

		.catalogue {
			flex-direction: row;
			gap: var(--space-2);
		}

		.card {
			display: block;
			padding: 0;
			background: none;
			border: 0;
		}

		.card > .icon,
		.name,
		.add .plus {
			display: none;
		}

		/* Four shape buttons, as small as the colour squares, fit the narrow panel's row. */
		.add {
			width: 36px;
			height: 36px;
			min-height: 36px;
		}

		.add .mini {
			display: block;
		}

		.add .mini path {
			stroke: var(--color-ink);
			stroke-width: 1.5;
		}

		.actions button {
			min-height: 40px;
			padding: var(--space-2) var(--space-3);
		}
	}
</style>
