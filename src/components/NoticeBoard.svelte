<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { CORK, MAX_NOTES, NOTE_COLORS, NOTE_LENGTH, NOTE_MAX_SIZE, NOTE_MIN_SIZE, clampNote, freeSpot, readNotes, sampleNotes, writeNotes } from '../notes/noteStore';

	/** A small tilt from the note's place, so the post-its look pinned by hand. */
	function tilt(x: number, y: number): number {
		return ((x * 7 + y * 3) % 7) - 3;
	}

	// The notes left in this browser, or one welcome note the first time; the last one is on top.
	let notes = $state(readNotes() ?? sampleNotes());
	/** Map pixels to screen pixels on the cork; set to fill the stage. */
	let unit = $state(12);
	let stage: HTMLDivElement | undefined = $state();
	let newButton: HTMLButtonElement | undefined = $state();
	let helpOpen = $state(false);
	let helpButton: HTMLButtonElement | undefined = $state();
	let helpCard: HTMLElement | undefined = $state();
	/** The note card: the note it edits (-1 for a new note), its text and colour. */
	let editing = $state<number | null>(null);
	let draft = $state('');
	let color = $state(0);
	let field: HTMLTextAreaElement | undefined = $state();
	/** The element to give focus back to when the card closes. */
	let opener: HTMLElement | null = null;
	/** A post-it being dragged: which, by which pointer, from where, and whether it has moved yet. */
	let drag = $state<{ index: number; pointer: number; startX: number; startY: number; x: number; y: number; moved: boolean } | null>(null);
	/** Set when a drag ends, so the click that follows it does not open the note. */
	let dragged = false;

	const full = $derived(notes.length >= MAX_NOTES);
	/** The note's type keeps to the board's scale, so the post-it sized for its text holds it whole on any screen. */
	const LINE_HEIGHT = 1.2;
	/**
	 * On this screen the type is always the same size and each post-it grows around its whole text: a square from
	 * NOTE_MIN_PX up, its padding and border counted, as the browser wraps the words.
	 */
	let measure: CanvasRenderingContext2D | null = null;
	const NOTE_FONT_PX = 14;
	const NOTE_MIN_PX = 56;
	const NOTE_PAD = { top: 14, side: 10, bottom: 10, border: 2 };
	let fontsReady = $state(false);

	function wrappedLines(context: CanvasRenderingContext2D, text: string, room: number): number {
		const width = (word: string): number => context.measureText(word).width;
		let lines = 1;
		let line = 0;

		for (const word of text.split(/\s+/).filter(Boolean)) {
			const gap = line > 0 ? width(' ') : 0;
			let rest = width(word);

			if (line + gap + rest <= room) {
				line += gap + rest;
				continue;
			}

			lines += line > 0 ? 1 : 0;
			// A word longer than the line breaks anywhere.
			while (rest > room) {
				rest -= room;
				lines += 1;
			}

			line = rest;
		}

		return lines;
	}

	/** The side, in screen px, of the smallest square post-it that holds the text at the fixed type size. */
	function notePx(text: string): number {
		measure ??= document.createElement('canvas').getContext('2d');

		if (!measure) {
			return NOTE_MIN_PX;
		}

		measure.font = `400 ${NOTE_FONT_PX}px Montserrat, sans-serif`;

		// Wide enough for the longest word, so no word is split: only a word too long for any post-it breaks.
		const longest = Math.max(0, ...text.split(/\s+/).map((word) => measure?.measureText(word).width ?? 0));
		const widest = Math.ceil(longest) + 2 * NOTE_PAD.side + 2 * NOTE_PAD.border + 8;
		const start = Math.min(240, Math.max(NOTE_MIN_PX, widest + (widest % 2)));

		for (let side = start; ; side += 2) {
			// A few px of slack: the canvas measures a little narrower than the page wraps.
			const room = side - 2 * NOTE_PAD.side - 2 * NOTE_PAD.border - 8;
			const height = side - NOTE_PAD.top - NOTE_PAD.bottom - 2 * NOTE_PAD.border;

			if (wrappedLines(measure, text, room) * NOTE_FONT_PX * LINE_HEIGHT <= height || side > 400) {
				return side;
			}
		}
	}

	/** Each note's side on this screen, measured again once the page's font has loaded. */
	const sides = $derived.by(() => {
		void fontsReady;
		return notes.map((note) => notePx(note.text));
	});

	/** A note's side in map px, rounded up, to keep it on the cork while it moves. */
	function span(index: number): number {
		return Math.ceil((sides[index] ?? NOTE_MIN_PX) / unit);
	}

	/** A note's side kept for the map: its side here at 12 screen px a map px, the scale of a large screen. */
	function fitSize(text: string): number {
		return Math.min(NOTE_MAX_SIZE, Math.max(NOTE_MIN_SIZE, Math.round(notePx(text) / 12)));
	}

	// Notes kept before they grew with their text get their size once the page has its font.
	onMount(() => {
		void document.fonts.ready.then(() => {
			fontsReady = true;
			notes.forEach((note, index) => {
				const size = fitSize(note.text);

				if (size !== note.size) {
					notes[index] = { ...note, ...clampNote(note.x, note.y, size), size };
				}
			});
		});
	});

	// Every change is kept at once.
	$effect(() => {
		writeNotes($state.snapshot(notes));
	});

	function open(index: number, from: HTMLElement | null): void {
		helpOpen = false;
		opener = from;
		editing = index;
		const note = index >= 0 ? notes[index] : null;
		draft = note?.text ?? '';
		color = note?.color ?? 0;
		void tick().then(() => field?.focus());
	}

	function closeEdit(): void {
		editing = null;
		opener?.focus();
	}

	/** Pins the note: changed where it is, or a new one on top, in the first free place. */
	function pin(): void {
		const text = draft.trim().slice(0, NOTE_LENGTH);

		if (!text || editing === null) {
			return;
		}

		const size = fitSize(text);

		if (editing >= 0) {
			const note = notes[editing];
			notes[editing] = { color, text, ...clampNote(note.x, note.y, size), size };
		} else if (!full) {
			notes.push({ color, text, ...freeSpot(notes, size), size });
		}

		editing = null;
		newButton?.focus();
	}

	function unpin(): void {
		if (editing !== null && editing >= 0) {
			notes.splice(editing, 1);
		}

		editing = null;
		newButton?.focus();
	}

	/** Brings a note to the top of the pile: last in the list. */
	function raise(index: number): number {
		if (index === notes.length - 1) {
			return index;
		}

		const [note] = notes.splice(index, 1);
		notes.push(note);
		return notes.length - 1;
	}

	function onNoteDown(event: PointerEvent, index: number): void {
		if (event.button !== 0 || drag) {
			return;
		}

		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		drag = { index, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, x: notes[index].x, y: notes[index].y, moved: false };
	}

	function onNoteMove(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointer) {
			return;
		}

		const dx = event.clientX - drag.startX;
		const dy = event.clientY - drag.startY;

		// A few pixels of slack, so a tap that wobbles still opens the note.
		if (!drag.moved && Math.hypot(dx, dy) < 6) {
			return;
		}

		drag.moved = true;
		const note = notes[drag.index];
		const place = clampNote(drag.x + dx / unit, drag.y + dy / unit, span(drag.index));

		if (note.x !== place.x || note.y !== place.y) {
			notes[drag.index] = { ...note, ...place };
		}
	}

	function onNoteUp(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.pointer) {
			return;
		}

		if (drag.moved) {
			dragged = true;
			raise(drag.index);
		}

		drag = null;
	}

	function onNoteClick(event: MouseEvent, index: number): void {
		if (dragged) {
			dragged = false;
			return;
		}

		open(index, event.currentTarget as HTMLElement);
	}

	/** With the keyboard, the arrow keys move a focused note, one map pixel at a time, four with Shift. */
	function onNoteKey(event: KeyboardEvent, index: number): void {
		const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
		const move = moves[event.key];

		if (!move) {
			return;
		}

		event.preventDefault();
		const step = event.shiftKey ? 4 : 1;
		const note = notes[index];
		notes[index] = { ...note, ...clampNote(note.x + move[0] * step, note.y + move[1] * step, span(index)) };
	}

	function closeHelp(): void {
		helpOpen = false;
		helpButton?.focus();
	}

	/** A click outside a card and its button closes the card. */
	function onPointer(event: PointerEvent): void {
		if (!(event.target instanceof Node)) {
			return;
		}

		if (helpOpen && !helpCard?.contains(event.target) && !helpButton?.contains(event.target)) {
			helpOpen = false;
		}
	}

	function onKey(event: KeyboardEvent): void {
		if (event.key === 'Escape' && helpOpen) {
			event.preventDefault();
			closeHelp();
		} else if (event.key === 'Escape' && editing !== null) {
			event.preventDefault();
			closeEdit();
		}
	}

	onMount(() => {
		const fit = (): void => {
			if (!stage) {
				return;
			}

			const style = getComputedStyle(stage);
			const width = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 12;
			const height = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 12;
			// The frame adds 4 map px on each side of the cork.
			unit = Math.max(4, Math.min(18, width / (CORK.width + 8), height / (CORK.height + 8)));
		};

		const observer = new ResizeObserver(fit);

		if (stage) {
			observer.observe(stage);
		}

		fit();
		return () => observer.disconnect();
	});
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} />

