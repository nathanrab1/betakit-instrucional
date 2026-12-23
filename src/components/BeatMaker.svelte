<script lang="ts">
	import { onMount } from 'svelte';
	import { markPart } from '../badges/badgeStore';
	import { BPM_MAX, BPM_MIN, BPM_START, BPM_STEP, DRUMS, DrumKit, STEPS, type Drum, type DrumId } from '../beats/drums';
	import { isBeatsStop } from '../beats/stopMessage';
	import { readBeat, writeBeat } from '../beats/beatStore';
	import { encodeWav } from '../beats/wav';

	/** How far ahead, in seconds, hits are handed to the audio clock, and how often, in ms, the scheduler wakes. */
	const LOOKAHEAD = 0.1;
	const TICK_MS = 25;
	/** How long the downloaded beat lasts, in seconds. */
	const DOWNLOAD_SECONDS = 20;
	/** Gap between cells, in px; the cells grow to fill the screen up to `CELL_MAX`. */
	const GAP = 6;
	const CELL_MAX = 64;
	const CELL_MIN = 18;

	const INK = '#0D0E12';
	/** The bumbo's shell, a darker shade of its red. */
	const BUMBO_SHELL = '#A8262A';
	const line = (d: string, width = 3): string =>
		`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width}" stroke-linecap="round"/>`;

	/** Each piece drawn in a 48 × 48 box: thick ink outlines, the piece's colour inside. */
	const ICONS: Record<DrumId, (color: string) => string> = {
		// The bumbo shows its depth: its back rim, in a darker red, peeks out above and to the right.
		bumbo: (c) =>
			`<circle cx="27" cy="22" r="17" fill="${BUMBO_SHELL}" stroke="${INK}" stroke-width="3"/><path d="M11 14L15 10L39 34L35 38z" fill="${BUMBO_SHELL}"/>${line('M11 14l4-4M35 38l4-4')}<circle cx="23" cy="26" r="17" fill="${c}" stroke="${INK}" stroke-width="3"/><circle cx="23" cy="26" r="8.5" fill="#fff" stroke="${INK}" stroke-width="3"/>${line('M9 45l5-6M37 45l-5-6')}`,
		caixa: (c) =>
			`<rect x="8" y="16" width="32" height="20" fill="${c}" stroke="${INK}" stroke-width="3"/><ellipse cx="24" cy="16" rx="16" ry="5" fill="#fff" stroke="${INK}" stroke-width="3"/>${line('M14 22v12M24 22v13M34 22v12', 2)}${line('M30 4l-8 10M40 6l-12 8')}`,
		chimbal: (c) =>
			`<ellipse cx="24" cy="14" rx="18" ry="4" fill="${c}" stroke="${INK}" stroke-width="3"/><ellipse cx="24" cy="21" rx="18" ry="4" fill="${c}" stroke="${INK}" stroke-width="3"/>${line('M24 25v18M16 44h16')}${line('M24 4v6')}`,
		crash: (c) =>
			`<ellipse cx="24" cy="16" rx="20" ry="6" transform="rotate(-14 24 16)" fill="${c}" stroke="${INK}" stroke-width="3"/>${line('M24 20v24M15 44h18')}${line('M5 6l4 4M43 3l-3 5M24 2v4', 2.5)}`,
		tom: (c) =>
			`<rect x="11" y="14" width="26" height="22" fill="${c}" stroke="${INK}" stroke-width="3"/><ellipse cx="24" cy="14" rx="13" ry="4.5" fill="#fff" stroke="${INK}" stroke-width="3"/>${line('M17 20v14M31 20v14', 2)}${line('M24 36v8')}`,
	};

	const icon = (drum: Drum): string => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[drum.id](drum.color)}</svg>`;

	const steps = Array.from({ length: STEPS }, (_, step) => step);

	// The last beat made in this browser, or the ready-made groove the first time.
	const stored = readBeat();
	let grid = $state(stored?.grid ?? DRUMS.map((drum) => steps.map((step) => drum.groove.includes(step))));
	let bpm = $state(stored?.bpm ?? BPM_START);

	// Every change is kept at once.
	$effect(() => {
		writeBeat(bpm, $state.snapshot(grid));
	});
	let playing = $state(false);
	/** The step under the playhead, or -1 when stopped. */
	let current = $state(-1);
	/** Where the playhead is, in steps: it glides through each step as the step sounds, 0 to 16. */
	let position = $state(0);
	let cell = $state(40);
	let stage: HTMLDivElement | undefined = $state();
	/** The “como usar” card: open, and the button and card, to close it on a click elsewhere. */
	let helpOpen = $state(false);
	let helpButton: HTMLButtonElement | undefined = $state();
	let helpCard: HTMLElement | undefined = $state();

	let kit: DrumKit | null = null;
	let timer = 0;
	let frame = 0;
	let nextStep = 0;
	let nextTime = 0;
	/** Steps handed to the audio clock, with their start and length, for the playhead to follow. */
	let queue: { step: number; time: number; duration: number }[] = [];

	/** The kit is made on the first click: browsers only let a page make sound after the person does something. */
	async function readyKit(): Promise<DrumKit> {
		kit ??= new DrumKit();

		if (kit.context.state === 'suspended') {
			await kit.context.resume();
		}

		await kit.ready;
		return kit;
	}

	function schedule(): void {
		if (!kit) {
			return;
		}

		while (nextTime < kit.context.currentTime + LOOKAHEAD) {
			DRUMS.forEach((drum, row) => {
				if (grid[row][nextStep]) {
					kit?.play(drum.id, nextTime);
				}
			});
			const duration = 60 / bpm / 4;
			queue.push({ step: nextStep, time: nextTime, duration });
			nextTime += duration;
			nextStep = (nextStep + 1) % STEPS;
		}
	}

	function draw(): void {
		if (kit) {
			const now = kit.context.currentTime;

			while (queue.length > 1 && queue[1].time <= now) {
				queue.shift();
			}

			const sounding = queue[0];

			if (sounding && sounding.time <= now) {
				current = sounding.step;
				position = sounding.step + Math.min(1, (now - sounding.time) / sounding.duration);
			}
		}

		frame = requestAnimationFrame(draw);
	}

	async function play(): Promise<void> {
		if (playing) {
			return;
		}

		playing = true;
		const drums = await readyKit();

		if (!playing) {
			return;
		}

		nextStep = 0;
		nextTime = drums.context.currentTime + 0.05;
		queue = [];
		schedule();
		timer = window.setInterval(schedule, TICK_MS);
		frame = requestAnimationFrame(draw);
	}

	function stop(): void {
		playing = false;
		window.clearInterval(timer);
		cancelAnimationFrame(frame);
		queue = [];
		current = -1;
	}

	function togglePlay(): void {
		if (playing) {
			stop();
		} else {
			void play();
		}
	}

	function changeBpm(delta: number): void {
		bpm = Math.min(BPM_MAX, Math.max(BPM_MIN, bpm + delta));
	}

	/** While the download is being made. */
	let saving = $state(false);

	/** Downloads 20 s of the beat as it is, at the current BPM, as a WAV file. */
	async function download(): Promise<void> {
		if (saving) {
			return;
		}

		saving = true;

		try {
			// Rendering offline makes no sound, so it does not wait for the page to be allowed to play.
			kit ??= new DrumKit();
			const audio = await kit.render($state.snapshot(grid), bpm, DOWNLOAD_SECONDS);
			const url = URL.createObjectURL(encodeWav(audio));
			const link = document.createElement('a');
			link.href = url;
			link.download = `batida-${bpm}bpm.wav`;
			document.body.append(link);
			link.click();
			markPart('beat-download');
			link.remove();
			window.setTimeout(() => URL.revokeObjectURL(url), 10000);
		} finally {
			saving = false;
		}
	}

	function clear(): void {
		grid = DRUMS.map(() => steps.map(() => false));
	}

	/** Plays a piece once, to hear it: from its icon, or when a cell is turned on while the beat is stopped. */
	async function preview(id: DrumId): Promise<void> {
		(await readyKit()).play(id);
	}

	function toggle(row: number, step: number): void {
		grid[row][step] = !grid[row][step];

		if (grid[row][step] && !playing) {
			void preview(DRUMS[row].id);
		}
	}

	function closeHelp(): void {
		helpOpen = false;
		helpButton?.focus();
	}

	/** A click outside the card and its button closes the card. */
	function onPointer(event: PointerEvent): void {
		if (helpOpen && event.target instanceof Node && !helpCard?.contains(event.target) && !helpButton?.contains(event.target)) {
			helpOpen = false;
		}
	}

	/** The space bar plays and stops, unless a button has focus: there it presses the button. Escape closes the card. */
	function onKey(event: KeyboardEvent): void {
		if (event.key === 'Escape' && helpOpen) {
			event.preventDefault();
			closeHelp();
			return;
		}

		if (event.key !== ' ' || event.repeat || (event.target instanceof HTMLElement && event.target.closest('button'))) {
			return;
		}

		event.preventDefault();
		togglePlay();
	}

	onMount(() => {
		const fit = (): void => {
			if (!stage) {
				return;
			}

			const style = getComputedStyle(stage);
			const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
			const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
			// One column of icons and 16 of cells across; five rows down.
			const across = (width - STEPS * GAP) / (STEPS + 1);
			const down = (height - (DRUMS.length - 1) * GAP) / DRUMS.length;
			cell = Math.floor(Math.max(CELL_MIN, Math.min(CELL_MAX, across, down)));
		};

		const observer = new ResizeObserver(fit);

		if (stage) {
			observer.observe(stage);
		}

		fit();

		// Inside the map, closing the dialog stops the beat.
		const onMessage = (event: MessageEvent): void => {
			if (event.origin === window.location.origin && event.source === window.parent && isBeatsStop(event.data)) {
				stop();
			}
		};

		const onHidden = (): void => {
			if (document.hidden) {
				stop();
			}
		};

		window.addEventListener('message', onMessage);
		document.addEventListener('visibilitychange', onHidden);

		return () => {
			observer.disconnect();
			window.removeEventListener('message', onMessage);
			document.removeEventListener('visibilitychange', onHidden);
			stop();
			kit?.close();
		};
	});
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} />

<main class="beats" style:--cell="{cell}px" style:--gap="{GAP}px">
	<header class="bar">
		<h1>gerador de batidas</h1>
		<button
			type="button"
			class="help-toggle"
			bind:this={helpButton}
			aria-expanded={helpOpen}
			aria-controls="beats-help"
			onclick={() => (helpOpen = !helpOpen)}
		>
			como usar
		</button>
		<div class="bpm" role="group" aria-label="Velocidade">
			<span class="bpm-label" aria-hidden="true">BPM</span>
			<button type="button" class="small" aria-label="Mais devagar" disabled={bpm <= BPM_MIN} onclick={() => changeBpm(-BPM_STEP)}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
			</button>
			<output class="bpm-value" aria-live="polite" aria-label="{bpm} batidas por minuto">{bpm}</output>
			<button type="button" class="small" aria-label="Mais rápido" disabled={bpm >= BPM_MAX} onclick={() => changeBpm(BPM_STEP)}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
			</button>
		</div>
		<button type="button" class="play" aria-keyshortcuts="Space" onclick={togglePlay}>
			{#if playing}
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h12v14H6z" /></svg>
				parar
			{:else}
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
				tocar
			{/if}
		</button>
		<button type="button" onclick={clear}>limpar</button>
		<button type="button" disabled={saving} onclick={() => void download()}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
			{saving ? 'preparando…' : 'baixar 20 s'}
		</button>
	</header>

	<div class="stage" bind:this={stage}>
		<section class="help" id="beats-help" bind:this={helpCard} hidden={!helpOpen} aria-labelledby="beats-help-title">
			<div class="help-head">
				<h2 id="beats-help-title">Como fazer uma batida</h2>
				<button type="button" class="small" aria-label="Fechar" onclick={closeHelp}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			<ol>
				<li>Cada linha é uma peça da bateria. Toque no <b>desenho</b> para ouvir o som.</li>
				<li>Toque nos <b>quadradinhos</b> para ligar e desligar as batidas.</li>
				<li>Aperte <b>tocar</b>: a barrinha roxa passa e toca o que estiver ligado, sem parar.</li>
				<li>Use <b>−</b> e <b>+</b> para ir mais devagar ou mais rápido. <b>limpar</b> apaga tudo.</li>
				<li><b>baixar 20 s</b> salva 20 segundos da sua batida, na velocidade escolhida, num arquivo de som (WAV).</li>
			</ol>
			<p>A sua batida fica salva neste navegador.</p>
		</section>
		<div class="seq">
			{#each DRUMS as drum, row (drum.id)}
				<div class="row" role="group" aria-label={drum.name}>
					<button type="button" class="piece" aria-label="Ouvir {drum.name.toLowerCase()}" onclick={() => void preview(drum.id)}>
						{@html icon(drum)}
					</button>
					{#each steps as step (step)}
						<button
							type="button"
							class="cell"
							class:off-beat={Math.floor(step / 4) % 2 === 1}
							class:on={grid[row][step]}
							class:lit={grid[row][step] && step === current}
							style:--piece={drum.color}
							aria-pressed={grid[row][step]}
							aria-label="{drum.name}, tempo {step + 1}"
							onclick={() => toggle(row, step)}
						></button>
					{/each}
				</div>
			{/each}
			{#if current >= 0}
				<div class="head" style:--position={position} aria-hidden="true"></div>
			{/if}
		</div>
	</div>
</main>

<style>
	:global(html),
	:global(body) {
		height: 100%;
	}

	.beats {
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

	/* The card opens below the bar, over the grid, and stays until closed. */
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

	.bpm {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.bpm-label {
		color: var(--color-fg-on-brand);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
	}

	.bpm-value {
		box-sizing: border-box;
		min-width: 64px;
		padding: var(--space-1) var(--space-2);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		text-align: center;
		font-variant-numeric: tabular-nums;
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

	button:hover:not(:disabled) {
		transform: translateY(var(--motion-hover-offset));
	}

	button:active:not(:disabled) {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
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

	.play svg {
		fill: currentColor;
		stroke-width: 2;
	}

	.small {
		width: 44px;
		padding: 0;
	}

	.play {
		min-width: 112px;
	}

	/* Every button of the bar and of the “como usar” card is the brand's yellow, like “tocar”. */
	.bar button,
	.help button {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	.stage {
		position: relative;
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 0;
		padding: var(--space-5);
		overflow: hidden;
	}

	.seq {
		position: relative;
		display: grid;
		gap: var(--gap);
	}

	.row {
		display: grid;
		grid-template-columns: repeat(17, var(--cell));
		gap: var(--gap);
	}

	.piece {
		width: var(--cell);
		height: var(--cell);
		min-height: 0;
		padding: 0;
		background: none;
		border: 0;
		box-shadow: none;
	}

	.piece :global(svg) {
		width: 100%;
		height: 100%;
		stroke: none;
	}

	.cell {
		width: var(--cell);
		height: var(--cell);
		min-height: 0;
		padding: 0;
		border-width: var(--stroke-1);
		box-shadow: none;
	}

	.cell.off-beat {
		background: #E6E1D3;
	}

	.cell.on {
		background: var(--piece);
		box-shadow: 2px 2px 0 var(--color-shadow);
	}

	/* A hit the playhead is on lights up in yellow. */
	.cell.lit {
		outline: var(--stroke-button) solid var(--color-yellow);
		outline-offset: 1px;
	}

	.cell:hover:not(:disabled),
	.cell:active:not(:disabled) {
		transform: none;
	}

	.cell:hover:not(.on) {
		background: color-mix(in srgb, var(--piece) 25%, var(--color-white));
	}

	/* The playhead glides across the cells, past the icons' column: at a step's start it is in the gap before it. */
	.head {
		position: absolute;
		top: calc(-1 * var(--space-2));
		bottom: calc(-1 * var(--space-2));
		left: calc(var(--cell) + var(--gap) / 2 - 2px);
		transform: translateX(calc(var(--position) * (var(--cell) + var(--gap))));
		width: 4px;
		background: var(--color-bg-brand);
		box-shadow: 0 0 0 2px var(--color-white);
		pointer-events: none;
	}

	@media (max-height: 500px) {
		.help {
			padding: var(--space-3) var(--space-4);
			font-size: var(--text-body-sm);
		}

		.help h2 {
			font-size: var(--text-body-md);
		}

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

		.play {
			min-width: 88px;
		}

		.bpm-value {
			min-width: 52px;
			padding: 2px var(--space-2);
			font-size: var(--text-body-sm);
		}

		.stage {
			padding: var(--space-3);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button:hover:not(:disabled),
		button:active:not(:disabled) {
			transform: none;
		}
	}
</style>
