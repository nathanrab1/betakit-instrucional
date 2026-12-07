<script lang="ts">
	import { onMount } from 'svelte';
	import { FAMILIES, moduleDef, type ModuleDef } from '../bench/catalog';
	import { EXTENTS, SPOTS } from '../bench/moduleSpots';
	import type { Look } from '../bench/simulate';
	import { BENCH_TEST_MESSAGE, BENCH_TEST_PARAM, type BenchTestMessage } from '../bench/testMessage';
	import type { CardPart, ModuleCardBook } from '../editorial/moduleCards';
	import { publicUrl } from '../lib/publicUrl';
	import ModuleArt from './ModuleArt.svelte';

	/**
	 * The module cards, as a book that turns its pages: a contents spread, then one spread per module, the drawing on
	 * the left page and the text on the right. The text comes from Markdown; name, family and drawing from the bench
	 * catalogue. Inside the map's dialog, “testar na bancada” asks the map to take the avatar to the bench.
	 */
	let { book }: { book: ModuleCardBook } = $props();

	const embedded = typeof window !== 'undefined' && window.self !== window.top;

	/** Cards whose id is in the catalogue, in the Markdown's order. */
	const cards = $derived(
		book.cards
			.map((card) => ({ ...card, def: moduleDef(card.id) }))
			.filter((card): card is typeof card & { def: ModuleDef } => card.def !== undefined),
	);
	const familyTitle = (def: ModuleDef) => FAMILIES.find((family) => family.id === def.family)?.title ?? '';
	const contents = $derived(
		FAMILIES.map((family) => ({
			...family,
			entries: cards.map((card, index) => ({ card, page: index + 1 })).filter((entry) => entry.card.def.family === family.id),
		})).filter((family) => family.entries.length > 0),
	);

	/** 0 is the contents; 1… are the cards. */
	let page = $state(0);
	const card = $derived(page > 0 ? cards[page - 1] : undefined);
	let turning = $state(false);

	/** Switched on, with the signal through: the status LEDs and the output show what the module does. */
	const LIVE: Look = { energy: true, signal: 1, held: false, on: true, value: 0.75, reverse: false, spin: 0 };

	/**
	 * Callouts: a yellow label for each part the card names, with an arrow to the part. Labels for the parts in the
	 * board's upper half sit in a row above the drawing, the others in a row below, in the parts' order from left to
	 * right and never overlapping, so the drawing can take the page's whole width. Millimetres, like the drawing.
	 */
	const TITLE_SIZE = 4.7;
	const NOTE_SIZE = 4;
	const PAD = 2.2;
	const LINE = 1.2;
	const GAP = 2.4;
	/** Room between the drawing and a row of labels, for the arrows. */
	const CLEARANCE = 7;
	/** Labels wrap at this width. */
	const WRAP = 46;
	/**
	 * The smallest drawing box, so that a small part such as the benjamim is not blown up: labels keep about the
	 * same size from card to card.
	 */
	const MIN_HALF_WIDTH = 42;
	const MIN_HEIGHT = 104;
	const TITLE_CHAR = TITLE_SIZE * 0.65;
	const NOTE_CHAR = NOTE_SIZE * 0.6;

	/** Splits a label's text into lines of at most `WRAP` millimetres, at spaces. */
	function wrap(text: string, char: number): string[] {
		const lines: string[] = [];

		for (const word of text.split(/\s+/).filter(Boolean)) {
			const last = lines.at(-1);

			if (last !== undefined && (last.length + 1 + word.length) * char <= WRAP) {
				lines[lines.length - 1] = `${last} ${word}`;
			} else {
				lines.push(word);
			}
		}

		return lines;
	}

	type Callout = CardPart & {
		titleLines: string[];
		noteLines: string[];
		x: number;
		y: number;
		width: number;
		height: number;
		/** Where the arrow leaves the label, where its line ends, and its head. */
		from: { x: number; y: number };
		to: { x: number; y: number };
		head: string;
	};

	type Layout = { callouts: Callout[]; box: string };

	function layout(def: ModuleDef, parts: CardPart[]): Layout {
		const spots = SPOTS[def.art];
		const extent = EXTENTS[def.art];
		const items = parts.flatMap((part) => {
			const spot = spots[part.spot];

			if (!spot) {
				return [];
			}

			const titleLines = wrap(part.title, TITLE_CHAR);
			const noteLines = wrap(part.note, NOTE_CHAR);
			const width =
				Math.max(...titleLines.map((line) => line.length * TITLE_CHAR), ...noteLines.map((line) => line.length * NOTE_CHAR)) +
				PAD * 2;
			const height = PAD * 2 + titleLines.length * (TITLE_SIZE + LINE) + noteLines.length * (NOTE_SIZE + LINE) - LINE;
			return [{ part, spot, width, height, left: spot.x - width / 2, titleLines, noteLines }];
		});
		const callouts: Callout[] = [];
		let half = def.halfWidth + 2;
		let top = extent.top - 2;
		let bottom = extent.bottom + 2;

		for (const row of ['top', 'bottom'] as const) {
			const labels = items.filter((item) => item.spot.row === row).sort((a, b) => a.spot.x - b.spot.x);

			if (labels.length === 0) {
				continue;
			}

			const span = labels.reduce((sum, item) => sum + item.width, 0) + GAP * (labels.length - 1);
			const bound = Math.max(def.halfWidth, span / 2);
			half = Math.max(half, bound + 2);

			// Push labels right until none overlaps the one before, then back left from the row's right end.
			labels.forEach((item, index) => {
				const before = labels[index - 1];
				item.left = Math.max(item.left, before ? before.left + before.width + GAP : -bound);
			});

			for (let index = labels.length - 1; index >= 0; index -= 1) {
				const item = labels[index];
				const after = labels[index + 1];
				item.left = Math.min(item.left, (after ? after.left - GAP : bound) - item.width);
			}

			const tallest = Math.max(...labels.map((item) => item.height));

			if (row === 'top') {
				top = extent.top - CLEARANCE - tallest - 2;
			} else {
				bottom = extent.bottom + CLEARANCE + tallest + 2;
			}

			for (const { part, spot, width, height, left, titleLines, noteLines } of labels) {
				// The labels of a row line up on the edge that faces the drawing.
				const y = row === 'top' ? extent.top - CLEARANCE - height : extent.bottom + CLEARANCE;
				const from = {
					x: Math.min(Math.max(spot.x, left + 2), left + width - 2),
					y: row === 'top' ? y + height : y,
				};
				const length = Math.hypot(spot.x - from.x, spot.y - from.y) || 1;
				const ux = (spot.x - from.x) / length;
				const uy = (spot.y - from.y) / length;
				const to = { x: spot.x - ux * 2.6, y: spot.y - uy * 2.6 };
				const head = `${spot.x},${spot.y} ${to.x - uy * 1.3},${to.y + ux * 1.3} ${to.x + uy * 1.3},${to.y - ux * 1.3}`;
				callouts.push({ ...part, titleLines, noteLines, x: left, y, width, height, from, to, head });
			}
		}

		half = Math.max(half, MIN_HALF_WIDTH);
	const spare = Math.max(0, MIN_HEIGHT - (bottom - top)) / 2;
	top -= spare;
	bottom += spare;
	return { callouts, box: `${-half} ${top} ${half * 2} ${bottom - top}` };
	}

	const drawing = $derived(card ? layout(card.def, card.parts) : { callouts: [], box: '0 0 1 1' });
	const callouts = $derived(drawing.callouts);

	function go(next: number): void {
		if (next < 0 || next > cards.length || next === page) {
			return;
		}

		turning = true;
		page = next;
		// On a narrow screen the card scrolls: a new page starts at its top.
		window.scrollTo(0, 0);
		// The new page shows faded out for one frame, then fades in: a page turn without movement.
		requestAnimationFrame(() =>
			requestAnimationFrame(() => {
				turning = false;
			}),
		);
	}

	/**
	 * Fits a page's text to its page, without a scroll bar: the text shrinks, step by step, until it fits, down to
	 * half its size. It runs again on each page turn, when the page changes size, and once the fonts have loaded.
	 */
	function fit(node: HTMLElement, _page: number) {
		const content = node.firstElementChild as HTMLElement | null;
		const run = () => {
			if (!content) {
				return;
			}

			let scale = 1;
			content.style.zoom = '1';

			while (node.scrollHeight > node.clientHeight + 1 && scale > 0.5) {
				scale -= 0.04;
				content.style.zoom = String(scale);
			}
		};
		const resize = new ResizeObserver(run);
		resize.observe(node);
		void document.fonts.ready.then(run);
		run();
		return {
			update: () => requestAnimationFrame(run),
			destroy: () => resize.disconnect(),
		};
	}

	function testOnBench(moduleId: string): void {
		if (embedded) {
			const message: BenchTestMessage = { type: BENCH_TEST_MESSAGE, module: moduleId };
			window.parent.postMessage(message, window.location.origin);
			return;
		}

		window.location.href = `${publicUrl('bancada/')}?${BENCH_TEST_PARAM}=${encodeURIComponent(moduleId)}`;
	}

	onMount(() => {
		const keys = (event: KeyboardEvent) => {
			if (event.altKey || event.ctrlKey || event.metaKey) {
				return;
			}

			if (event.key === 'ArrowRight') {
				go(page + 1);
			} else if (event.key === 'ArrowLeft') {
				go(page - 1);
			}
		};

		window.addEventListener('keydown', keys);
		return () => window.removeEventListener('keydown', keys);
	});