<main class="notes">
	<header class="bar">
		<h1>quadro de recados</h1>
		<button
			type="button"
			class="help-toggle"
			bind:this={helpButton}
			aria-expanded={helpOpen}
			aria-controls="notes-help"
			onclick={() => {
				editing = null;
				helpOpen = !helpOpen;
			}}
		>
			como usar
		</button>
		<button type="button" class="primary" bind:this={newButton} disabled={full} onclick={(event) => open(-1, event.currentTarget)}>
			{full ? 'quadro cheio' : 'novo recado'}
		</button>
	</header>

	<div class="stage" bind:this={stage}>
		<section class="card" id="notes-help" bind:this={helpCard} hidden={!helpOpen} aria-labelledby="notes-help-title">
			<div class="card-head">
				<h2 id="notes-help-title">Como deixar um recado</h2>
				<button type="button" class="small" aria-label="Fechar" onclick={closeHelp}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			<ol>
				<li>Toque em <b>novo recado</b>, escreva uma frase curta e escolha a <b>cor do post-it</b>.</li>
				<li><b>pregar</b> põe o post-it no quadro.</li>
				<li><b>Arraste</b> um post-it para mudar ele de lugar. Com o teclado, as setas movem o post-it.</li>
				<li>Toque num post-it para <b>mudar</b> o recado ou <b>tirar</b> ele do quadro. Cabem {MAX_NOTES} recados.</li>
			</ol>
			<p>Os recados ficam salvos neste navegador e aparecem no quadro da sala.</p>
		</section>

		{#if editing !== null}
			<section class="card" aria-labelledby="notes-edit-title">
				<div class="card-head">
					<h2 id="notes-edit-title">{editing >= 0 ? 'Recado' : 'Novo recado'}</h2>
					<button type="button" class="small" aria-label="Fechar" onclick={closeEdit}>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
					</button>
				</div>
				<label class="field" style:--note={NOTE_COLORS[color].color}>
					<span class="sr-only">Texto do recado</span>
					<textarea bind:this={field} bind:value={draft} maxlength={NOTE_LENGTH} rows="3" placeholder="Escreva o seu recado"></textarea>
				</label>
				<p class="count" aria-live="polite">{draft.length} de {NOTE_LENGTH} letras</p>
				<div class="colors" role="radiogroup" aria-label="Cor do post-it">
					{#each NOTE_COLORS as entry, index (entry.name)}
						<button
							type="button"
							class="color"
							role="radio"
							aria-checked={color === index}
							style:--note={entry.color}
							onclick={() => (color = index)}
						>
							<span aria-hidden="true"></span>
							{entry.name}
						</button>
					{/each}
				</div>
				<div class="actions">
					<button type="button" class="primary" disabled={!draft.trim()} onclick={pin}>pregar</button>
					{#if editing >= 0}
						<button type="button" onclick={unpin}>tirar do quadro</button>
					{/if}
				</div>
			</section>
		{/if}

		<div class="board" style:--unit="{unit}px" style:width="{(CORK.width + 8) * unit}px" style:height="{(CORK.height + 8) * unit}px">
			<div class="cork">
				{#each notes as note, index (index)}
					<button
						type="button"
						class="note"
						class:dragging={drag?.index === index && drag.moved}
						style:--note={NOTE_COLORS[note.color].color}
						style:left="{note.x * unit}px"
						style:top="{note.y * unit}px"
						style:width="{sides[index]}px"
						style:height="{sides[index]}px"
						style:rotate="{tilt(note.x, note.y)}deg"
						aria-label="Recado {NOTE_COLORS[note.color].name}: {note.text}. Setas movem o recado."
						onpointerdown={(event) => onNoteDown(event, index)}
						onpointermove={onNoteMove}
						onpointerup={onNoteUp}
						onpointercancel={onNoteUp}
						onclick={(event) => onNoteClick(event, index)}
						onkeydown={(event) => onNoteKey(event, index)}
					>
						<span>{note.text}</span>
					</button>
				{/each}
			</div>
		</div>
	</div>
</main>

<style>
	:global(html),
	:global(body) {
		height: 100%;
	}

	.notes {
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

	.help-toggle {
		margin-right: auto;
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

	button:hover {
		transform: translateY(var(--motion-hover-offset));
	}

	button:active {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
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

	button:disabled {
		opacity: 0.45;
		box-shadow: none;
		cursor: default;
		transform: none;
	}

	.small {
		width: 44px;
		padding: 0;
	}

	.primary {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	.stage {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		align-items: center;
		justify-content: center;
		min-height: 0;
		padding: var(--space-5);
		overflow: hidden;
	}

	/* The board as on the map: a purple frame with an ink edge around speckled cork. */
	.board {
		box-sizing: border-box;
		flex: none;
		padding: calc(var(--unit) * 2);
		background: var(--color-purple, #6D18FF);
		border: calc(var(--unit) * 1) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
	}

	.cork {
		position: relative;
		width: 100%;
		height: 100%;
		background-color: #D9A066;
		background-image: radial-gradient(#B9824A 1px, transparent 1.5px), radial-gradient(#E8BE86 1px, transparent 1.5px);
		background-size: 13px 11px, 17px 19px;
		background-position: 0 0, 6px 5px;
		border: calc(var(--unit) * 1) solid var(--color-border);
		box-sizing: border-box;
	}

	/* A post-it: its colour, an ink edge, a purple pin and the text. */
	.note {
		position: absolute;
		align-items: flex-start;
		justify-content: flex-start;
		min-height: 0;
		padding: 14px 10px 10px;
		background: var(--note);
		border-width: 2px;
		box-shadow: 3px 3px 0 rgb(13 14 18 / 0.35);
		color: var(--color-fg-strong);
		font-family: var(--font-body);
		font-size: 14px;
		font-weight: var(--weight-regular, 400);
		line-height: 1.2;
		text-align: left;
		white-space: normal;
		overflow: hidden;
		touch-action: none;
		cursor: grab;
	}

	/* The note being dragged rides above the others, lifted. */
	.note.dragging {
		z-index: 1;
		box-shadow: 6px 6px 0 rgb(13 14 18 / 0.35);
		cursor: grabbing;
		transform: none;
	}

	.note::before {
		content: '';
		position: absolute;
		top: 3px;
		left: 50%;
		width: 9px;
		height: 9px;
		background: #6D18FF;
		border: 1px solid var(--color-border);
		border-radius: 50%;
		transform: translateX(-50%);
	}

	.note span {
		display: block;
		overflow: hidden;
		overflow-wrap: break-word;
		hyphens: none;
	}

	.note:hover {
		transform: translateY(var(--motion-hover-offset));
	}

	/* Cards open over the board and stay until closed. */
	.card {
		position: absolute;
		z-index: 2;
		top: var(--space-3);
		left: 50%;
		transform: translateX(-50%);
		box-sizing: border-box;
		width: min(480px, calc(100% - 2 * var(--space-4)));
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

	.card[hidden] {
		display: none;
	}

	.card-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
	}

	.card h2 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
	}

	.card ol {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-left: var(--space-5);
	}

	.card b {
		color: var(--color-fg-strong);
	}

	.card p {
		margin: var(--space-3) 0 0;
		font-size: var(--text-body-sm);
	}

	.field textarea {
		box-sizing: border-box;
		display: block;
		width: 100%;
		padding: var(--space-3);
		background: var(--note);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		color: var(--color-fg-strong);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: 1.3;
		resize: none;
	}

	.field textarea:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.card .count {
		margin: var(--space-1) 0 var(--space-3);
		text-align: right;
	}

	.colors {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.color {
		min-height: 36px;
		padding: var(--space-1) var(--space-3);
		font-size: var(--text-body-sm);
	}

	.color span {
		width: 18px;
		height: 18px;
		background: var(--note);
		border: var(--stroke-1) solid var(--color-border);
	}

	.color[aria-checked='true'] {
		outline: var(--stroke-button) solid var(--color-yellow);
		outline-offset: 2px;
		box-shadow: none;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-4);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media (max-height: 500px) {
		.note {
			border-width: 1px;
			box-shadow: 2px 2px 0 rgb(13 14 18 / 0.35);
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

		.stage {
			padding: var(--space-3);
		}

		/* The note card fits a phone held sideways: tighter, so “pregar” stays in sight. */
		.card {
			top: var(--space-2);
			max-height: calc(100% - 2 * var(--space-2));
			padding: var(--space-2) var(--space-3);
			font-size: var(--text-body-sm);
		}

		.card-head {
			margin-bottom: var(--space-1);
		}

		.card h2 {
			font-size: var(--text-body-md);
		}

		.field textarea {
			height: 3.4em;
			padding: var(--space-1) var(--space-2);
			font-size: var(--text-body-sm);
		}

		.card .count {
			margin: 2px 0 var(--space-2);
		}

		.color {
			min-height: 28px;
			padding: 2px var(--space-2);
		}

		.actions {
			margin-top: var(--space-2);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button:hover,
		button:active,
		.note:hover {
			transform: none;
		}
	}
</style>
