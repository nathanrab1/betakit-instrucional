<script lang="ts">
	import { tick } from 'svelte';
	import { markPart } from '../badges/badgeStore';

	/**
	 * The tutorial the totem left of the entrance opens: ten pages, each a small drawing, a short text and an example to
	 * try. A page tells only the way of the device in use: touch (a coarse pointer) or mouse and keyboard. The texts are
	 * fixed here, so the few `<kbd>` keys in them are rendered as markup.
	 */
	type Props = { open: boolean; onclose: () => void };
	let { open, onclose }: Props = $props();

	type Art = 'hello' | 'walk' | 'goto' | 'use' | 'garden' | 'copa' | 'make' | 'rooms' | 'zoom' | 'tips';
	type Page = {
		title: string;
		art: Art;
		/** Paragraphs for mouse and keyboard; `touch` replaces them on a touch screen. */
		desk: string[];
		touch?: string[];
		/** Something to try, for mouse and keyboard; `tryTouch` replaces it on a touch screen. */
		example: string;
		exampleTouch?: string;
	};

	const PAGES: Page[] = [
		{
			title: 'Boas-vindas!',
			art: 'hello',
			desk: [
				'Este é o makerspace do beta kit: uma casa com salas de fazer coisas e um jardim em volta.',
				'O personagem de roupa roxa é você. Ande, entre nas salas e mexa nos objetos.',
			],
			example: 'Passe as páginas com “próximo” ou com as setas ← e →.',
			exampleTouch: 'Passe as páginas com “próximo” e “voltar”.',
		},
		{
			title: 'Andar',
			art: 'walk',
			desk: ['Segure as setas do teclado, ou W A S D. Duas teclas juntas andam na diagonal.'],
			touch: [
				'Encoste o dedo na tela e arraste: aparece um joystick onde você encostou.',
				'O personagem anda para o lado que você puxar. Solte o dedo para parar.',
			],
			example: 'Feche o tutorial e ande até a árvore, aqui embaixo.',
			exampleTouch: 'Feche o tutorial e arraste o dedo para baixo até chegar à árvore.',
		},
		{
			title: 'Ir até um lugar',
			art: 'goto',
			desk: [
				'Clique no chão: o personagem caminha sozinho até lá, desviando das paredes e dos móveis.',
				'Uma bolinha amarela marca o destino. Se ela ficar preta e sumir, não dá para chegar lá. Uma seta do teclado cancela o caminho.',
			],
			touch: [
				'Toque no chão: o personagem caminha sozinho até lá, desviando das paredes e dos móveis.',
				'Uma bolinha amarela marca o destino. Se ela ficar preta e sumir, não dá para chegar lá. Tocar no personagem para o caminho.',
			],
			example: 'Clique na porta da casa, logo ao lado deste totem.',
			exampleTouch: 'Toque na porta da casa, logo ao lado deste totem.',
		},
		{
			title: 'Interagir',
			art: 'use',
			desk: [
				'Chegue perto de um objeto. Quando ele brilha e aparece uma flechinha amarela em cima, dá para usar.',
				'Aperte <kbd>E</kbd> ou clique no botão amarelo que aparece embaixo, à esquerda. Clicar direto no objeto também funciona: o personagem vai até ele.',
			],
			touch: [
				'Chegue perto de um objeto. Quando ele brilha e aparece uma flechinha amarela em cima, dá para usar.',
				'Toque no botão amarelo que aparece embaixo, à esquerda. Tocar direto no objeto também funciona: o personagem vai até ele.',
			],
			example: 'Foi assim que você abriu este tutorial: o totem brilhou e apareceu “ver o tutorial”.',
		},
		{
			title: 'No jardim',
			art: 'garden',
			desk: [
				'<b>A árvore:</b> “regar a árvore” traz o regador. Depois de três regadas nascem maçãs, e aí dá para “comer uma maçã”.',
				'<b>Os passarinhos:</b> perto deles, “dar comida” joga sementes. Eles vêm comer e mostram corações.',
			],
			example: 'Regue a árvore três vezes e coma uma maçã: são quatro mordidas.',
		},
		{
			title: 'Na Sala / Cozinha',
			art: 'copa',
			desk: [
				'É a sala do meio da casa: todas as outras salas têm porta para ela.',
				'<b>Máquina de café:</b> “tomar um café” serve uma xícara. <b>Televisão:</b> “jogar videogame” senta você no sofá para jogar.',
				'<b>O gatinho:</b> ele anda pela casa toda, dorme e às vezes sai correndo. Quando você está na sala Papelão, ele entra na caixa de papelão. Perto dele, “fazer carinho”.',
			],
			example: 'Entre pela porta da casa e tome um café no balcão.',
		},
		{
			title: 'Nas salas de fazer',
			art: 'make',
			desk: [
				'<b>Eletrônica:</b> “usar a bancada” para montar circuitos com os módulos do beta kit, e “abrir o gaveteiro” para ler as fichas dos módulos.',
				'<b>Laser:</b> “usar o computador” para montar peças e cortar. <b>Criatividade:</b> “pintar” no cavalete e pendurar o quadro na parede, ou “fazer batidas” no sintetizador.',
			],
			example: 'Vá até a Eletrônica, abra o gaveteiro e depois teste um módulo na bancada.',
		},
		{
			title: 'Trocar de sala',
			art: 'rooms',
			desk: [
				'Passe pelas portas para ir de uma sala a outra.',
				'O botão “mapa”, embaixo, à direita, mostra a casa em miniatura, com o símbolo de cada sala: toque numa sala, ou no Jardim, para ir direto até lá. “ver tudo” mostra o Mapa Geral.',
			],
			example: 'Abra o “mapa” e toque na paleta da Criatividade.',
		},
		{
			title: 'Câmera e zoom',
			art: 'zoom',
			desk: [
				'<b>+</b> e <b>−</b> aproximam e afastam, e a rodinha do mouse também. O zoom vai sempre em direção ao personagem.',
				'Arraste o mapa com o mouse para olhar em volta; ao andar, a câmera volta a seguir você. <kbd>Esc</kbd> mostra o Mapa Geral.',
			],
			touch: [
				'<b>+</b> e <b>−</b> aproximam e afastam, e a pinça com dois dedos também. O zoom vai sempre em direção ao personagem.',
				'A câmera segue você enquanto anda. “ver tudo”, no “mapa”, mostra a casa toda.',
			],
			example: 'Aperte + duas vezes e veja o personagem de pertinho.',
		},
		{
			title: 'Dicas',
			art: 'tips',
			desk: [
				'Toda janela fecha no <b>X</b> roxo, no alto, ou com <kbd>Esc</kbd>.',
				'Esqueceu algo? Volte a este totem, ao lado da porta, e abra o tutorial de novo.',
			],
			touch: [
				'Toda janela fecha no <b>X</b> roxo, no alto.',
				'Use o celular deitado: em pé, o mapa pede para girar. Esqueceu algo? Volte a este totem, ao lado da porta.',
			],
			example: 'Agora é com você: bom passeio pelo makerspace!',
		},
	];

	let dialog: HTMLDialogElement | undefined = $state();
	let next: HTMLButtonElement | undefined = $state();
	let index = $state(0);
	let touch = $state(false);
	const page = $derived(PAGES[index]);
	const last = $derived(index === PAGES.length - 1);

	// Reaching the last page earns the badge "Primeiros passos".
	$effect(() => {
		if (open && last) {
			markPart('tutorial');
		}
	});

	$effect(() => {
		if (!dialog) {
			return;
		}

		if (open && !dialog.open) {
			index = 0;
			touch = window.matchMedia('(pointer: coarse)').matches;
			dialog.showModal();
			void tick().then(() => next?.focus());
		} else if (!open && dialog.open) {
			dialog.close();
		}
	});

	function go(step: number): void {
		const target = index + step;

		if (target >= PAGES.length) {
			dialog?.close();
			return;
		}

		index = Math.max(0, target);
	}

	function onkeydown(event: KeyboardEvent): void {
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			go(1);
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			go(-1);
		}
	}
