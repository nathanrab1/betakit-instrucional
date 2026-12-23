<script lang="ts">
	import { onMount } from 'svelte';
	import { markPart } from '../badges/badgeStore';
	import { PixelCanvas, loop, palette } from '../games/canvas';
	import { BubbleGame, HEIGHT, WIDTH, arrowsFor, type ArcherSprite, type Phase } from '../bubbles/bubbleGame';
	import { cleared, emptied, pop, twang, wakeSound } from '../bubbles/bubbleSound';
	import { loadParticipantAvatar } from '../avatar/participant';
	import { composeWithShirt, isShirtWorn } from '../embroidery/wornShirt';
	import { loadMannequin } from '../embroidery/garment';

	let stage: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	let phase: Phase = $state('ready');
	let round = $state(1);
	let arrows = $state(arrowsFor(1));
	let score = $state(0);
	let left = $state(0);
	/** Arrows carried from the cleared round, and the new ones the next round adds. */
	let carried = $state(0);
	/** The most bubbles popped in one game since the page opened, and whether the last game beat it. */
	let best = $state(0);
	let newBest = $state(false);
	let archer: ArcherSprite | null = null;

	const game = new BubbleGame({ twang, pop, cleared, emptied });
	/** A finger dragging the archer up and down. */
	let press: { pointer: number } | null = null;

	function begin(): void {
		wakeSound();
		newBest = false;
		game.start();
		canvas?.focus();
	}

	function onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
			game.walk(-1);
		} else if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
			game.walk(1);
		} else if (event.key === ' ' || event.key === 'Enter') {
			if (game.phase === 'playing') {
				wakeSound();
				game.shoot();
			} else if (event.key === 'Enter' || event.target === canvas) {
				begin();
			} else {
				return;
			}
		} else {
			return;
		}

		event.preventDefault();
	}

	function onKeyUp(event: KeyboardEvent): void {
		if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S'].includes(event.key)) {
			game.walk(0);
		}
	}

	/** A finger pressed this near the archer (logical pixels from the left) drags it up and down instead of shooting. */
	const ARCHER_ZONE = 64;

	function onPointerMove(event: PointerEvent): void {
		if (!canvas || game.phase !== 'playing') {
			return;
		}

		// A mouse aims just by moving over the game; a finger aims by dragging the archer.
		if (event.pointerType === 'mouse' || press?.pointer === event.pointerId) {
			const bounds = canvas.getBoundingClientRect();
			game.aim(((event.clientY - bounds.top) / bounds.height) * HEIGHT);
		}
	}

	/** A press shoots at once; a finger on the archer drags it instead. */
	function onPointerDown(event: PointerEvent): void {
		if (!canvas || game.phase !== 'playing') {
			return;
		}

		wakeSound();
		event.preventDefault();
		const bounds = canvas.getBoundingClientRect();
		const x = ((event.clientX - bounds.left) / bounds.width) * WIDTH;

		if (event.pointerType !== 'mouse' && x < ARCHER_ZONE) {
			press = { pointer: event.pointerId };
			game.aim(((event.clientY - bounds.top) / bounds.height) * HEIGHT);
		} else {
			game.shoot();
		}
	}

	function onPointerUp(event: PointerEvent): void {
		if (press?.pointer === event.pointerId) {
			press = null;
		}
	}

	onMount(() => {
		if (!canvas || !stage) {
			return;
		}

		const view = new PixelCanvas(canvas, WIDTH, HEIGHT);
		const colors = palette();
		const resize = new ResizeObserver(() => view.fit());
		resize.observe(stage);
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		window.addEventListener('blur', () => game.walk(0));
		const field = canvas;
		field.addEventListener('pointermove', onPointerMove);
		field.addEventListener('pointerdown', onPointerDown);
		field.addEventListener('pointerup', onPointerUp);
		field.addEventListener('pointercancel', onPointerUp);

		// The participant's own avatar holds the bow, wearing the knit top when it wears it on the map.
		loadParticipantAvatar()
			.then(async (avatar) => {
				const garment = isShirtWorn() ? loadMannequin() : null;
				const sheet = garment ? await composeWithShirt(avatar.manifest, avatar.palette, avatar.config, avatar.assetUrl, garment) : avatar.sheet;
				const index = avatar.manifest.animations.frames.right?.idle ?? 0;
				const { columns, frameWidth, frameHeight } = avatar.manifest;
				archer = { sheet, x: (index % columns) * frameWidth, y: Math.floor(index / columns) * frameHeight };
			})
			.catch((error: unknown) => console.error('Could not load the avatar for the archery game.', error));

		const stop = loop((seconds) => {
			const before = game.phase;
			game.update(seconds);

			if (game.phase === 'lost' && before !== 'lost') {
				newBest = game.score > best;
				best = Math.max(best, game.score);
			}

			phase = game.phase;
			round = game.round;

			if (round >= 3 && game.phase === 'playing') {
				markPart('bubbles-round3');
			}

			arrows = game.arrows;
			score = game.score;
			left = game.left;
			carried = game.carried;
			game.draw(view, colors, archer);
		});

		return () => {
			stop();
			resize.disconnect();
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			field.removeEventListener('pointermove', onPointerMove);
			field.removeEventListener('pointerdown', onPointerDown);
			field.removeEventListener('pointerup', onPointerUp);
			field.removeEventListener('pointercancel', onPointerUp);
		};
	});
