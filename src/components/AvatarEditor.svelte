<script lang="ts">
	import { onMount } from 'svelte';
	import { animationFor, composeAvatar, drawFrame } from '../avatar/compose';
	import { optionLabel } from '../avatar/labels';
	import { readAvatarSession, writeAvatarSession } from '../avatar/session';
	import { setShirtWorn } from '../embroidery/wornShirt';
	import type { AvatarConfig, AvatarManifest, AvatarOption, AvatarPalette } from '../avatar/types';
	import { defaultConfig, randomConfig, validateConfig, validateManifest, validatePalette } from '../avatar/validate';
	import { publicUrl } from '../lib/publicUrl';
	import ColorSwatches from './ColorSwatches.svelte';

	const turnOrder = ['down', 'left', 'up', 'right'];
	const participantLabels: Record<string, string> = {
		bald: 'Sem cabelo',
		shorts: 'Bermuda',
	};
	const styleGroups = [
		{ id: 'hair', colorId: 'hairColor', title: 'cabelo', colorLabel: 'Cor do cabelo' },
		{ id: 'top', colorId: 'topColor', title: 'roupa', colorLabel: 'Cor da roupa' },
		{ id: 'bottom', colorId: 'bottomColor', title: 'parte de baixo', colorLabel: 'Cor da parte de baixo' },
		{ id: 'shoes', colorId: 'shoeColor', title: 'calçado', colorLabel: 'Cor do calçado' },
	] as const;

	const mapHref = publicUrl('map/');

	let manifest = $state<AvatarManifest | null>(null);
	let palette = $state<AvatarPalette | null>(null);
	let config = $state<AvatarConfig | null>(null);
	let direction = $state('down');
	let motion = $state<'idle' | 'walk'>('idle');
	let reduceMotion = $state(false);
	let status = $state('');
	let composed = $state<HTMLCanvasElement | null>(null);
	let preview = $state<HTMLCanvasElement | null>(null);
	let request = 0;

	function assetUrl(relativePath: string): string {
		const manifestUrl = new URL(publicUrl('avatars/manifest.json'), window.location.href);
		return new URL(relativePath, manifestUrl).href;
	}

	function visibleLabel(id: string, fallback: string): string {
		return participantLabels[id] ?? optionLabel(id, fallback);
	}

	function swatchColor(source: AvatarManifest, colors: AvatarPalette, categoryId: string, option: AvatarOption): string | null {
		const category = source.categories[categoryId];
		const group = colors.palettes[category?.paletteGroup ?? ''];
		return group?.options[option.paletteOption ?? option.id]?.ramp.base ?? null;
	}

	function swatches(source: AvatarManifest, colors: AvatarPalette, categoryId: string) {
		return source.categories[categoryId].options.flatMap((option) => {
			const color = swatchColor(source, colors, categoryId, option);
			if (!color) {
				return [];
			}
			return [{ id: option.id, label: visibleLabel(option.id, option.label), color }];
		});
	}

	function hairVisible(source: AvatarManifest, current: AvatarConfig): boolean {
		const hair = source.categories.hair?.options.find((option) => option.id === current.hair);
		return Boolean(hair?.assets && Object.keys(hair.assets).length > 0);
	}

	function bottomVisible(source: AvatarManifest, current: AvatarConfig): boolean {
		return !source.compositionRules.hidesBottom.includes(current.top);
	}

	function glassesOn(source: AvatarManifest, current: AvatarConfig): boolean {
		const selected = source.categories.glasses?.options.find((option) => option.id === current.glasses);
		return Boolean(selected && !selected.noImage);
	}

	function choose(categoryId: string, value: string): void {
		if (!config || config[categoryId] === value) {
			return;
		}

		config = { ...config, [categoryId]: value };
	}

	function setGlasses(enabled: boolean): void {
		if (!manifest) {
			return;
		}

		const options = manifest.categories.glasses?.options ?? [];
		const enabledOption = options.find((option) => !option.noImage);
		const disabledOption = options.find((option) => option.noImage);

		if (!enabledOption || !disabledOption) {
			return;
		}

		choose('glasses', enabled ? enabledOption.id : disabledOption.id);
	}

	function turn(step: -1 | 1): void {
		if (!manifest) {
			return;
		}

		const available = turnOrder.filter((id) => manifest.directionOrder.includes(id));
		const sequence = available.length > 0 ? available : manifest.directionOrder;
		const index = Math.max(0, sequence.indexOf(direction));
		direction = sequence[(index + step + sequence.length) % sequence.length];
	}

	function toggleWalk(): void {
		motion = motion === 'walk' ? 'idle' : 'walk';
	}

	function randomize(): void {
		if (!manifest) {
			return;
		}

		config = randomConfig(manifest);
	}

	function persist(): void {
		if (!manifest || !palette || !config) {
			return;
		}

		// New clothes take off the knit top worn from the mannequin: it goes back to the mannequin.
		const before = readAvatarSession(manifest, palette);

		if (before && Object.keys(config).some((key) => before[key] !== config?.[key])) {
			setShirtWorn(false);
		}

		writeAvatarSession(manifest, palette, config);
	}

	onMount(() => {
		const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
		const syncMotion = (): void => {
			reduceMotion = motionQuery.matches;
		};
		syncMotion();
		motionQuery.addEventListener('change', syncMotion);

		let cancelled = false;

		async function start(): Promise<void> {
			const manifestUrl = publicUrl('avatars/manifest.json');
			const manifestResponse = await fetch(manifestUrl);

			if (!manifestResponse.ok) {
				throw new Error(`Manifest request failed with ${manifestResponse.status}.`);
			}

			const nextManifest = validateManifest(await manifestResponse.json());
			const paletteUrl = new URL(
				nextManifest.paletteFile ?? 'palette.json',
				new URL(manifestUrl, window.location.href),
			);
			const paletteResponse = await fetch(paletteUrl);

			if (!paletteResponse.ok) {
				throw new Error(`Palette request failed with ${paletteResponse.status}.`);
			}

			const nextPalette = validatePalette(await paletteResponse.json());
			const restored = readAvatarSession(nextManifest, nextPalette);
			const nextConfig = restored ?? defaultConfig(nextManifest);
			validateConfig(nextManifest, nextPalette, nextConfig);

			if (cancelled) {
				return;
			}

			manifest = nextManifest;
			palette = nextPalette;
			direction = nextManifest.directionOrder[0] ?? 'down';
			config = nextConfig;
		}

		start().catch((error: unknown) => {
			console.error(error);
			if (!cancelled) {
				status = 'Não foi possível carregar o avatar.';
			}
		});

		return () => {
			cancelled = true;
			motionQuery.removeEventListener('change', syncMotion);
		};
	});

	$effect(() => {
		if (!manifest || !palette || !config) {
			return;
		}

		const currentManifest = manifest;
		const currentPalette = palette;
		const currentConfig = config;
		const current = ++request;

		let active = true;

		composeAvatar(currentManifest, currentPalette, currentConfig, assetUrl)
			.then((sheet) => {
				if (active && current === request) {
					composed = sheet;
				}
			})
			.catch((error: unknown) => {
				console.error(error);
				if (active && current === request) {
					status = 'Não foi possível compor o avatar.';
				}
			});

		return () => {
			active = false;
		};
	});

	$effect(() => {
		if (!manifest || !composed || !preview) {
			return;
		}

		const frames = animationFor(manifest, direction, motion).frames;
		const sheet = composed;
		const canvas = preview;
		const currentManifest = manifest;
		const currentMotion = motion;
		const paused = reduceMotion;
		let index = 0;

		const paint = (): void => {
			drawFrame(canvas, sheet, currentManifest, frames[index] ?? frames[0]);
		};

		paint();

		if (paused || currentMotion === 'idle' || frames.length < 2) {
			return;
		}

		const frameRate = animationFor(currentManifest, direction, currentMotion).frameRate;
		const timer = window.setInterval(() => {
			index = (index + 1) % frames.length;
			paint();
		}, 1000 / frameRate);

		return () => {
			window.clearInterval(timer);
		};
	});
