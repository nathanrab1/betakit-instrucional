<script lang="ts">
	import type { Game, GameHost, ScoreItem } from '../games/canvas';
	import { SnakeGame } from '../games/snake';
	import { ColorSequenceGame } from '../games/colorSequence';
	import { PADDLE_LEVELS, PaddleBallGame } from '../games/paddleBall';
	import { BrickBreakerGame } from '../games/brickBreaker';

	type Entry = {
		id: string;
		title: string;
		intro: string;
		hint: string;
		/** Levels the participant picks from before playing; Space or Enter replays the last one. */
		levels?: { id: string; label: string }[];
		create: (canvas: HTMLCanvasElement, host: GameHost) => Game;
	};

	const GAMES: Entry[] = [
		{
			id: 'snake',
			title: 'cobrinha',
			intro: 'Coma as maçãs e cresça, sem bater nas paredes nem no próprio corpo.',
			hint: 'Setas ou W A S D para virar. No toque, deslize o dedo.',
			create: (canvas, host) => new SnakeGame(canvas, host),
		},
		{
			id: 'colors',
			title: 'sequência de cores',
			intro: 'Observe as cores acenderem e repita a sequência. A cada rodada, ela ganha mais uma cor.',
			hint: 'Toque nas cores ou aperte 1, 2, 3 e 4.',
			create: (canvas, host) => new ColorSequenceGame(canvas, host),
		},
		{
			id: 'paddle',
			title: 'bate-bola',
			intro: 'Rebata a bola contra o computador. Quem fizer 5 pontos primeiro vence. Escolha o nível:',
			hint: 'Setas ↑ ↓ ou W e S. Ou passe o mouse ou o dedo na altura da raquete.',
			levels: Object.entries(PADDLE_LEVELS).map(([id, level]) => ({ id, label: level.label })),
			create: (canvas, host) => new PaddleBallGame(canvas, host),
		},
		{
			id: 'blocks',
			title: 'quebra-blocos',
			intro: 'Rebata a bola para quebrar todos os blocos. Você tem 3 vidas.',
			hint: 'Setas ← → ou o mouse e o dedo movem a raquete. Espaço ou um toque lança a bola.',
			create: (canvas, host) => new BrickBreakerGame(canvas, host),
		},
	];

	let current = $state<Entry | null>(null);
	let status = $state<'ready' | 'playing' | 'over'>('ready');
	let score = $state<ScoreItem[]>([]);
	let message = $state('');
	let canvas: HTMLCanvasElement | undefined = $state();
	let stage: HTMLDivElement | undefined = $state();
	let game: Game | null = null;
	/** The level last picked, for a game that has levels. */
	let level = $state('medio');

	function choose(entry: Entry): void {
		current = entry;
		status = 'ready';
		message = '';
	}

	function back(): void {
		current = null;
	}

	function play(chosen?: string): void {
		if (chosen) {
			level = chosen;
		}

		status = 'playing';
		game?.start(current?.levels ? level : undefined);
		canvas?.focus();
	}

	$effect(() => {
		const element = canvas;
		const entry = current;

		if (!element || !entry) {
			return;
		}

		const created = entry.create(element, {
			score: (items) => {
				score = items;
			},
			over: (text) => {
				message = text;
				status = 'over';
			},
		});
		game = created;
		const observer = new ResizeObserver(() => created.resize());

		if (stage) {
			observer.observe(stage);
		}

		return () => {
			observer.disconnect();
			created.destroy();
			game = null;
		};
	});

	function onKeyDown(event: KeyboardEvent): void {
		if (!current) {
			return;
		}

		if (event.code === 'Escape') {
			event.preventDefault();
			back();
			return;
		}

		if (status !== 'playing') {
			if (event.code === 'Space' || event.code === 'Enter') {
				event.preventDefault();
				play();
			}

			return;
		}

		if (game?.key(event)) {
			event.preventDefault();
		}
	}

	/** Draws a game's 11 × 11 pixel icon, shown at four times its size. */
	function icon(node: HTMLCanvasElement, id: string): void {
		const context = node.getContext('2d');

		if (!context) {
			return;
		}

		const token = (name: string, fallback: string) => {
			const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
			return raw.startsWith('#') ? raw : fallback;
		};
		const ink = token('--color-ink', '#0D0E12');
		const yellow = token('--color-yellow', '#FAD01D');
		const blue = token('--color-blue', '#0254FF');
		const purple = token('--color-purple', '#6D18FF');
		const gray = token('--color-gray', '#3E3C44');
		const red = '#E2363A';
		const px = (x: number, y: number, w: number, h: number, color: string) => {
			context.fillStyle = color;
			context.fillRect(x, y, w, h);
		};

		if (id === 'snake') {
			px(1, 5, 6, 2, blue);
			px(5, 2, 2, 4, blue);
			px(5, 2, 4, 2, purple);
			px(9, 7, 2, 2, red);
			px(10, 6, 1, 1, '#2A9D4B');
		} else if (id === 'colors') {
			px(1, 1, 4, 4, yellow);
			px(6, 1, 4, 4, blue);
			px(1, 6, 4, 4, purple);
			px(6, 6, 4, 4, red);
		} else if (id === 'paddle') {
			px(5, 0, 1, 11, '#C9C3B4');
			px(0, 2, 1, 5, blue);
			px(10, 4, 1, 5, gray);
			px(4, 5, 2, 2, yellow);
		} else if (id === 'blocks') {
			for (let x = 0; x < 11; x += 3) {
				px(x, 0, 2, 1, red);
				px(x, 2, 2, 1, yellow);
			}

			px(4, 9, 4, 1, ink);
			px(6, 6, 1, 1, ink);
		}
	}
</script>

<svelte:window onkeydown={onKeyDown} />