</script>

<dialog class="tutorial" bind:this={dialog} aria-labelledby="tutorial-title" {onclose} {onkeydown}>
	<header class="bar">
		<h2 id="tutorial-title">como usar o makerspace</h2>
		<button type="button" class="close" aria-label="Fechar" onclick={() => dialog?.close()}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		</button>
	</header>

	<div class="page" aria-live="polite">
		<div class="art" aria-hidden="true">
			<svg viewBox="0 0 96 80">
				{#if page.art === 'hello'}
					<rect x="38" y="12" width="20" height="18" class="hair" />
					<rect x="40" y="20" width="16" height="12" class="skin" />
					<rect x="36" y="32" width="24" height="24" class="purple" />
					<rect x="40" y="56" width="7" height="16" class="jeans" />
					<rect x="49" y="56" width="7" height="16" class="jeans" />
					<path d="M64 20l6-6M68 30h8M64 40l6 6" class="ink" />
				{:else if page.art === 'walk' && !touch}
					<rect x="36" y="14" width="24" height="22" class="key" />
					<rect x="8" y="40" width="24" height="22" class="key" />
					<rect x="36" y="40" width="24" height="22" class="key" />
					<rect x="64" y="40" width="24" height="22" class="key" />
					<path d="M48 20v10M43 25l5-5 5 5" class="ink" />
					<path d="M26 51H14M19 46l-5 5 5 5" class="ink" />
					<path d="M48 46v10M43 51l5 5 5-5" class="ink" />
					<path d="M70 51h12M77 46l5 5-5 5" class="ink" />
				{:else if page.art === 'walk'}
					<circle cx="44" cy="40" r="30" class="ring" />
					<circle cx="62" cy="28" r="12" class="yellow" />
					<path d="M78 14l8-6M80 8h6v6" class="ink" />
				{:else if page.art === 'goto'}
					<path d="M18 60c10-26 34-34 58-30" class="dash" />
					<rect x="10" y="44" width="16" height="22" class="purple" />
					<rect x="12" y="34" width="12" height="10" class="hair" />
					<ellipse cx="78" cy="30" rx="8" ry="5" class="yellow" />
					<ellipse cx="78" cy="62" rx="6" ry="4" class="dark" />
					<path d="M70 72l16-16M70 56l16 16" class="ink thin" />
				{:else if page.art === 'use'}
					<path d="M38 4h20l-10 12z" class="yellow" />
					<rect x="26" y="22" width="44" height="40" class="glow" />
					<rect x="32" y="28" width="32" height="28" class="purple" />
					<path d="M38 38h20M38 46h12" class="white" />
					<rect x="8" y="66" width="34" height="12" class="yellow" />
				{:else if page.art === 'garden'}
					<circle cx="30" cy="30" r="20" class="leaf" />
					<rect x="26" y="48" width="8" height="20" class="wood" />
					<circle cx="22" cy="26" r="4" class="apple" />
					<circle cx="36" cy="36" r="4" class="apple" />
					<path d="M60 56c0-6 4-10 10-10s10 4 10 10z" class="blue" />
					<path d="M80 52l6 2-6 2z" class="yellow" />
					<path d="M60 22c-3-4-9-1-6 4l6 6 6-6c3-5-3-8-6-4z" class="apple" />
				{:else if page.art === 'copa'}
					<rect x="8" y="22" width="30" height="40" class="dark" />
					<rect x="14" y="30" width="18" height="12" class="key" />
					<path d="M16 50h14v10H16z" class="key" />
					<rect x="48" y="20" width="40" height="28" class="dark" />
					<rect x="52" y="24" width="32" height="20" class="screen" />
					<path d="M56 38h8v-8h10" class="ink thin" />
					<rect x="48" y="56" width="40" height="14" class="blue" />
				{:else if page.art === 'make'}
					<rect x="6" y="40" width="40" height="30" class="key" />
					<rect x="12" y="48" width="10" height="8" class="blue" />
					<rect x="28" y="48" width="12" height="8" class="yellow" />
					<path d="M22 52h6" class="ink thin" />
					<path d="M60 70l10-46 10 46M64 52h12" class="woodline" />
					<rect x="58" y="20" width="24" height="26" class="key" />
					<path d="M62 40c4-8 8 2 12-6 2-4 4-2 4 0" class="paint" />
					<path d="M10 14l8 8M18 14l-8 8" class="ink thin" />
					<path d="M26 10h14v14H26z" class="purple" />
				{:else if page.art === 'rooms'}
					<rect x="30" y="52" width="60" height="22" class="yellow" />
					<path d="M36 58l4-2 4 2 4-2v10l-4 2-4-2-4 2zM40 56v10M44 58v10" class="ink thin" />
					<text x="52" y="67" class="label">mapa</text>
					<rect x="6" y="8" width="56" height="38" class="key" />
					<path d="M6 27h56M26 8v38M44 8v19" class="ink thin" />
					<rect x="12" y="14" width="8" height="8" class="purple" />
					<rect x="31" y="32" width="8" height="8" class="yellow" />
				{:else if page.art === 'zoom'}
					<rect x="6" y="48" width="24" height="24" class="yellow" />
					<rect x="6" y="18" width="24" height="24" class="yellow" />
					<path d="M12 30h12M18 24v12M12 60h12" class="ink" />
					<rect x="58" y="34" width="12" height="10" class="hair" />
					<rect x="56" y="44" width="16" height="16" class="purple" />
					<path d="M44 20l8 8M84 20l-8 8M44 76l8-8M84 76l-8-8" class="ink" />
				{:else}
					<rect x="10" y="14" width="76" height="52" class="key" />
					<rect x="10" y="14" width="76" height="14" class="yellow" />
					<rect x="70" y="14" width="16" height="14" class="purple" />
					<path d="M74 17l8 8M82 17l-8 8" class="white" />
					<path d="M22 42h40M22 52h28" class="ink thin" />
				{/if}
			</svg>
		</div>

		<div class="text">
			<h3>{page.title}</h3>
			{#each touch && page.touch ? page.touch : page.desk as paragraph, i (i)}
				<p>{@html paragraph}</p>
			{/each}
			<p class="try"><span>experimente</span> {touch && page.exampleTouch ? page.exampleTouch : page.example}</p>
		</div>
	</div>

	<footer class="nav">
		<button type="button" onclick={() => go(-1)} disabled={index === 0}>voltar</button>
		<div class="dots" aria-label="página {index + 1} de {PAGES.length}" role="img">
			{#each PAGES as _, i (i)}
				<span class:on={i === index}></span>
			{/each}
		</div>
		<button type="button" class="next" bind:this={next} onclick={() => go(1)}>
			{last ? 'fechar' : 'próximo'}
		</button>
	</footer>
</dialog>

<style>
	.tutorial {
		box-sizing: border-box;
		width: min(640px, calc(100vw - 2 * var(--space-6)));
		max-height: calc(100dvh - 2 * var(--space-4));
		margin: auto;
		padding: 0;
		overflow: auto;
		background: var(--color-bg-editorial);
		color: var(--color-fg);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard);
		font-family: var(--font-body);
	}

	.tutorial::backdrop {
		background: color-mix(in srgb, var(--color-ink) 55%, transparent);
	}

	.bar {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border-bottom: var(--stroke-button) solid var(--color-border);
	}

	.bar h2 {
		margin: 0;
		padding: 0 var(--space-4);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
	}

	.close {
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
		border-radius: var(--radius-none);
		cursor: pointer;
	}

	.close svg {
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: square;
	}

	.page {
		display: grid;
		grid-template-columns: 120px 1fr;
		gap: var(--space-5);
		align-items: center;
		/* Room for the longest page, so the dialog keeps its size as the pages turn. */
		min-height: 260px;
		padding: var(--space-5);
	}

	.art svg {
		display: block;
		width: 120px;
		height: 100px;
		overflow: visible;
	}

	.art :global(*) {
		stroke-linejoin: round;
	}

	.art .key {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 3;
	}

	.art .ink {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 3;
		stroke-linecap: square;
	}

	.art .thin {
		stroke-width: 2;
	}

	.art .white {
		fill: none;
		stroke: var(--color-white);
		stroke-width: 3;
		stroke-linecap: square;
	}

	.art .dash {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-dasharray: 4 4;
	}

	.art .ring {
		fill: color-mix(in srgb, var(--color-white) 60%, transparent);
		stroke: var(--color-ink);
		stroke-width: 4;
	}

	.art .yellow,
	.art .purple,
	.art .blue,
	.art .dark,
	.art .hair,
	.art .skin,
	.art .jeans,
	.art .leaf,
	.art .wood,
	.art .apple,
	.art .screen {
		stroke: var(--color-ink);
		stroke-width: 3;
	}

	.art .yellow {
		fill: var(--color-yellow);
	}

	.art .purple {
		fill: var(--color-purple);
	}

	.art .blue {
		fill: var(--color-blue);
	}

	.art .dark {
		fill: var(--color-gray);
	}

	.art .hair {
		fill: #3a2a20;
	}

	.art .skin {
		fill: #c98a5e;
	}

	.art .jeans {
		fill: #2b3a5c;
	}

	.art .leaf {
		fill: #5cc46e;
	}

	.art .wood {
		fill: #a8703a;
	}

	.art .woodline {
		fill: none;
		stroke: #a8703a;
		stroke-width: 4;
	}

	.art .apple {
		fill: #e0403a;
		stroke-width: 2;
	}

	.art .screen {
		fill: #dde8ff;
		stroke-width: 2;
	}

	.art .paint {
		fill: none;
		stroke: var(--color-purple);
		stroke-width: 3;
	}

	.art .glow {
		fill: color-mix(in srgb, var(--color-yellow) 45%, transparent);
	}

	.art .label {
		font-family: var(--font-subheading);
		font-size: 10px;
		font-weight: var(--weight-bold);
		fill: var(--color-ink);
	}

	.art .small {
		font-size: 8px;
		font-weight: var(--weight-regular);
	}

	.text h3 {
		margin: 0 0 var(--space-2);
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: var(--text-heading-sm);
		font-weight: var(--weight-bold);
		line-height: var(--leading-tight);
	}

	.text p {
		margin: 0 0 var(--space-2);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	.text :global(b) {
		color: var(--color-fg-strong);
	}

	.text :global(kbd) {
		display: inline-block;
		padding: 0 var(--space-1);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
		line-height: var(--leading-tight);
	}

	/* The example to try: a white note with a yellow tag. */
	.text .try {
		margin: var(--space-3) 0 0;
		padding: var(--space-2) var(--space-3);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
		color: var(--color-fg-strong);
	}

	.try span {
		display: inline-block;
		margin-right: var(--space-1);
		padding: 0 var(--space-1);
		background: var(--color-bg-highlight);
		border: var(--stroke-1) solid var(--color-border);
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
	}

	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: 0 var(--space-5) var(--space-5);
	}

	.nav button {
		min-width: 104px;
		padding: var(--space-2) var(--space-4);
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	.nav button:disabled {
		visibility: hidden;
	}

	.nav .next {
		background: var(--color-bg-brand);
		color: var(--color-fg-on-brand);
	}

	.nav button:focus-visible,
	.close:focus-visible {
		outline: var(--stroke-2) solid var(--color-ink);
		outline-offset: 2px;
	}

	.dots {
		display: flex;
		gap: 6px;
	}

	.dots span {
		width: 10px;
		height: 10px;
		background: var(--color-white);
		border: 2px solid var(--color-ink);
	}

	.dots span.on {
		background: var(--color-purple);
	}

	/* On a short phone screen the page is tighter, with a smaller drawing; the dialog scrolls if it must. */
	@media (max-height: 480px) {
		.tutorial {
			width: min(720px, calc(100vw - 2 * var(--space-4)));
		}

		.page {
			grid-template-columns: 84px 1fr;
			gap: var(--space-4);
			min-height: 0;
			padding: var(--space-3) var(--space-4);
		}

		.art svg {
			width: 84px;
			height: 70px;
		}

		.text h3 {
			font-size: var(--text-body-lg);
			margin-bottom: var(--space-1);
		}

		.text p {
			font-size: var(--text-body-sm);
			line-height: var(--leading-tight);
			margin-bottom: var(--space-1);
		}

		.text .try {
			margin-top: var(--space-2);
			padding: var(--space-1) var(--space-2);
		}

		.nav {
			padding: 0 var(--space-4) var(--space-3);
		}

		.nav button {
			min-width: 88px;
			padding: var(--space-1) var(--space-3);
			font-size: var(--text-body-sm);
		}

		.close {
			width: var(--space-6);
			height: var(--space-6);
		}
	}
</style>
