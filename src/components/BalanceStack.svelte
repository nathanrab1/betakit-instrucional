<script lang="ts">
	import { onMount } from 'svelte';
	import { markPart } from '../badges/badgeStore';
	import { PixelCanvas, loop, palette } from '../games/canvas';
	import { BalanceWorld, FLOOR_Y, HEIGHT, WIDTH } from '../balance/balanceWorld';
	import { pieceContains, type Piece } from '../balance/balancePieces';
	import { fell, knock, settled, wakeSound } from '../balance/balanceSound';
	import type { BalanceEvent } from '../balance/balanceWorld';

	/** The tray on the left that holds the next piece, in the game's logical pixels: room for any piece, turned. */
	const TRAY = 72;
	/** The waiting piece is drawn this much smaller in the tray, so the largest fits; the game shows it at full size. */
	const TRAY_SCALE = 2 / 3;

	let stage: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	let trayCanvas: HTMLCanvasElement | undefined = $state();
	let ghostCanvas: HTMLCanvasElement | undefined = $state();
	let over = $state(false);
	let stacked = $state(0);
	/** The most pieces stacked in one round since the page opened, and whether the last round beat it. */
	let best = $state(0);
	let newBest = $state(false);
	/** A piece waits in the tray, so the turn buttons work. */
	let canTurn = $state(true);

	function onEvent(event: BalanceEvent): void {
		if (event.kind === 'touch') {
			knock(event.strength);
		} else if (event.kind === 'settled') {
			settled();
		} else {
			fell();
		}
	}

	let world = new BalanceWorld(onEvent);
	/**
	 * The pointer dragging the waiting piece: the piece's centre from the pointer (logical pixels), where the pointer
	 * is on the page, and whether the piece is over the game, where it is placed in the world.
	 */
	let drag: { pointer: number; dx: number; dy: number; clientX: number; clientY: number; inGame: boolean } | null = null;
	/** A second finger turning the piece: its pointer, and the angles when it touched down. */
	let twist: { pointer: number; startFingers: number; startPiece: number } | null = null;
	/** Wheel movement not yet turned into a step: trackpads send many small ones. */
	let wheel = 0;
	const WHEEL_STEP = 60;
	/** Screen pixels per logical pixel, as the game is shown: the tray and a dragged piece use the same size. */
	let shown = 1;

	function restart(): void {
		world.destroy();
		world = new BalanceWorld(onEvent);
		drag = null;
		twist = null;
		over = false;
		newBest = false;
		stacked = 0;
	}

	function turn(steps: number): void {
		wakeSound();
		world.turnHeld(steps);
	}

	/** A point on the page in the game's logical pixels. */
	function toGame(clientX: number, clientY: number): { x: number; y: number } {
		const bounds = canvas!.getBoundingClientRect();
		return { x: ((clientX - bounds.left) / bounds.width) * WIDTH, y: ((clientY - bounds.top) / bounds.height) * HEIGHT };
	}

	/** A point on the page in the tray's logical pixels. */
	function toTray(clientX: number, clientY: number): { x: number; y: number } {
		const bounds = trayCanvas!.getBoundingClientRect();
		return { x: ((clientX - bounds.left) / bounds.width) * TRAY, y: ((clientY - bounds.top) / bounds.height) * TRAY };
	}

	/** Whether a tray point is on the waiting piece, drawn at the tray's centre. */
	function trayHits(x: number, y: number): boolean {
		const piece = world.held;
		return piece !== null && pieceContains(piece, piece.body.position.x + (x - TRAY / 2) / TRAY_SCALE, piece.body.position.y + (y - TRAY / 2) / TRAY_SCALE);
	}

	/** Places the dragged piece: in the world while the pointer is over the game, otherwise floating over the page. */
	function follow(): void {
		if (!drag) {
			return;
		}

		const bounds = canvas!.getBoundingClientRect();
		drag.inGame = drag.clientX >= bounds.left && drag.clientX <= bounds.right && drag.clientY >= bounds.top && drag.clientY <= bounds.bottom;

		if (drag.inGame) {
			const point = toGame(drag.clientX, drag.clientY);
			world.moveHeld(point.x + drag.dx, point.y + drag.dy);
		}
	}

	function onTrayDown(event: PointerEvent): void {
		if (drag || !world.held || world.phase !== 'holding') {
			return;
		}

		const point = toTray(event.clientX, event.clientY);

		if (!trayHits(point.x, point.y)) {
			return;
		}

		event.preventDefault();
		wakeSound();
		drag = { pointer: event.pointerId, dx: (TRAY / 2 - point.x) / TRAY_SCALE, dy: (TRAY / 2 - point.y) / TRAY_SCALE, clientX: event.clientX, clientY: event.clientY, inGame: false };
	}

	function onWindowDown(event: PointerEvent): void {
		if (drag && !twist && event.pointerId !== drag.pointer && world.held) {
			// A second finger: turning the two around each other turns the piece.
			twist = {
				pointer: event.pointerId,
				startFingers: Math.atan2(event.clientY - drag.clientY, event.clientX - drag.clientX),
				startPiece: world.held.body.angle,
			};
		}
	}

	function onWindowMove(event: PointerEvent): void {
		if (drag && event.pointerId === drag.pointer) {
			drag.clientX = event.clientX;
			drag.clientY = event.clientY;
			follow();
		} else if (drag && twist && event.pointerId === twist.pointer) {
			world.turnHeldTo(twist.startPiece + Math.atan2(event.clientY - drag.clientY, event.clientX - drag.clientX) - twist.startFingers);
			follow();
		}

		if (trayCanvas && !drag) {
			const point = toTray(event.clientX, event.clientY);
			trayCanvas.style.cursor = trayHits(point.x, point.y) ? 'grab' : 'default';
		}
	}

	function onWindowUp(event: PointerEvent): void {
		if (twist && event.pointerId === twist.pointer) {
			twist = null;
		} else if (drag && event.pointerId === drag.pointer) {
			const dropped = drag.inGame;
			drag = null;
			twist = null;

			// Let go over the game, the piece falls; anywhere else, it goes back to the tray.
			if (dropped) {
				world.drop();
			}
		}
	}

	function onWheel(event: WheelEvent): void {
		if (!world.held) {
			return;
		}

		event.preventDefault();
		wheel += event.deltaY;

		while (Math.abs(wheel) >= WHEEL_STEP) {
			const step = Math.sign(wheel);
			world.turnHeld(step);
			wheel -= step * WHEEL_STEP;
		}

		follow();
	}

	function outline(context: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
		context.beginPath();

		for (const [index, point] of points.entries()) {
			if (index === 0) {
				context.moveTo(point.x, point.y);
			} else {
				context.lineTo(point.x, point.y);
			}
		}

		context.closePath();
	}

	/** One canvas pixel per logical pixel: the scene, the tray and a dragged piece are drawn here, then enlarged. */
	function lowCanvas(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		return { canvas, context: canvas.getContext('2d', { willReadFrequently: true })! };
	}

	/** Room for any piece, turned, and a pixel around it. */
	const STAMP = 112;
	const scene = lowCanvas(WIDTH, HEIGHT);
	const trayLow = lowCanvas(TRAY, TRAY);
	const ghostLow = lowCanvas(STAMP, STAMP);
	const stamp = lowCanvas(STAMP, STAMP);

	/**
	 * Draws the piece as pixel art with its centre of mass at (x, y) on `target`, one canvas pixel per logical pixel:
	 * its shape filled where it covers at least half a pixel, with a 1 px ink outline on its edge pixels. `scale` draws it
	 * smaller (the tray) with the same pixel size.
	 */
	function drawPiece(target: CanvasRenderingContext2D, piece: Piece, colors: ReturnType<typeof palette>, x = piece.body.position.x, y = piece.body.position.y, scale = 1): void {
		const context = stamp.context;
		const left = Math.floor(x) - STAMP / 2;
		const top = Math.floor(y) - STAMP / 2;

		context.setTransform(1, 0, 0, 1, 0, 0);
		context.clearRect(0, 0, STAMP, STAMP);
		context.setTransform(1, 0, 0, 1, x - left, y - top);
		context.rotate(piece.body.angle);
		context.scale(scale, scale);
		outline(context, piece.outline);
		context.fillStyle = '#FFFFFF';
		context.fill();
		context.setTransform(1, 0, 0, 1, 0, 0);
		const shape = context.getImageData(0, 0, STAMP, STAMP).data;

		const inside = (px: number, py: number): boolean => px >= 0 && py >= 0 && px < STAMP && py < STAMP && shape[(py * STAMP + px) * 4 + 3] >= 128;
		const output = context.createImageData(STAMP, STAMP);
		const fill = rgb(colors[piece.color]);
		const ink = rgb(colors.ink);

		for (let py = 0; py < STAMP; py += 1) {
			for (let px = 0; px < STAMP; px += 1) {
				if (!inside(px, py)) {
					continue;
				}

				const index = (py * STAMP + px) * 4;
				const edge = !inside(px - 1, py) || !inside(px + 1, py) || !inside(px, py - 1) || !inside(px, py + 1);
				const color = edge ? ink : fill;
				output.data.set([...color, 255], index);
			}
		}

		context.putImageData(output, 0, 0);
		target.drawImage(stamp.canvas, left, top);
	}

	function rgb(hex: string): [number, number, number] {
		return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
	}

	/** A box with a 1 px ink outline, on whole pixels. */
	function box(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, fill: string, ink: string): void {
		context.fillStyle = ink;
		context.fillRect(x, y, width, height);
		context.fillStyle = fill;
		context.fillRect(x + 1, y + 1, width - 2, height - 2);
	}

	function draw(view: PixelCanvas): void {
		const colors = palette();
		const context = scene.context;
		context.fillStyle = colors.paper;
		context.fillRect(0, 0, WIDTH, HEIGHT);
		// The floor, where a piece must never land.
		context.fillStyle = colors.gray;
		context.fillRect(0, FLOOR_Y, WIDTH, HEIGHT - FLOOR_Y);
		context.fillStyle = colors.ink;
		context.fillRect(0, FLOOR_Y, WIDTH, 1);
		const { min, max } = world.base.bounds;
		box(context, Math.round(min.x), Math.round(min.y), Math.round(max.x - min.x), Math.round(max.y - min.y) + 1, colors.white, colors.ink);

		for (const piece of world.pieces) {
			drawPiece(context, piece, colors);
		}

		if (world.held && drag?.inGame) {
			drawPiece(context, world.held, colors);
		}

		view.context.imageSmoothingEnabled = false;
		view.context.drawImage(scene.canvas, 0, 0);
		drawTray(colors);
		drawGhost(colors);
	}

	/** The tray: the waiting piece at its centre, unless it is being dragged. */
	function drawTray(colors: ReturnType<typeof palette>): void {
		const context = trayCanvas?.getContext('2d');

		if (!trayCanvas || !context) {
			return;
		}

		trayLow.context.fillStyle = colors.white;
		trayLow.context.fillRect(0, 0, TRAY, TRAY);

		if (world.held && !drag) {
			drawPiece(trayLow.context, world.held, colors, TRAY / 2, TRAY / 2, TRAY_SCALE);
		}

		const scale = trayCanvas.width / TRAY;
		context.setTransform(scale, 0, 0, scale, 0, 0);
		context.imageSmoothingEnabled = false;
		context.drawImage(trayLow.canvas, 0, 0);
	}

	/** A dragged piece outside the game floats over the page under the pointer, at the game's size. */
	function drawGhost(colors: ReturnType<typeof palette>): void {
		const context = ghostCanvas?.getContext('2d');

		if (!ghostCanvas || !context) {
			return;
		}

		const ratio = window.devicePixelRatio || 1;
		const width = Math.round(window.innerWidth * ratio);
		const height = Math.round(window.innerHeight * ratio);

		if (ghostCanvas.width !== width || ghostCanvas.height !== height) {
			ghostCanvas.width = width;
			ghostCanvas.height = height;
		}

		context.setTransform(1, 0, 0, 1, 0, 0);
		context.clearRect(0, 0, width, height);

		if (!drag || drag.inGame || !world.held) {
			return;
		}

		// The piece's centre in logical pixels of the page; drawn on a small canvas around it, then enlarged there.
		const scale = shown * ratio;
		const x = (drag.clientX * ratio) / scale + drag.dx;
		const y = (drag.clientY * ratio) / scale + drag.dy;
		const left = Math.floor(x) - STAMP / 2;
		const top = Math.floor(y) - STAMP / 2;
		ghostLow.context.clearRect(0, 0, STAMP, STAMP);
		drawPiece(ghostLow.context, world.held, colors, x - left, y - top);
		context.setTransform(scale, 0, 0, scale, 0, 0);
		context.imageSmoothingEnabled = false;
		context.drawImage(ghostLow.canvas, left, top);
	}

	/** Sizes the tray to the game's scale. */
	function fitTray(): void {
		if (!canvas || !trayCanvas) {
			return;
		}

		const gameWidth = canvas.getBoundingClientRect().width;
		shown = gameWidth / WIDTH || 1;
		stage?.style.setProperty('--game-width', `${gameWidth}px`);
		const ratio = window.devicePixelRatio || 1;
		trayCanvas.width = Math.round(TRAY * shown * ratio);
		trayCanvas.height = Math.round(TRAY * shown * ratio);
		trayCanvas.style.width = `${TRAY * shown}px`;
		trayCanvas.style.height = `${TRAY * shown}px`;
	}

	onMount(() => {
		if (!canvas || !stage || !trayCanvas) {
			return;
		}

		const view = new PixelCanvas(canvas, WIDTH, HEIGHT);
		const tray = trayCanvas;
		const game = canvas;
		tray.addEventListener('pointerdown', onTrayDown);
		window.addEventListener('pointerdown', onWindowDown);
		window.addEventListener('pointermove', onWindowMove);
		window.addEventListener('pointerup', onWindowUp);
		window.addEventListener('pointercancel', onWindowUp);
		tray.addEventListener('wheel', onWheel, { passive: false });
		game.addEventListener('wheel', onWheel, { passive: false });
		const resize = new ResizeObserver(() => {
			view.fit();
			fitTray();
		});
		resize.observe(stage);
		fitTray();
		const stop = loop((seconds) => {
			world.update(seconds * 1000);
			const ended = world.phase === 'over';

			if (ended && !over) {
				newBest = world.stacked > best;
				best = Math.max(best, world.stacked);
			}

			over = ended;
			stacked = world.stacked;

			if (stacked >= 8) {
				markPart('balance-8');
			}
			canTurn = world.phase === 'holding' && world.held !== null;
			draw(view);
		});

		return () => {
			stop();
			resize.disconnect();
			tray.removeEventListener('pointerdown', onTrayDown);
			window.removeEventListener('pointerdown', onWindowDown);
			window.removeEventListener('pointermove', onWindowMove);
			window.removeEventListener('pointerup', onWindowUp);
			window.removeEventListener('pointercancel', onWindowUp);
			tray.removeEventListener('wheel', onWheel);
			game.removeEventListener('wheel', onWheel);
			world.destroy();
		};
	});
