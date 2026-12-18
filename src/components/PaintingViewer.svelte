<script lang="ts">
	import type { PaintingArt } from '../map/createMakerspaceGame';
	import { DOWNLOAD_SCALE, FRAME, WALL_GRAY, framedPainting, scaledPixels } from '../painting/galleryWall';

	/**
	 * A painting shown large, a room's corner painting or one from the gallery wall: in its wood frame on the gray
	 * wall, with a button that downloads the framed painting as a PNG (`DOWNLOAD_SCALE` pixels per square, hard edges).
	 */
	let { art }: { art: PaintingArt | null } = $props();

	/** The framed painting as a PNG data URL, shown and downloaded; null while it loads. */
	let framed = $state<string | null>(null);
	let download: HTMLAnchorElement | undefined = $state();
	/** `focus` was called before the painting had loaded: the button takes the keyboard once it shows. */
	let focusWanted = false;

	$effect(() => {
		const shown = art;
		framed = null;

		if (!shown) {
			return;
		}

		let cancelled = false;
		const picture = new Image();
		picture.src = shown.image;
		picture
			.decode()
			.then(() => {
				if (!cancelled) {
					const large = shown.framed ? scaledPixels(picture, FRAME.width, FRAME.height, DOWNLOAD_SCALE) : framedPainting(picture, DOWNLOAD_SCALE);
					framed = large.toDataURL('image/png');
				}
			})
			.catch(() => {
				// The wall stays empty; the frame on the map is unchanged.
			});

		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		if (download && focusWanted) {
			focusWanted = false;
			download.focus({ preventScroll: true });
		}
	});

	/** Moves the keyboard to the download button, once the painting shows. */
	export function focus(): void {
		if (download) {
			download.focus({ preventScroll: true });
		} else {
			focusWanted = true;
		}
	}
</script>

<div class="wall" style:--wall-gray={WALL_GRAY}>
	{#if framed && art}
		<img class="painting" src={framed} alt="quadro em pixel art" width={FRAME.width * DOWNLOAD_SCALE} height={FRAME.height * DOWNLOAD_SCALE} />
		<a class="download" bind:this={download} href={framed} download="{art.name}.png">
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
			</svg>
			baixar png
		</a>
	{/if}
</div>

<style>
	.wall {
		box-sizing: border-box;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-5);
		min-height: 0;
		padding: var(--space-6);
		background: var(--wall-gray);
	}

	/* The frame keeps its shape and its hard pixel edges at any size that fits the window. */
	.painting {
		display: block;
		flex: 0 1 auto;
		width: auto;
		height: auto;
		max-width: 100%;
		min-height: 0;
		max-height: 100%;
		object-fit: contain;
		image-rendering: pixelated;
		filter: drop-shadow(var(--space-2) var(--space-2) 0 rgba(13, 14, 18, 0.22));
	}

	.download {
		box-sizing: border-box;
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
		min-height: 44px;
		padding: 0 var(--space-4);
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
		text-decoration: none;
		white-space: nowrap;
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
	}

	.download svg {
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: square;
	}

	.download:hover {
		transform: translateY(var(--motion-hover-offset));
	}

	.download:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--stroke-2);
	}

	/* On a short screen the painting takes the height and the button stays beside it. */
	@media (max-height: 480px) {
		.wall {
			flex-direction: row;
			padding: var(--space-3);
		}
	}
</style>