</script>

<main class="editor">
	<div class="sheet">
		<header>
			<p class="wordmark">beta kit</p>
			<h1>crie seu avatar</h1>
		</header>

		{#if status}
			<p class="status" role="alert">{status}</p>
		{/if}

		{#if manifest && palette && config}
			<div class="columns">
				<section class="preview" aria-label="Prévia do avatar">
					<div
						class="stage"
						style:--frame-w="{manifest.frameWidth}px"
						style:--frame-h="{manifest.frameHeight}px"
					>
						<canvas bind:this={preview} aria-label="Seu avatar"></canvas>
					</div>
					<div class="tools">
						<button type="button" aria-label="Girar para a esquerda" onclick={() => turn(1)}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path fill="currentColor" d="M16 7h-6V3L4 12l6 9v-4h6z" />
							</svg>
						</button>
						<button type="button" aria-label="Girar para a direita" onclick={() => turn(-1)}>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path fill="currentColor" d="M8 7h6V3l6 9-6 9v-4H8z" />
							</svg>
						</button>
						<button
							type="button"
							aria-pressed={motion === 'walk'}
							aria-label={motion === 'walk' ? 'Parar a caminhada' : 'Mostrar caminhada'}
							onclick={toggleWalk}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path fill="currentColor" d="M3 14h7v2H5v3H3zm10-7h7v2h-5v3h-2z" />
							</svg>
						</button>
					</div>
					<button class="secondary" type="button" onclick={randomize}>
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<path
								fill="currentColor"
								fill-rule="evenodd"
								d="M1 1h14v14H1zm3 3h2v2H4zm6 0h2v2h-2zM7 7h2v2H7zM4 10h2v2H4zm6 0h2v2h-2z"
							/>
						</svg>
						<span>sortear</span>
					</button>
				</section>

				<div class="controls">
					<div class="groups">
						<section class="group">
							<h2 id="skin-heading">tom de pele</h2>
							<ColorSwatches
								name="avatar-skin"
								labelId="skin-heading"
								options={swatches(manifest, palette, 'skin')}
								value={config.skin}
								onSelect={(id) => choose('skin', id)}
							/>
						</section>

						{#each styleGroups as group (group.id)}
							{#if group.id !== 'bottom' || bottomVisible(manifest, config)}
								<section class="group">
									<h2 id="{group.id}-heading">{group.title}</h2>
									<label class="style">
										<select
											aria-labelledby="{group.id}-heading"
											value={config[group.id]}
											onchange={(event) => choose(group.id, event.currentTarget.value)}
										>
											{#each manifest.categories[group.id].options as option (option.id)}
												<option value={option.id}>{visibleLabel(option.id, option.label)}</option>
											{/each}
										</select>
									</label>
									{#if group.id !== 'hair' || hairVisible(manifest, config)}
										<ColorSwatches
											name="avatar-{group.colorId}"
											label={group.colorLabel}
											options={swatches(manifest, palette, group.colorId)}
											value={config[group.colorId]}
											onSelect={(id) => choose(group.colorId, id)}
										/>
									{/if}
								</section>
							{/if}
						{/each}

						<label class="glasses">
							<input
								type="checkbox"
								checked={glassesOn(manifest, config)}
								onchange={(event) => setGlasses(event.currentTarget.checked)}
							/>
							<span>Óculos</span>
						</label>
					</div>

					<a class="enter" href={mapHref} onclick={persist}>
						<span>entrar no makerspace</span>
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<path fill="currentColor" d="M2 7h8V5l4 3-4 3V9H2z" />
						</svg>
					</a>
				</div>
			</div>
		{/if}
	</div>
</main>

<style>
	.editor {
		box-sizing: border-box;
		min-height: 100dvh;
		display: grid;
		place-items: center;
		overflow-x: clip;
		padding:
			max(var(--space-4), env(safe-area-inset-top))
			max(var(--space-4), env(safe-area-inset-right))
			max(var(--space-4), env(safe-area-inset-bottom))
			max(var(--space-4), env(safe-area-inset-left));
		background: var(--color-bg-brand);
		color: var(--color-fg-strong);
	}

	.sheet {
		box-sizing: border-box;
		width: min(100%, 60rem);
		max-height: calc(100dvh - var(--space-4) * 2);
		overflow: auto;
		padding: var(--space-5);
		background: var(--color-bg-editorial);
		border: var(--stroke-2) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard);
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4) var(--space-5);
		margin-bottom: var(--space-4);
	}

	.wordmark {
		margin: 0;
		padding: var(--space-2) var(--space-4);
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-wordmark);
		font-size: var(--text-heading-sm);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
	}

	h1 {
		margin: 0;
		color: var(--color-fg-strong);
		font-family: var(--font-display);
		font-size: var(--text-heading-lg);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	.status {
		margin: 0 0 var(--space-4);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(16rem, 20rem) minmax(16rem, 1fr);
		gap: var(--space-6);
		align-items: start;
	}

	.preview,
	.controls,
	.groups {
		min-width: 0;
	}

	.stage {
		display: grid;
		place-items: center;
		padding: var(--space-4);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
	}

	canvas {
		display: block;
		width: calc(var(--frame-w) * 6);
		height: calc(var(--frame-h) * 6);
		image-rendering: pixelated;
	}

	.tools {
		display: flex;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}

	.tools button,
	.secondary,
	.enter {
		box-sizing: border-box;
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
		cursor: pointer;
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
	}

	.tools button {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		background: var(--color-white);
		color: var(--color-fg-strong);
	}

	.tools button[aria-pressed='true'] {
		background: var(--color-ink);
		color: var(--color-white);
	}

	.tools svg,
	.secondary svg,
	.enter svg {
		width: var(--space-5);
		height: var(--space-5);
		display: block;
	}

	.secondary {
		width: 100%;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: 44px;
		margin-top: var(--space-3);
		padding: var(--space-3) var(--space-4);
		background: var(--color-bg-editorial);
		color: var(--color-fg-strong);
		font-size: var(--text-body-md);
	}

	.controls {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.groups {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.group h2,
	.glasses span {
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-regular);
		letter-spacing: var(--tracking-label);
		line-height: var(--leading-none);
		text-transform: uppercase;
	}

	.group h2 {
		margin: 0 0 var(--space-1);
	}

	.style {
		display: block;
		margin-bottom: var(--space-1);
	}

	select {
		box-sizing: border-box;
		width: 100%;
		min-height: 44px;
		padding: 0 var(--space-8) 0 var(--space-3);
		appearance: none;
		background-color: var(--color-white);
		background-image:
			linear-gradient(45deg, transparent 50%, var(--color-ink) 50%),
			linear-gradient(135deg, var(--color-ink) 50%, transparent 50%);
		background-position:
			calc(100% - 22px) 50%,
			calc(100% - 16px) 50%;
		background-size: 6px 6px, 6px 6px;
		background-repeat: no-repeat;
		color: var(--color-fg-strong);
		border: var(--stroke-1) solid var(--color-border);
		border-radius: var(--radius-none);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
	}

	.glasses {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 44px;
		width: fit-content;
		color: var(--color-fg-strong);
		cursor: pointer;
	}

	.glasses input {
		width: 22px;
		height: 22px;
		margin: 0;
		accent-color: var(--color-ink);
	}

	.enter {
		align-self: flex-end;
		display: inline-flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 48px;
		padding: var(--space-3) var(--space-5);
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		font-size: var(--text-body-lg);
		text-decoration: none;
	}

	.tools button:hover,
	.secondary:hover,
	.enter:hover {
		transform: translateY(var(--motion-hover-offset));
		box-shadow: var(--shadow-hard);
	}

	.tools button:active,
	.secondary:active,
	.enter:active {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	.tools button:focus-visible,
	.secondary:focus-visible,
	.enter:focus-visible,
	select:focus-visible,
	.glasses:focus-within {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-2);
	}

	@media (orientation: portrait) {
		.editor {
			place-items: start center;
		}

		.sheet {
			max-height: none;
			overflow: visible;
		}

		.columns {
			grid-template-columns: 1fr;
		}

		.preview {
			position: sticky;
			top: 0;
			z-index: 1;
			padding-bottom: var(--space-3);
			background: var(--color-bg-editorial);
		}

		.stage {
			min-height: 0;
		}

		canvas {
			width: calc(var(--frame-w) * 4);
			height: calc(var(--frame-h) * 4);
		}

		h1 {
			font-size: var(--text-heading-md);
		}
	}

	@media (max-width: 360px) {
		canvas {
			width: calc(var(--frame-w) * 3);
			height: calc(var(--frame-h) * 3);
		}
	}

	@media (orientation: landscape) and (max-height: 520px) {
		.editor {
			height: 100dvh;
			overflow: hidden;
		}

		.sheet {
			display: flex;
			flex-direction: column;
			height: calc(100dvh - var(--space-3) * 2);
			max-height: calc(100dvh - var(--space-3) * 2);
			overflow: hidden;
		}

		header {
			margin-bottom: var(--space-3);
		}

		h1 {
			font-size: var(--text-heading-md);
		}

		.columns {
			flex: 1;
			min-height: 0;
			overflow: hidden;
			align-items: stretch;
			grid-template-rows: minmax(0, 1fr);
			grid-template-columns: minmax(12rem, 16rem) minmax(0, 1fr);
		}

		.preview,
		.controls {
			min-height: 0;
			overflow: auto;
		}

		canvas {
			width: calc(var(--frame-w) * 3);
			height: calc(var(--frame-h) * 3);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tools button,
		.secondary,
		.enter {
			transition: none;
		}

		.tools button:hover,
		.secondary:hover,
		.enter:hover,
		.tools button:active,
		.secondary:active,
		.enter:active {
			transform: none;
		}
	}
</style>