</script>

{#snippet previous()}
	<button type="button" class="turn" aria-label="Página anterior" onclick={() => go(page - 1)}>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
	</button>
{/snippet}

{#snippet next()}
	{#if page < cards.length}
		<button type="button" class="turn next" aria-label="Próxima página" onclick={() => go(page + 1)}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
		</button>
	{/if}
{/snippet}

<main class="desk">
	<article class="book" class:turning aria-live="polite">
		{#if card}
			<section class="leaf left" aria-label="desenho do módulo">
				<div class="leaf-body">
				<p class="family"><span class="dot {card.def.family}"></span>{familyTitle(card.def)}</p>
				<h1>{card.def.name}</h1>
				<svg class="art" viewBox={drawing.box} role="img" aria-label={`desenho do módulo ${card.def.name}`}>
					<ModuleArt def={card.def} look={LIVE} />
					{#each callouts as callout (callout.spot)}
						<g>
							<line class="arrow-edge" x1={callout.from.x} y1={callout.from.y} x2={callout.to.x} y2={callout.to.y} />
							<line class="arrow" x1={callout.from.x} y1={callout.from.y} x2={callout.to.x} y2={callout.to.y} />
							<polygon class="arrow-head" points={callout.head} />
							<rect class="tag-shadow" x={callout.x + 0.8} y={callout.y + 0.8} width={callout.width} height={callout.height} />
							<rect class="tag" x={callout.x} y={callout.y} width={callout.width} height={callout.height} />
							{#each callout.titleLines as line, index (index)}
								<text class="tag-title" x={callout.x + PAD} y={callout.y + PAD + TITLE_SIZE * 0.8 + index * (TITLE_SIZE + LINE)}>{line}</text>
							{/each}
							{#each callout.noteLines as line, index (index)}
								<text
									class="tag-note"
									x={callout.x + PAD}
									y={callout.y + PAD + callout.titleLines.length * (TITLE_SIZE + LINE) + NOTE_SIZE * 0.8 + index * (NOTE_SIZE + LINE)}
								>{line}</text>
							{/each}
						</g>
					{/each}
				</svg>
				<ul class="visually-hidden">
					{#each card.parts as part (part.spot)}
						<li>{part.title}{part.note ? `: ${part.note}` : ''}</li>
					{/each}
				</ul>
				</div>
				<footer class="leaf-foot">
					{@render previous()}
					<button type="button" class="contents" onclick={() => go(0)}>sumário</button>
					<p class="folio">{page} / {cards.length}</p>
				</footer>
			</section>
			<section class="leaf right" aria-label="ficha">
				<div class="leaf-body fit" use:fit={page}>
				<div class="fit-content">
				{#each card.sections as section (section.title)}
					<h2>{section.title}</h2>
					{#each section.paragraphs as paragraph, index (index)}
						<p>{paragraph}</p>
					{/each}
				{/each}
				</div>
				</div>
				<footer class="leaf-foot">
					<button type="button" class="test" onclick={() => testOnBench(card.def.id)}>testar na bancada</button>
					{@render next()}
				</footer>
			</section>
		{:else}
			<section class="leaf left cover" aria-label="apresentação">
				<div class="leaf-body">
				<p class="family">sala Eletrônica</p>
				<h1>{book.title}</h1>
				{#each book.intro as paragraph, index (index)}
					<p>{paragraph}</p>
				{/each}
				</div>
			</section>
			<nav class="leaf right" aria-label="sumário">
				<div class="leaf-body fit" use:fit={page}>
				<div class="fit-content">
				<h2>Sumário</h2>
				<div class="index">
				{#each contents as family (family.id)}
					<div class="group">
					<h3><span class="dot {family.id}"></span>{family.title}</h3>
					<ul>
						{#each family.entries as entry (entry.card.id)}
							<li>
								<button type="button" class="entry" onclick={() => go(entry.page)}>
									<span>{entry.card.def.name}</span>
									<span class="leader" aria-hidden="true"></span>
									<span>{entry.page}</span>
								</button>
							</li>
						{/each}
					</ul>
					</div>
				{/each}
				</div>
				</div>
				</div>
				<footer class="leaf-foot">
					{@render next()}
				</footer>
			</nav>
		{/if}
	</article>
</main>

<style>
	.desk {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-height: 100dvh;
		background: var(--color-bg-editorial);
	}

	/* An open book that fills the whole screen, edge to edge: two pages and a spine down the middle. */
	.book {
		box-sizing: border-box;
		display: grid;
		grid-template-columns: 1fr 1fr;
		width: 100%;
		height: 100dvh;
		background: var(--color-white);
		transition: opacity var(--motion-duration-base) var(--motion-ease);
	}

	.book.turning {
		opacity: 0;
		transition: none;
	}

	/* A page: its body scrolls if it must, its foot with the buttons stays at the bottom. */
	.leaf {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}

	.leaf-body {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		overflow-y: auto;
		padding: var(--space-6) var(--space-6) var(--space-3);
	}

	/* A page whose text is fitted to it: no scroll bar. */
	.leaf-body.fit {
		overflow: hidden;
	}

	.leaf-foot {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-6) var(--space-5);
	}

	/* The contents in two columns, so the 17 entries fit one page. */
	.index {
		columns: 2;
		column-gap: var(--space-5);
	}

	.group {
		break-inside: avoid;
		padding-bottom: var(--space-4);
	}

	.group h3 {
		margin-top: 0;
	}

	/* The drawing's page is brand purple: the white board and the yellow labels stand out on it. */
	.left {
		background: var(--color-bg-brand);
		color: var(--color-fg-on-brand);
		border-right: var(--stroke-1) solid var(--color-border);
	}

	.left h1,
	.left .family,
	.left .folio {
		color: var(--color-fg-on-brand);
	}

	.cover .leaf-body {
		justify-content: center;
	}

	h1 {
		margin: 0 0 var(--space-4);
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: var(--text-heading-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-tight);
	}

	h2 {
		margin: 0 0 var(--space-2);
		color: var(--color-purple);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
		line-height: var(--leading-tight);
	}

	h2:not(:first-child) {
		margin-top: var(--space-5);
	}

	h3 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-4) 0 var(--space-1);
		color: var(--color-fg-strong);
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	p {
		margin: 0 0 var(--space-3);
	}

	.family {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-2);
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	/* The family colours of the bench's rail. */
	.dot {
		flex: none;
		width: 14px;
		height: 14px;
		border: var(--stroke-1) solid var(--color-border);
		border-radius: var(--radius-pill);
	}

	.dot.energia {
		background: var(--color-yellow);
	}

	.dot.entradas {
		background: var(--color-blue);
	}

	.dot.saidas {
		background: var(--color-purple);
	}

	.dot.acessorios {
		background: var(--color-white);
	}

	.art {
		flex: 1;
		width: 100%;
		min-height: 0;
	}

	/* The arrow is white with an ink edge, so it reads on the purple page and on the white board alike. */
	.arrow-edge {
		stroke: var(--color-ink);
		stroke-width: 1.5;
		stroke-linecap: round;
	}

	.arrow {
		stroke: var(--color-white);
		stroke-width: 0.6;
		stroke-linecap: round;
	}

	.arrow-head {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.45;
		stroke-linejoin: round;
	}

	.tag-shadow {
		fill: var(--color-ink);
	}

	.tag {
		fill: var(--color-yellow);
		stroke: var(--color-ink);
		stroke-width: 0.6;
	}

	.tag-title,
	.tag-note {
		fill: var(--color-ink);
		font-family: var(--font-subheading);
	}

	.tag-title {
		font-size: 4.7px;
		font-weight: var(--weight-bold);
	}

	.tag-note {
		font-size: 4px;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.folio {
		margin: 0 0 0 auto;
		font-size: var(--text-body-sm);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	button {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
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
		line-height: var(--leading-none);
		cursor: pointer;
		transition: transform var(--motion-duration-fast) var(--motion-ease);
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

	/* The contents' entries read as lines of a printed index, with a dotted leader to the page number. */
	.entry {
		display: flex;
		width: 100%;
		min-height: 30px;
		padding: 2px 0;
		font-size: var(--text-body-sm);
		background: none;
		border: 0;
		box-shadow: none;
		font-weight: var(--weight-regular);
		text-align: left;
	}

	.entry:hover:not(:disabled) {
		transform: none;
		text-decoration: underline;
	}

	.leader {
		flex: 1;
		margin: 0 var(--space-2);
		border-bottom: var(--stroke-1) dotted var(--color-fg);
		transform: translateY(-4px);
	}

	.test {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	/* Page turns: yellow, at the bottom of the pages, back on the left page and forward at the right page's corner. */
	.turn {
		width: 44px;
		padding: 0;
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	.turn.next {
		margin-left: auto;
	}

	.contents {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	.turn svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: square;
	}

	/* A short screen, such as a phone held sideways: the book stays open on two pages and fills the screen, with
	   tighter margins, smaller type and 32 px buttons. */
	@media (max-height: 500px) {
		.leaf-body {
			padding: var(--space-3) var(--space-4) var(--space-2);
		}

		.leaf-foot {
			padding: var(--space-1) var(--space-4) var(--space-3);
		}

		h1 {
			margin-bottom: var(--space-1);
			font-size: var(--text-heading-sm);
		}

		h2 {
			font-size: var(--text-body-md);
		}

		h2:not(:first-child) {
			margin-top: var(--space-3);
		}

		p {
			margin-bottom: var(--space-2);
			font-size: var(--text-body-sm);
			line-height: var(--leading-tight);
		}

		.family {
			margin-bottom: var(--space-1);
		}

		button {
			min-height: 32px;
			padding: var(--space-1) var(--space-3);
			font-size: var(--text-body-sm);
		}

		.turn {
			width: 32px;
		}

		.entry {
			min-height: 22px;
			padding: 0;
		}

		/* A family may run on into the next column, so the two columns come out even. */
		.group {
			break-inside: auto;
			padding-bottom: var(--space-2);
		}

		.group h3 {
			break-after: avoid;
		}
	}

	/* Narrow screens: the drawing above the text, one page that scrolls. */
	@media (max-width: 560px) {
		.book {
			grid-template-columns: 1fr;
			height: auto;
			min-height: 100dvh;
		}

		.leaf-body {
			overflow-y: visible;
			padding: var(--space-4) var(--space-4) var(--space-2);
		}

		.leaf-foot {
			padding: var(--space-2) var(--space-4) var(--space-4);
		}

		.left {
			border-right: 0;
			border-bottom: var(--stroke-1) solid var(--color-border);
		}

		.art {
			min-height: 160px;
			max-height: 220px;
		}

	}

	@media (prefers-reduced-motion: reduce) {
		.book,
		button {
			transition: none;
		}
	}
</style>