</script>

<div class="bubbles">
	<main>
		<div class="bar">
			<h1>bolhas</h1>
			<div class="score">
				<div class="box setting">
					<span class="label">rodada</span>
					<span class="value">{round}</span>
				</div>
				<div class="box" aria-live="polite">
					<span class="label">flechas</span>
					<span class="value">{arrows}</span>
				</div>
				<div class="box">
					<span class="label">pontos</span>
					<span class="value">{score}</span>
				</div>
				<div class="box setting">
					<span class="label">recorde</span>
					<span class="value">{best}</span>
				</div>
			</div>
		</div>
		<div class="stage" bind:this={stage}>
			<canvas bind:this={canvas} tabindex="-1" aria-label="bolhas: o avatar com o arco à esquerda, as bolhas subindo à direita"></canvas>
			{#if phase === 'ready'}
				<div class="overlay" role="status">
					<p><strong>Rodada {round}</strong></p>
					<p>Estoure todas as bolhas com <strong>{arrows} flechas</strong>.</p>
					<button type="button" class="primary" onclick={begin}>começar</button>
				</div>
			{:else if phase === 'cleared'}
				<div class="overlay" role="status">
					<p><strong>Você estourou todas as bolhas!</strong></p>
					{#if carried > 0}
						<p>Sobraram {carried} {carried === 1 ? 'flecha' : 'flechas'}: vão para a rodada {round + 1}, com mais {arrowsFor(round + 1)}.</p>
					{:else}
						<p>Na rodada {round + 1} você ganha {arrowsFor(round + 1)} flechas.</p>
					{/if}
					<button type="button" class="primary" onclick={begin}>próxima rodada</button>
				</div>
			{:else if phase === 'lost'}
				<div class="overlay" role="status">
					<p>As flechas acabaram e {left === 1 ? 'sobrou 1 bolha' : `sobraram ${left} bolhas`}.</p>
					<p>Você estourou <strong>{score} {score === 1 ? 'bolha' : 'bolhas'}</strong> e chegou à rodada {round}.</p>
					{#if newBest}
						<p class="record">Novo recorde!</p>
					{/if}
					<button type="button" class="primary" onclick={begin}>jogar de novo</button>
				</div>
			{/if}
		</div>
		<p class="hint">Suba e desça com as setas, o mouse ou arrastando o arqueiro com o dedo; atire com a barra de espaço, um clique ou um toque no campo. Uma flecha de cada vez: ela estoura todas as bolhas que encontrar.</p>
	</main>
</div>

<style>
	.bubbles {
		position: fixed;
		inset: 0;
		display: flex;
		/* The cool gray of the beat maker, the embroidery, the notes, the marble run and the balance game. */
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

	.box.setting {
		background: var(--color-white);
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

	.stage {
		position: relative;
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
		cursor: crosshair;
	}

	.overlay {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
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

	button:active {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	button:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.primary {
		background: var(--color-bg-highlight);
	}

	.hint {
		margin: 0;
		font-size: var(--text-body-sm);
		text-align: center;
	}

	/* A short screen, such as a phone held sideways: the title and the counts in a column on the left, the game on the right. */
	@media (max-height: 480px) {
		main {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			grid-template-rows: minmax(0, 1fr);
			gap: var(--space-3);
			padding: var(--space-3);
		}

		.bar {
			flex-direction: column;
			align-items: flex-start;
			gap: var(--space-2);
		}

		.score {
			flex-direction: column;
			gap: var(--space-2);
			margin: 0;
		}

		h1 {
			font-size: var(--text-body-lg);
		}

		.box {
			flex-direction: row;
			justify-content: space-between;
			gap: var(--space-2);
			min-width: 0;
			padding: 2px var(--space-2);
		}

		.value {
			font-size: var(--text-body-md);
		}

		.hint {
			display: none;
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
</style>
