<script lang="ts">
	import { DECKS, drawCard, ideaSentence } from '../ideas/ideaLists';
	import { deckPages, deckPdf } from '../ideas/deckPdf';

	/** How long a card takes to turn, and the wait between one card turning and the next. */
	const FLIP_MS = 450;
	const NEXT_MS = 500;
	/** The cards shake face down this long before the first turns. */
	const SHUFFLE_MS = 600;

	/** What each card shows when turned, and whether it is turned. */
	let faces = $state<(string | null)[]>(DECKS.map(() => null));
	let turned = $state<boolean[]>(DECKS.map(() => false));
	let shuffling = $state(false);
	let busy = $state(false);
	let sentence = $state('');

	/** The printable deck is being made. */
	let printing = $state(false);
	/** The window with how to print on one side at a time, shown before the download. */
	let printDialog: HTMLDialogElement | undefined = $state();
	const pages = deckPages();
	const list = (numbers: number[]) => numbers.join(', ');

	/** Makes the PDF of every card, in colour or in light greys to save toner, and downloads it. */
	async function downloadDeck(saveToner: boolean): Promise<void> {
		if (printing) {
			return;
		}

		printing = true;

		try {
			const url = URL.createObjectURL(await deckPdf(saveToner));
			const link = document.createElement('a');
			link.href = url;
			link.download = saveToner ? 'baralho-gerador-de-ideias-economico.pdf' : 'baralho-gerador-de-ideias.pdf';
			link.click();
			printDialog?.close();
			setTimeout(() => URL.revokeObjectURL(url), 10_000);
		} finally {
			printing = false;
		}
	}

	const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
	const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** Turns the cards face down, shakes them, then turns them one by one on a new idea. */
	async function draw(): Promise<void> {
		if (busy) {
			return;
		}

		busy = true;
		sentence = '';
		const still = calm();
		const next = DECKS.map((deck, index) => drawCard(deck, faces[index]));

		if (turned.some(Boolean)) {
			turned = DECKS.map(() => false);
			await wait(still ? 0 : FLIP_MS);
		}

		faces = next;

		if (!still) {
			shuffling = true;
			await wait(SHUFFLE_MS);
			shuffling = false;
		}

		for (let index = 0; index < DECKS.length; index += 1) {
			turned[index] = true;
			await wait(still ? 0 : NEXT_MS);
		}

		await wait(still ? 0 : FLIP_MS - NEXT_MS + 100);
		sentence = ideaSentence(next[0], next[1], next[2]);
		busy = false;
	}
</script>

