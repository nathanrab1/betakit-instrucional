<script lang="ts">
	import { onMount } from 'svelte';
	import { markPart } from '../badges/badgeStore';
	import { PixelCanvas, loop, palette } from '../games/canvas';
	import { HEIGHT, KiteGame, WIDTH, type FlyerSprite, type Loss, type Phase } from '../kite/kiteGame';
	import { creak, fall, levelUp, snap, wakeSound } from '../kite/kiteSound';
	import { loadParticipantAvatar } from '../avatar/participant';
	import { composeWithShirt, isShirtWorn } from '../embroidery/wornShirt';
	import { loadMannequin } from '../embroidery/garment';

	let stage: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	let phase: Phase = $state('ready');
	let loss: Loss = $state('fell');
	let time = $state(0);
	let level = $state(1);
	/** The longest flight in one game since the page opened, in whole seconds, and whether the last game beat it. */
	let best = $state(0);
	let newBest = $state(false);
	let flyer: FlyerSprite | null = null;

	const game = new KiteGame({ snap, fall, level: levelUp, creak });
	/** Keys held for each side, so letting one go while the other is held keeps that side. */
	const keys = { left: false, right: false };
	/** The pointers pressed on the game, each on a side: -1 left, 1 right. */
	const presses = new Map<number, number>();

	function begin(): void {
		wakeSound();
		newBest = false;
		presses.clear();
		keys.left = keys.right = false;
		game.start();
		canvas?.focus();
	}

	/** The lean from what is held: the last pressed pointer wins over the keys. */
	function apply(): void {
		const pressed = [...presses.values()];

		if (pressed.length > 0) {
			game.steer(pressed[pressed.length - 1]);
		} else {
			game.steer((keys.right ? 1 : 0) - (keys.left ? 1 : 0));
		}
	}

	function onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
			keys.left = true;
		} else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
			keys.right = true;
		} else if ((event.key === ' ' || event.key === 'Enter') && game.phase !== 'playing' && game.phase !== 'ending') {
			if (event.key === 'Enter' || event.target === canvas) {
				begin();
			} else {
				return;
			}
		} else {
			return;
		}

		wakeSound();
		apply();
		event.preventDefault();
	}

	function onKeyUp(event: KeyboardEvent): void {
		if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
			keys.left = false;
		} else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
			keys.right = false;
		} else {
			return;
		}

		apply();
	}

	/** A press on the left half leans the kite left, on the right half right, while it is held. */
	function onPointerDown(event: PointerEvent): void {
		if (!canvas || game.phase !== 'playing') {
			return;
		}

		wakeSound();
		event.preventDefault();
		canvas.setPointerCapture(event.pointerId);
		const bounds = canvas.getBoundingClientRect();
		presses.set(event.pointerId, event.clientX - bounds.left < bounds.width / 2 ? -1 : 1);
		apply();
	}

	/** A finger sliding to the other half changes side. */
	function onPointerMove(event: PointerEvent): void {
		if (!canvas || !presses.has(event.pointerId)) {
			return;
		}

		const bounds = canvas.getBoundingClientRect();
		presses.set(event.pointerId, event.clientX - bounds.left < bounds.width / 2 ? -1 : 1);
		apply();
	}

	function onPointerUp(event: PointerEvent): void {
		if (presses.delete(event.pointerId)) {
			apply();
		}
	}

	function letGo(): void {
		presses.clear();
		keys.left = keys.right = false;
		apply();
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
		window.addEventListener('blur', letGo);
		const field = canvas;
		field.addEventListener('pointerdown', onPointerDown);
		field.addEventListener('pointermove', onPointerMove);
		field.addEventListener('pointerup', onPointerUp);
		field.addEventListener('pointercancel', onPointerUp);

		// The participant's own avatar holds the line, seen from behind, wearing the knit top when it wears it on the map.
		loadParticipantAvatar()
			.then(async (avatar) => {
				const garment = isShirtWorn() ? loadMannequin() : null;
				const sheet = garment ? await composeWithShirt(avatar.manifest, avatar.palette, avatar.config, avatar.assetUrl, garment) : avatar.sheet;
				const index = avatar.manifest.animations.frames.up?.idle ?? 0;
				const { columns, frameWidth, frameHeight } = avatar.manifest;
				flyer = { sheet, x: (index % columns) * frameWidth, y: Math.floor(index / columns) * frameHeight };
			})
			.catch((error: unknown) => console.error('Could not load the avatar for the kite game.', error));

		const stop = loop((seconds) => {
			const before = game.phase;
			game.update(seconds);

			if (game.phase === 'lost' && before !== 'lost') {
				const seconds = Math.floor(game.time);
				newBest = seconds > best;
				best = Math.max(best, seconds);
			}

			phase = game.phase;
			loss = game.loss;
			time = Math.floor(game.time);

			// The part keeps its first id, 'kite-60', so badges already earned stay on the fridge; it now takes 30 s.
			if (time >= 30) {
				markPart('kite-60');
			}

			level = game.level;
			game.draw(view, colors, flyer);
		});

		return () => {
			stop();
			resize.disconnect();
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('blur', letGo);
			field.removeEventListener('pointerdown', onPointerDown);
			field.removeEventListener('pointermove', onPointerMove);
			field.removeEventListener('pointerup', onPointerUp);
			field.removeEventListener('pointercancel', onPointerUp);
		};
	});
