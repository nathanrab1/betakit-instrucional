<script lang="ts">
	import { onMount } from 'svelte';
	import { BADGES, MAGNET_SIZE } from '../badges/badges';
	import { earnedBadges, onBadgesEarned } from '../badges/badgeStore';
	import { publicUrl } from '../lib/publicUrl';

	/** The badges earned, and the magnet picked on the door, whose name shows under it. */
	let earned = $state(new Set<string>());
	let picked: number | null = $state(null);
	const sheet = publicUrl('badges/magnets.png');
	/** Each magnet sits a little crooked on the door, always the same way. */
	const tilt = BADGES.map((_, index) => ((index * 37) % 11) - 5);
	const pickedBadge = $derived(picked === null ? null : BADGES[picked]);

	onMount(() => {
		earned = earnedBadges();
		// A badge earned while the door is open (in another of the site's pages) shows at once.
		const stop = onBadgesEarned(() => {
			earned = earnedBadges();
		});
		const onStorage = () => {
			earned = earnedBadges();
		};
		window.addEventListener('storage', onStorage);
		return () => {
			stop();
			window.removeEventListener('storage', onStorage);
		};
	});
</script>

<div class="fridge">
	<main>
		<div class="bar">
			<h1>geladeira</h1>
			<div class="box">
				<span class="label">insígnias</span>
				<span class="value">{earned.size} de {BADGES.length}</span>
			</div>
		</div>
		<div class="stage">
			<!-- The fridge's top door, up close: one place for each badge, its magnet once earned, a "?" until then. -->
			<div class="door" style="--sheet: url({sheet}); --count: {BADGES.length}; --cell: {MAGNET_SIZE};">
				<ul aria-label="insígnias da geladeira">
					{#each BADGES as badge, index (badge.id)}
						{@const has = earned.has(badge.id)}
						<li>
							<button
								type="button"
								class:magnet={has}
								class:slot={!has}
								class:picked={index === picked}
								style="--index: {index}; --tilt: {tilt[index]}deg;"
								aria-label={has ? badge.name : 'insígnia ainda não descoberta'}
								aria-pressed={index === picked}
								onclick={() => (picked = picked === index ? null : index)}
							>
								{#if !has}<span aria-hidden="true">?</span>{/if}
							</button>
						</li>
					{/each}
				</ul>
				<span class="handle" aria-hidden="true"></span>
			</div>
		</div>
		<p class="caption" aria-live="polite">
			{#if pickedBadge && earned.has(pickedBadge.id)}
				<strong>{pickedBadge.name}</strong>: {pickedBadge.how}.
			{:else if pickedBadge}
				<strong>?</strong> Ainda não descoberta. Continue explorando o makerspace!
			{:else}
				Toque num ímã para ver qual é.
			{/if}
		</p>
	</main>
</div>

<style>
	.fridge {
		position: fixed;
		inset: 0;
		display: flex;
		/* The cool gray of the beat maker, the embroidery and the games. */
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
		min-width: 0;
		min-height: 0;
		padding: var(--space-3);
		gap: var(--space-2);
	}

	.bar {
		display: flex;
		align-items: center;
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

	.box {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-left: auto;
		padding: var(--space-1) var(--space-3);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		line-height: var(--leading-none);
	}

	.label {
		font-family: var(--font-label);
		font-size: 11px;
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	.value {
		font-family: var(--font-subheading);
		font-weight: var(--weight-bold);
		font-variant-numeric: tabular-nums;
	}

	.stage {
		flex: 1;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		container-type: size;
	}

	/* The door keeps a 5 : 4 grid of places with room around it, as large as the space allows. */
	.door {
		--magnet: min(15cqw, 19cqh);
		position: relative;
		box-sizing: border-box;
		padding: calc(var(--magnet) * 0.25) calc(var(--magnet) * 0.6) calc(var(--magnet) * 0.25) calc(var(--magnet) * 0.25);
		background: #f6f6f8;
		border: 4px solid var(--color-border);
		border-radius: 10px;
		box-shadow: 8px 8px 0 rgba(13, 14, 18, 0.25);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(5, var(--magnet));
		grid-auto-rows: var(--magnet);
		gap: calc(var(--magnet) * 0.12);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
	}

	button {
		flex: 1;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		transform: rotate(var(--tilt));
	}

	.magnet {
		background-image: var(--sheet);
		background-size: calc(var(--magnet) * var(--count)) var(--magnet);
		background-position: calc(var(--magnet) * var(--index) * -1) 0;
		background-repeat: no-repeat;
		image-rendering: pixelated;
	}

	.slot {
		margin: 12%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: #a9a7b4;
		border: 3px dashed #c9c7d2;
		border-radius: 50%;
		font-family: var(--font-subheading);
		font-size: calc(var(--magnet) * 0.32);
		font-weight: var(--weight-bold);
		transform: none;
	}

	.picked {
		outline: 3px solid var(--color-purple);
		outline-offset: 2px;
	}

	button:focus-visible {
		outline: 3px solid var(--color-border);
		outline-offset: 2px;
	}

	button.magnet:hover {
		transform: rotate(var(--tilt)) translateY(-2px);
	}

	/* The door's long handle down its right side. */
	.handle {
		position: absolute;
		top: 18%;
		right: calc(var(--magnet) * 0.18);
		width: calc(var(--magnet) * 0.14);
		height: 64%;
		background: #3e3c44;
		border-radius: 3px;
	}

	.caption {
		margin: 0;
		min-height: 1.4em;
		text-align: center;
		font-size: var(--text-body-sm);
	}
</style>
