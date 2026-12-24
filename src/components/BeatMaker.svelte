<script lang="ts">
	import { onMount } from 'svelte';
	import { markPart } from '../badges/badgeStore';
	import { BPM_MAX, BPM_MIN, BPM_START, BPM_STEP, DRUMS, DrumKit, STEPS, type Drum, type DrumId, type SampleKit, type Along } from '../beats/drums';
	import { NOTES, NoteKit } from '../beats/melody';
	import { isBeatsStop } from '../beats/stopMessage';
	import { BEAT_KEY, MELODY_KEY, readBeat, writeBeat } from '../beats/beatStore';
	import { encodeWav } from '../beats/wav';

	/**
	 * One screen for the beat and the melody: a “batida | melodia” switch in the bar picks which grid is shown below
	 * (a row per drum, or a row per note from dó to dó). Both play on one clock, so switching only changes the grid: the
	 * music goes on. With “tocar junto” on, both play together; off, only the grid shown plays.
	 */
	type View = 'batida' | 'melodia';
	type Row = { id: string; name: string; color: string; groove: number[] };
	const ROWS_OF: Record<View, Row[]> = { batida: DRUMS, melodia: NOTES };
	const KEY_OF: Record<View, string> = { batida: BEAT_KEY, melodia: MELODY_KEY };
	let view = $state<View>('batida');
	const melody = $derived(view === 'melodia');
	const ROWS = $derived(ROWS_OF[view]);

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

	// The last beat and melody made in this browser, or the ready-made ones the first time.
	const fresh = (of: View): boolean[][] => ROWS_OF[of].map((row) => steps.map((step) => row.groove.includes(step)));
	const storedBeat = readBeat(BEAT_KEY, DRUMS.length);
	const storedMelody = readBeat(MELODY_KEY, NOTES.length);
	let grids: Record<View, boolean[][]> = $state({
		batida: storedBeat?.grid ?? fresh('batida'),
		melodia: storedMelody?.grid ?? fresh('melodia'),
	});
	const grid = $derived(grids[view]);
	// The beat and the melody share one BPM.
	let bpm = $state(storedBeat?.bpm ?? storedMelody?.bpm ?? BPM_START);
	/** “tocar junto”: the other one plays with the one shown (off whenever the synthesizer opens). */
	let together = $state(false);
	/** What sounds: both, or only the grid shown. */
	const sounding = (): View[] => (together ? ['batida', 'melodia'] : [view]);

	// Every change is kept at once, the BPM in both records.
	$effect(() => {
		writeBeat(BEAT_KEY, bpm, $state.snapshot(grids.batida));
		writeBeat(MELODY_KEY, bpm, $state.snapshot(grids.melodia));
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

	/** The drums, and the notes on the drums' audio context, so both follow one clock. */
	let kits: Record<View, SampleKit> | null = null;
	let timer = 0;
	let frame = 0;
	let nextStep = 0;
	let nextTime = 0;
	/** Steps handed to the audio clock, with their start and length, for the playhead to follow. */
	let queue: { step: number; time: number; duration: number }[] = [];

	function makeKits(): Record<View, SampleKit> {
		if (!kits) {
			const drums = new DrumKit();
			kits = { batida: drums, melodia: new NoteKit(drums.context) };
		}

		return kits;
	}

	/** The kits are made on the first click: browsers only let a page make sound after the person does something. */
	async function readyKits(): Promise<Record<View, SampleKit>> {
		const made = makeKits();

		if (made.batida.context.state === 'suspended') {
			await made.batida.context.resume();
		}

		await Promise.all([made.batida.ready, made.melodia.ready]);
		return made;
	}

	function schedule(): void {
		if (!kits) {
			return;
		}

		const made = kits;

		while (nextTime < made.batida.context.currentTime + LOOKAHEAD) {
			for (const of of sounding()) {
				grids[of].forEach((cells, row) => {
					if (cells[nextStep]) {
						made[of].play(row, nextTime);
					}
				});
			}

			const duration = 60 / bpm / 4;
			queue.push({ step: nextStep, time: nextTime, duration });
			nextTime += duration;
			nextStep = (nextStep + 1) % STEPS;
		}
	}

	function draw(): void {
		if (kits) {
			const now = kits.batida.context.currentTime;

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
		const made = await readyKits();

		if (!playing) {
			return;
		}

		nextStep = 0;
		nextTime = made.batida.context.currentTime + 0.05;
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

	/** Downloads 20 s as heard (both with “tocar junto”, otherwise the grid shown), at the current BPM, as a WAV file. */
	async function download(): Promise<void> {
		if (saving) {
			return;
		}

		saving = true;

		try {
			// Rendering offline makes no sound, so it does not wait for the page to be allowed to play.
			const made = makeKits();
			const parts = sounding();
			const along: Along | undefined = parts.length > 1 ? { kit: made.melodia, grid: $state.snapshot(grids.melodia) } : undefined;
			const audio = await made[parts[0]].render($state.snapshot(grids[parts[0]]), bpm, DOWNLOAD_SECONDS, along);
			const url = URL.createObjectURL(encodeWav(audio));
			const link = document.createElement('a');
			link.href = url;
			link.download = `${parts.join('-e-')}-${bpm}bpm.wav`;
			document.body.append(link);
			link.click();

			// The badge “DJ” is for a beat.
			if (parts.includes('batida')) {
				markPart('beat-download');
			}

			link.remove();
			window.setTimeout(() => URL.revokeObjectURL(url), 10000);
		} finally {
			saving = false;
		}
	}

	/** The warning before “limpar” wipes: open, and its button and card, to close it on a click elsewhere. */
	let confirmOpen = $state(false);
	let clearButton: HTMLButtonElement | undefined = $state();
	let confirmCard: HTMLElement | undefined = $state();
	let confirmNo: HTMLButtonElement | undefined = $state();

	/** “limpar” first asks: a tap by mistake would lose everything. */
	function askClear(): void {
		helpOpen = false;
		confirmOpen = !confirmOpen;
	}

	$effect(() => {
		// The focus goes to “cancelar”, so Enter or the space bar pressed by mistake does not wipe either.
		if (confirmOpen) {
			confirmNo?.focus();
		}
	});

	function cancelClear(): void {
		confirmOpen = false;
		clearButton?.focus();
	}

	/** Wipes only the grid shown: the beat or the melody. */
	function clear(): void {
		grids[view] = ROWS.map(() => steps.map(() => false));
		confirmOpen = false;
		clearButton?.focus();
	}

	/** Plays a row's piece once, to hear it: from its icon or name, or when a cell is turned on while stopped. */
	async function preview(row: number): Promise<void> {
		(await readyKits())[view].play(row);
	}

	function toggle(row: number, step: number): void {
		grids[view][row][step] = !grids[view][row][step];

		if (grids[view][row][step] && !playing) {
			void preview(row);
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

		if (confirmOpen && event.target instanceof Node && !confirmCard?.contains(event.target) && !clearButton?.contains(event.target)) {
			confirmOpen = false;
		}
	}

	/** The space bar plays and stops, unless a button has focus: there it presses the button. Escape closes a card. */
	function onKey(event: KeyboardEvent): void {
		if (event.key === 'Escape' && confirmOpen) {
			event.preventDefault();
			cancelClear();
			return;
		}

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

	/** Sizes the cells to fill the stage; the melody's eight rows make them smaller than the beat's five. */
	function fit(): void {
		if (!stage) {
			return;
		}

		const style = getComputedStyle(stage);
		const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
		const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
		// One column of icons (or note names) and 16 of cells across; a row per piece or note down.
		const across = (width - STEPS * GAP) / (STEPS + 1);
		const down = (height - (ROWS.length - 1) * GAP) / ROWS.length;
		cell = Math.floor(Math.max(CELL_MIN, Math.min(CELL_MAX, across, down)));
	}

	// Switching between the beat and the melody changes the number of rows.
	$effect(() => {
		void ROWS;
		fit();
	});

	onMount(() => {
		const observer = new ResizeObserver(fit);

		if (stage) {
			observer.observe(stage);
		}

		// Inside the map, closing the dialog stops the beat.
		const onMessage = (event: MessageEvent): void => {
			// Closing the dialog also sets the screen back to how it opens: the beat shown, “tocar junto” off, no card.
			if (event.origin === window.location.origin && event.source === window.parent && isBeatsStop(event.data)) {
				stop();
				view = 'batida';
				together = false;
				helpOpen = false;
				confirmOpen = false;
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
			kits?.melodia.close();
			kits?.batida.close();
		};
	});
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} />

<main class="beats" style:--cell="{cell}px" style:--gap="{GAP}px">
	<header class="bar">
		<h1 class="hidden">gerador de batidas</h1>
		<!-- Which grid is shown below: the beat always on the left, the melody on the right. -->
		<div class="switch" role="group" aria-label="Mostrar">
			<button type="button" aria-pressed={!melody} onclick={() => (view = 'batida')}>batida</button>
			<button type="button" aria-pressed={melody} onclick={() => (view = 'melodia')}>melodia</button>
		</div>
		<button
			type="button"
			class="help-toggle"
			bind:this={helpButton}
			aria-expanded={helpOpen}
			aria-controls="beats-help"
			onclick={() => ((helpOpen = !helpOpen), (confirmOpen = false))}
		>
			<span class="wide">como usar</span>
			<span class="narrow" aria-hidden="true">?</span>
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
		<button type="button" aria-pressed={together} onclick={() => (together = !together)}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M4 4h16v16H4z" />
				{#if together}<path d="M8 12l3 3 5-6" />{/if}
			</svg>
			tocar junto
		</button>
		<button
			type="button"
			class="clear tight"
			title="limpar"
			bind:this={clearButton}
			aria-expanded={confirmOpen}
			aria-controls="beats-confirm"
			onclick={askClear}
		>
			<svg class="phone" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
			<span class="label">limpar</span>
		</button>
		<button type="button" class="tight" title="baixar 20 s" disabled={saving} onclick={() => void download()}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
			<span class="label">{saving ? 'preparando…' : 'baixar 20 s'}</span>
		</button>
	</header>

	<div class="stage" bind:this={stage}>
		<section class="help confirm" id="beats-confirm" role="alertdialog" bind:this={confirmCard} hidden={!confirmOpen} aria-labelledby="beats-confirm-title" aria-describedby="beats-confirm-text">
			<h2 id="beats-confirm-title">{melody ? 'Apagar a melodia?' : 'Apagar a batida?'}</h2>
			<p id="beats-confirm-text">Todos os quadradinhos {melody ? 'da melodia' : 'da batida'} serão apagados, e não dá para desfazer. {melody ? 'A batida' : 'A melodia'} continua como está.</p>
			<div class="confirm-actions">
				<button type="button" bind:this={confirmNo} onclick={cancelClear}>cancelar</button>
				<button type="button" class="danger" onclick={clear}>apagar</button>
			</div>
		</section>
		<section class="help" id="beats-help" bind:this={helpCard} hidden={!helpOpen} aria-labelledby="beats-help-title">
			<div class="help-head">
				<h2 id="beats-help-title">Como fazer uma música</h2>
				<button type="button" class="small" aria-label="Fechar" onclick={closeHelp}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			<ol>
				<li>Use <b>batida</b> e <b>melodia</b>, lá em cima, para trocar o que aparece aqui embaixo: as peças da bateria ou as notas, do <b>dó</b> grave ao <b>dó</b> agudo.</li>
				<li>Toque no <b>desenho</b> ou no <b>nome</b> da linha para ouvir o som. Toque nos <b>quadradinhos</b> para ligar e desligar.</li>
				<li>Aperte <b>tocar</b>: a barrinha roxa passa e toca o que estiver ligado, sem parar. Pode trocar de uma para a outra tocando.</li>
				<li>Com <b>tocar junto</b> marcado, a batida e a melodia tocam juntas; desmarcado, toca só a que está na tela.</li>
				<li>Use <b>−</b> e <b>+</b> para ir mais devagar ou mais rápido. <b>limpar</b> apaga só o que está na tela.</li>
				<li><b>baixar 20 s</b> salva 20 segundos do que você está ouvindo, na velocidade escolhida, num arquivo de som (WAV).</li>
			</ol>
			<p>A sua batida e a sua melodia ficam salvas neste navegador.</p>
		</section>
		<div class="seq">
			{#each ROWS as entry, row (entry.id)}
				{@const name = melody && row === 0 ? 'dó agudo' : entry.name}
				<div class="row" role="group" aria-label={name}>
					{#if melody}
						<button type="button" class="piece note" style:--piece={entry.color} aria-label="Ouvir {name}" onclick={() => void preview(row)}>
							{entry.name}
						</button>
					{:else}
						<button type="button" class="piece" aria-label="Ouvir {entry.name.toLowerCase()}" onclick={() => void preview(row)}>
							{@html icon(entry as Drum)}
						</button>
					{/if}
					{#each steps as step (step)}
						<button
							type="button"
							class="cell"
							class:off-beat={Math.floor(step / 4) % 2 === 1}
							class:on={grid[row][step]}
							class:lit={grid[row][step] && step === current}
							style:--piece={entry.color}
							aria-pressed={grid[row][step]}
							aria-label="{name}, tempo {step + 1}"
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

	/* Read out but not shown: the page's title. */
	.hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* The switch: two halves in one box, the beat on the left; the half shown is white and pressed in. */
	.switch {
		display: flex;
		box-shadow: var(--shadow-hard-sm);
	}

	.switch button {
		box-shadow: none;
	}

	.switch button + button {
		border-left: 0;
	}

	.switch button[aria-pressed='true'] {
		background: var(--color-white);
		color: var(--color-fg-strong);
		cursor: default;
	}

	.switch button[aria-pressed='true']:hover,
	.switch button[aria-pressed='true']:active {
		transform: none;
	}

	.switch button:active:not(:disabled) {
		box-shadow: none;
	}

	/* “como usar” sits right after the switch; everything after it goes to the right. */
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

	/* The warning before “limpar”: smaller than the help card, its two answers at the right. */
	.confirm {
		width: min(420px, calc(100% - 2 * var(--space-4)));
	}

	.confirm h2 {
		margin: 0;
	}

	.confirm p {
		margin: var(--space-2) 0 0;
		font-size: var(--text-body-md);
	}

	.confirm-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-3);
		margin-top: var(--space-4);
	}

	/* “cancelar” is plain white; “apagar”, the one that loses the work, is red. */
	.help.confirm button {
		background: var(--color-white);
		color: var(--color-fg-strong);
	}

	.help.confirm .danger {
		background: #E2363A;
		color: var(--color-white);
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

	/* A note's name, in ink on a white tab with its colour along the left, like a cell turned on. */
	.piece.note {
		box-sizing: border-box;
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
		border-left: max(6px, calc(var(--cell) / 5)) solid var(--piece);
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: max(11px, calc(var(--cell) * 0.36));
		font-weight: var(--weight-bold);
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

	.narrow {
		display: none;
	}


	/* On a screen narrower than 1200 px the bar keeps to one line: “como usar” becomes “?” (still read out in full) and “BPM” goes. */
	@media (max-width: 1200px) {
		.wide {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		.narrow {
			display: inline;
		}

		.help-toggle {
			min-width: 44px;
			padding-inline: var(--space-2);
		}

		.bpm-label {
			display: none;
		}
	}

	.phone {
		display: none;
	}

	/* On a phone-wide screen, “limpar” and “baixar 20 s” show only their icons (their names are still read out). */
	@media (max-width: 900px) {
		.tight {
			width: 44px;
			padding: 0;
		}

		.tight .phone {
			display: block;
		}

		.tight .label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}

	@media (max-width: 900px) and (max-height: 500px) {
		.tight {
			width: 32px;
		}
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