</script>

<div class="kite">
	<main>
		<div class="bar">
			<h1>pipa</h1>
			<div class="score">
				<div class="box setting">
					<span class="label">nível</span>
					<span class="value">{level}</span>
				</div>
				<div class="box">
					<span class="label">segundos</span>
					<span class="value">{time}</span>
				</div>
				<div class="box setting">
					<span class="label">recorde</span>
					<span class="value">{best}</span>
				</div>
			</div>
		</div>
		<div class="stage" bind:this={stage}>
			<canvas bind:this={canvas} tabindex="-1" aria-label="pipa: o avatar na grama segurando a linha da pipa no céu, com o vento soprando"></canvas>
			{#if phase === 'ready'}
				<div class="overlay" role="status">
					<p><strong>Rajadas de vento</strong></p>
					<p>Incline a pipa <strong>contra o vento</strong> para ela não cair. Mas não puxe demais numa rajada forte: se a <strong>linha</strong> esticar até o fim, ela arrebenta.</p>
					<button type="button" class="primary" onclick={begin}>começar</button>
				</div>
			{:else if phase === 'lost'}
				<div class="overlay" role="status">
					<p><strong>{loss === 'snapped' ? 'A linha arrebentou!' : 'A pipa caiu!'}</strong></p>
					<p>Ela ficou <strong>{time} {time === 1 ? 'segundo' : 'segundos'}</strong> no ar e chegou ao nível {level}.</p>
					{#if newBest}
						<p class="record">Novo recorde!</p>
					{/if}
					<button type="button" class="primary" onclick={begin}>jogar de novo</button>
				</div>
			{/if}
		</div>
		<!-- On a touch screen the hint speaks of the field's halves only; with a mouse and keys, of the arrows too. -->
		<p class="hint">
			<span class="with-keys">Incline a pipa com as setas ← → ou segurando o lado esquerdo ou direito do campo.</span>
			<span class="with-touch">Segure o lado esquerdo ou direito do campo para inclinar a pipa para esse lado.</span>
			A seta lá em cima mostra para onde o vento sopra; o medidor LINHA mostra quanto a linha está esticada.
		</p>
	</main>
</div>

<style>
	.kite {
		position: fixed;
		inset: 0;
		display: flex;
		/* The cool gray of the beat maker, the embroidery, the notes, the marble run, the balance and bubble games. */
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
		cursor: pointer;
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

	.with-touch {
		display: none;
	}

	@media (pointer: coarse) {
		.with-keys {
			display: none;
		}

		.with-touch {
			display: inline;
		}
	}

	/* A short screen, such as a phone held sideways: the title and the counts in a column on the left, the game on the right. */
	@media (max-height: 480px) {
		main {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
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

		/* The game takes the right column from top to bottom; the hint goes under the counts, on the left. */
		.stage {
			grid-column: 2;
			grid-row: 1 / span 2;
		}

		.hint {
			grid-column: 1;
			grid-row: 2;
			max-width: 11rem;
			font-size: 12px;
			line-height: 1.35;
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
</style>