<div class="videogame">
	{#if !current}
		<main class="menu">
			<h1>escolha um jogo</h1>
			<ul class="games">
				{#each GAMES as entry (entry.id)}
					<li>
						<button type="button" class="card" onclick={() => choose(entry)}>
							<canvas class="icon" width="11" height="11" use:icon={entry.id} aria-hidden="true"></canvas>
							<span>{entry.title}</span>
						</button>
					</li>
				{/each}
			</ul>
		</main>
	{:else}
		<main class="play">
			<div class="bar">
				<button type="button" class="secondary" onclick={back}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M5 12l6-6M5 12l6 6" /></svg>
					voltar
				</button>
				<h1>{current.title}</h1>
				<ul class="score" aria-live="polite">
					{#each score as item (item.label)}
						{#if item.versus}
							<li class="versus" aria-hidden="true">×</li>
						{/if}
						<li class="box" class:setting={item.setting}>
							<span class="label">{item.label}</span>
							<span class="value">{item.value}</span>
						</li>
					{/each}
				</ul>
			</div>
			<div class="stage" bind:this={stage}>
				<canvas bind:this={canvas} tabindex="-1" aria-label={current.title}></canvas>
				{#if status !== 'playing'}
					<div class="overlay">
						<p>{status === 'over' ? message : current.intro}</p>
						{#if current.levels}
							{#if status === 'over'}
								<p class="again">Jogar de novo:</p>
							{/if}
							<div class="levels">
								{#each current.levels as option (option.id)}
									<button type="button" class="primary" onclick={() => play(option.id)}>
										{option.label}
									</button>
								{/each}
							</div>
						{:else}
							<button type="button" class="primary" onclick={() => play()}>{status === 'over' ? 'jogar de novo' : 'jogar'}</button>
						{/if}
					</div>
				{/if}
			</div>
			<p class="hint">{current.hint}</p>
		</main>
	{/if}
</div>

<style>
	.videogame {
		position: fixed;
		inset: 0;
		display: flex;
		background: var(--color-bg-editorial);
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

	/* The four games fill the screen below the title, two by two. */
	.games {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-template-rows: repeat(2, minmax(0, 1fr));
		gap: var(--space-4);
		margin: 0;
		padding: 0 var(--space-1) var(--space-1) 0;
		list-style: none;
	}

	.games li {
		display: flex;
		min-height: 0;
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
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
	}

	button:hover {
		transform: translateY(var(--motion-hover-offset));
		box-shadow: var(--shadow-hard);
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

	.secondary {
		background: var(--color-white);
	}

	.card {
		flex-direction: column;
		gap: var(--space-3);
		width: 100%;
		height: 100%;
		padding: var(--space-4);
		background: var(--color-white);
		font-size: var(--text-heading-sm);
	}

	.icon {
		width: min(132px, 40%);
		height: auto;
		aspect-ratio: 1;
		image-rendering: pixelated;
	}

	/*
	 * A short screen, such as a phone held sideways: the cards are too low for the icon above the name, so each
	 * card puts its icon, as tall as the card allows, to the left of the name.
	 */
	@media (max-height: 480px) {
		.menu {
			padding: var(--space-3);
			gap: var(--space-2);
		}

		.menu h1 {
			font-size: var(--text-heading-sm);
		}

		.games {
			gap: var(--space-3);
		}

		.card {
			flex-direction: row;
			padding: var(--space-2) var(--space-3);
			font-size: var(--text-body-lg);
		}

		.icon {
			width: auto;
			height: 100%;
			max-height: 96px;
		}
	}

	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.bar svg {
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}

	.score {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin: 0 var(--space-1) 0 auto;
		padding: 0;
		list-style: none;
		color: var(--color-fg-on-highlight);
	}

	.box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		min-width: 64px;
		padding: var(--space-1) var(--space-3);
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

	.setting .value {
		padding-block: 3px;
		font-size: var(--text-body-md);
	}

	.versus {
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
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

	canvas[tabindex] {
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		image-rendering: pixelated;
		touch-action: none;
		outline: none;
	}

	.overlay {
		position: absolute;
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

	.levels {
		display: flex;
		gap: var(--space-2);
	}

	.overlay .again {
		font-size: var(--text-body-sm);
	}

	.hint {
		margin: 0;
		font-size: var(--text-body-sm);
		text-align: center;
	}

	/*
	 * A game on a short screen: "voltar", the title, the scoreboard and the hint stack in a column on the left,
	 * smaller (each box with its label beside the number), and the game takes the full height on the right.
	 */
	@media (max-height: 480px) {
		.play {
			display: grid;
			grid-template-columns: minmax(0, 11rem) minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
			gap: var(--space-2) var(--space-3);
			padding: var(--space-3);
		}

		.play h1 {
			font-size: var(--text-body-lg);
		}

		.bar {
			grid-column: 1;
			grid-row: 1;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--space-2);
		}

		.stage {
			grid-column: 2;
			grid-row: 1 / span 2;
		}

		.hint {
			grid-column: 1;
			grid-row: 2;
			align-self: end;
			line-height: var(--leading-tight);
			text-align: left;
		}

		.bar button,
		.overlay button {
			min-height: 32px;
			padding: var(--space-1) var(--space-3);
			font-size: var(--text-body-sm);
		}

		.bar svg {
			width: var(--space-4);
			height: var(--space-4);
		}

		.score {
			flex-wrap: wrap;
			gap: var(--space-2);
			margin: 0;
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

		.setting .value {
			padding-block: 0;
			font-size: var(--text-body-sm);
		}

		.overlay {
			gap: var(--space-2);
			padding: var(--space-3);
			font-size: var(--text-body-sm);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button {
			transition: none;
		}

		button:hover,
		button:active {
			transform: none;
		}
	}
</style>