<div class="ideas">
	<main>
		<h1>gerador de ideias</h1>
		<p class="hint">Sorteie um material, um módulo beta kit e um objetivo. Depois, invente!</p>
		<ol class="cards" class:shuffling aria-label="cartas">
			{#each DECKS as deck, index (deck.id)}
				<li class="card {deck.id}" class:turned={turned[index]}>
					<div class="inner">
						<div class="back" aria-hidden="true"><span>?</span></div>
						<div class="front" aria-hidden={!turned[index]}>
							<span class="title">{deck.title}</span>
							<span class="word">{faces[index] ?? ''}</span>
						</div>
					</div>
				</li>
			{/each}
		</ol>
		<p class="sentence" aria-live="polite">{sentence}</p>
		<div class="buttons">
			<button type="button" class="draw" disabled={busy} onclick={draw}>
				{turned.some(Boolean) ? 'sortear outra' : 'sortear ideia'}
			</button>
			<button type="button" class="draw print" onclick={() => printDialog?.showModal()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M7 9V3h10v6M7 17H4v-8h16v8h-3M7 14h10v7H7z" />
				</svg>
				baixar baralho (PDF)
			</button>
		</div>
		<dialog class="how" bind:this={printDialog} aria-labelledby="how-title">
			<header>
				<h2 id="how-title">como imprimir</h2>
				<button type="button" class="close" aria-label="Fechar" onclick={() => printDialog?.close()}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</header>
			<ol>
				<li>Imprima só as páginas <b>ímpares</b> ({list(pages.fronts)}), que são as frentes.</li>
				<li>Pegue a pilha impressa, vire o papel e coloque de novo na bandeja.</li>
				<li>Imprima só as páginas <b>pares</b> ({list(pages.backs)}), que são os versos.</li>
			</ol>
			<p class="download" id="download-title">{printing ? 'preparando o arquivo…' : 'baixar arquivo'}</p>
			<div class="buttons" role="group" aria-labelledby="download-title">
				<button type="button" class="draw print" disabled={printing} onclick={() => downloadDeck(true)}>Preto e branco</button>
				<button type="button" class="draw" disabled={printing} onclick={() => downloadDeck(false)}>Colorido</button>
			</div>
		</dialog>
	</main>
</div>

<style>
	.ideas {
		position: fixed;
		inset: 0;
		display: flex;
		overflow: auto;
		/* The cool gray of the other station apps. */
		background: #b4b4c7;
		color: var(--color-fg);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		padding: var(--space-4);
		text-align: center;
	}

	h1 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	.hint {
		margin: 0;
		color: var(--color-fg-strong);
	}

	.cards {
		--card-width: min(200px, 26vw, calc((100dvh - 260px) * 0.7));
		display: flex;
		gap: var(--space-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.card {
		width: var(--card-width);
		aspect-ratio: 5 / 7;
		perspective: 800px;
	}

	.shuffling .card {
		animation: shuffle 150ms ease-in-out infinite alternate;
	}

	.shuffling .card:nth-child(2) {
		animation-delay: 75ms;
	}

	@keyframes shuffle {
		from {
			transform: rotate(-4deg) translateY(2px);
		}

		to {
			transform: rotate(4deg) translateY(-2px);
		}
	}

	.inner {
		position: relative;
		width: 100%;
		height: 100%;
		transform-style: preserve-3d;
		transition: transform 450ms var(--motion-ease);
	}

	.turned .inner {
		transform: rotateY(180deg);
	}

	.back,
	.front {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		backface-visibility: hidden;
	}

	/* The back: purple, a white line inside the edge, a yellow question mark. */
	.back {
		align-items: center;
		justify-content: center;
		background: var(--color-purple);
		outline: var(--stroke-button) solid var(--color-white);
		outline-offset: calc(-1 * var(--space-3));
	}

	.back span {
		color: var(--color-yellow);
		font-family: var(--font-display);
		font-size: calc(var(--card-width) * 0.5);
		line-height: var(--leading-none);
	}

	/* The face: the category on a coloured band, the card's word on white. */
	.front {
		transform: rotateY(180deg);
		background: var(--color-white);
	}

	.title {
		padding: var(--space-2);
		color: var(--color-white);
		border-bottom: var(--stroke-button) solid var(--color-border);
		/* The yellow button's font. */
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	.material .title {
		background: #e2363a;
	}

	.modulo .title {
		background: var(--color-blue);
	}

	.objetivo .title {
		background: #2e9e57;
	}

	.word {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--space-3);
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: clamp(var(--text-body-md), calc(var(--card-width) * 0.12), var(--text-heading-sm));
		font-weight: var(--weight-bold);
		line-height: var(--leading-tight);
		overflow-wrap: anywhere;
	}

	.sentence {
		min-height: 1.45em;
		margin: 0;
		color: var(--color-fg-strong);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
	}

	.draw {
		padding: var(--space-3) var(--space-6);
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
		cursor: pointer;
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3);
	}

	/* The deck to print: the same button in white, with a printer. */
	.draw.print {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		background: var(--color-white);
	}

	.print svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linejoin: miter;
	}

	/* "como imprimir": a white card over the dimmed app, with the steps and the download. */
	.how {
		box-sizing: border-box;
		width: min(480px, calc(100vw - 2 * var(--space-4)));
		max-height: calc(100dvh - 2 * var(--space-4));
		padding: 0 0 var(--space-4);
		background: var(--color-white);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard);
		text-align: left;
	}

	.how[open] {
		display: flex;
		flex-direction: column;
		align-items: center;
		overflow-y: auto;
	}
	/* Too tall for the screen, the window scrolls instead of squeezing its parts. */
	.how > * {
		flex-shrink: 0;
	}

	.how::backdrop {
		background: color-mix(in srgb, var(--color-ink) 55%, transparent);
	}

	.how header {
		display: flex;
		align-self: stretch;
		align-items: center;
		justify-content: space-between;
		background: var(--color-bg-highlight);
		border-bottom: var(--stroke-button) solid var(--color-border);
	}

	.how h2 {
		margin: 0;
		padding: 0 var(--space-4);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
	}

	.how .close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--space-8);
		height: var(--space-8);
		padding: 0;
		background: var(--color-bg-brand);
		color: var(--color-fg-on-brand);
		border: 0;
		border-left: var(--stroke-button) solid var(--color-border);
		cursor: pointer;
	}

	.how .close svg {
		width: 20px;
		height: 20px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}

	.how ol {
		display: grid;
		gap: var(--space-2);
		margin: var(--space-4) var(--space-4) var(--space-4) var(--space-6);
		padding: 0 0 0 var(--space-2);
		line-height: var(--leading-body);
	}

	.how .buttons {
		padding: 0 var(--space-4);
	}

	.download {
		margin: 0 var(--space-4) var(--space-3);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		text-align: center;
	}

	.draw:hover:not(:disabled) {
		transform: translateY(var(--motion-hover-offset));
		box-shadow: var(--shadow-hard);
	}

	.draw:active:not(:disabled) {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	.draw:disabled {
		cursor: default;
		opacity: 0.6;
	}

	/* A phone held sideways: tighter around the cards. */
	@media (max-height: 480px) {
		main {
			gap: var(--space-2);
			padding: var(--space-2);
		}

		h1 {
			font-size: var(--text-heading-sm);
		}

		.hint {
			display: none;
		}

		.cards {
			--card-width: min(150px, 24vw, calc((100dvh - 150px) * 0.7));
		}

		.draw {
			padding: var(--space-2) var(--space-5);
			font-size: var(--text-body-md);
		}

		/* A phone held sideways: tighter steps, so the two buttons fit too. */
		.how {
			max-height: calc(100dvh - 2 * var(--space-2));
			padding-bottom: var(--space-3);
		}

		.how .close {
			width: 40px;
			height: 40px;
		}

		.how ol {
			gap: var(--space-1);
			margin: var(--space-3) var(--space-4) var(--space-2) var(--space-6);
			font-size: var(--text-body-sm);
		}

		.download {
			margin-bottom: var(--space-2);
			font-size: var(--text-body-sm);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.inner {
			transition: none;
		}
	}
</style>