</script>

<div class="balance">
	<main>
		<div class="bar">
			<h1>equilíbrio</h1>
			<div class="score">
				<div class="box" aria-live="polite">
					<span class="label">peças</span>
					<span class="value">{stacked}</span>
				</div>
				<div class="box best">
					<span class="label">recorde</span>
					<span class="value">{best}</span>
				</div>
			</div>
		</div>
		<div class="play">
			<aside class="tray">
				<span class="label">peça</span>
				<canvas bind:this={trayCanvas} aria-label="próxima peça: arraste para o jogo"></canvas>
				<div class="turns">
					<button type="button" class="primary" aria-label="girar para a esquerda" disabled={!canTurn} onclick={() => turn(-1)}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" /></svg>
					</button>
					<button type="button" class="primary" aria-label="girar para a direita" disabled={!canTurn} onclick={() => turn(1)}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" /></svg>
					</button>
				</div>
			</aside>
			<div class="stage" bind:this={stage}>
				<canvas bind:this={canvas} tabindex="-1" aria-label="equilíbrio: pilha de peças sobre a base"></canvas>
				{#if over}
					<div class="overlay" role="status">
						<p>Uma peça tocou fora da base.</p>
						<p>Você empilhou <strong>{stacked} {stacked === 1 ? 'peça' : 'peças'}</strong>.</p>
						{#if newBest}
							<p class="record">Novo recorde!</p>
						{/if}
						<button type="button" class="primary" onclick={restart}>jogar de novo</button>
					</div>
				{/if}
			</div>
		</div>
		<p class="hint">Arraste a peça do quadro para cima da base. Gire com os botões, a roda do mouse ou dois dedos. Se alguma peça tocar o chão, o jogo acaba.</p>
	</main>
	<canvas class="ghost" bind:this={ghostCanvas} aria-hidden="true"></canvas>
</div>

<style>
	.balance {
		position: fixed;
		inset: 0;
		display: flex;
		/* The cool gray of the beat maker, the embroidery, the notes and the marble run. */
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
		padding: var(--space-4);
		gap: var(--space-3);
	}

	h1 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.score {
		display: flex;
		gap: var(--space-3);
		margin: 0 var(--space-1) 0 auto;
	}

	.box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		min-width: 64px;
		padding: var(--space-1) var(--space-3);
		color: var(--color-fg-on-highlight);
		background: var(--color-bg-highlight);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		line-height: var(--leading-none);
	}

	.label {
		font-family: var(--font-label);
		font-size: 11px;
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	.value {
		font-family: var(--font-subheading);
		font-size: var(--text-heading-sm);
		font-weight: var(--weight-bold);
		font-variant-numeric: tabular-nums;
	}

	.play {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
	}

	/* The next piece's tray, on the game's left. */
	.tray {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
	}

	.tray canvas {
		background: var(--color-white);
	}

	.turns {
		display: flex;
		gap: var(--space-2);
	}

	.turns button {
		padding: var(--space-2);
	}

	/* A dragged piece floats over the whole page, under the pointer, and never takes a click. */
	.ghost {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		box-shadow: none;
		pointer-events: none;
	}

	.turns svg {
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: square;
	}

	/* As wide as the game's 4 : 3 at full height, or narrower, so the tray sits right beside the game. */
	.stage {
		position: relative;
		flex: 0 1 auto;
		align-self: stretch;
		aspect-ratio: 4 / 3;
		max-width: 100%;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: flex-start;
		overflow: hidden;
	}

	canvas {
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		touch-action: none;
		outline: none;
	}

	/*
	 * At the top of the game, so the fallen stack stays in view below it, and centred on the game, which stands at
	 * the stage's left (`--game-width`, set as the game is sized).
	 */
	.overlay {
		position: absolute;
		top: var(--space-4);
		left: calc(var(--game-width, 100%) / 2);
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		max-width: 22rem;
		padding: var(--space-4);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		text-align: center;
	}

	.overlay p {
		margin: 0;
		color: var(--color-fg-strong);
	}

	.best {
		background: var(--color-white);
	}

	.overlay .record {
		padding: var(--space-1) var(--space-3);
		background: var(--color-bg-highlight);
		font-weight: var(--weight-bold);
	}

	button {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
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
		opacity: 0.4;
		cursor: default;
	}

	button:active:not(:disabled) {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	button:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.secondary {
		background: var(--color-white);
	}

	.primary {
		background: var(--color-bg-highlight);
	}

	.hint {
		margin: 0;
		font-size: var(--text-body-sm);
		text-align: center;
	}

	/*
	 * A short screen, such as a phone held sideways: the title, the count, the tray and the hint stack in a column on
	 * the left, smaller, and the game takes the full height on the right.
	 */
	@media (max-height: 480px) {
		/* A phone held sideways: the title, the count and the tray on the left, the game, then the hint on the right. */
		main {
			display: grid;
			grid-template-columns: auto auto minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
			gap: var(--space-2) var(--space-3);
			padding: var(--space-3);
		}

		.play {
			display: contents;
		}

		.bar {
			grid-column: 1;
			grid-row: 1;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--space-2);
		}

		.score {
			gap: var(--space-2);
			margin: 0;
		}

		h1 {
			font-size: var(--text-body-lg);
		}

		.box {
			flex-direction: row;
			gap: var(--space-2);
			min-width: 0;
			padding: 2px var(--space-2);
		}

		.value {
			font-size: var(--text-body-md);
		}

		/* The turn buttons stand beside the piece, one above the other, so the column fits a short screen. */
		.tray {
			grid-column: 1;
			grid-row: 2;
			align-self: start;
			display: grid;
			grid-template-columns: auto auto;
			justify-content: start;
			align-items: center;
			gap: var(--space-1) var(--space-2);
		}

		.tray .label {
			grid-column: 1 / -1;
		}

		.turns {
			flex-direction: column;
		}

		.turns button {
			min-height: 36px;
			padding: var(--space-1);
		}

		.stage {
			grid-column: 2;
			grid-row: 1 / -1;
			justify-self: start;
		}

		.hint {
			grid-column: 3;
			grid-row: 1 / -1;
			align-self: start;
			max-width: 14rem;
			margin: 0;
			line-height: var(--leading-tight);
			text-align: left;
		}

		.overlay {
			gap: var(--space-2);
			padding: var(--space-3);
			font-size: var(--text-body-sm);
		}

		.overlay button {
			min-height: 32px;
			padding: var(--space-1) var(--space-3);
			font-size: var(--text-body-sm);
		}
	}

	/* Too narrow beside the game for the hint: it goes, the game stays whole. */
	@media (max-height: 480px) and (max-width: 700px) {
		.hint {
			display: none;
		}
	}
</style>
