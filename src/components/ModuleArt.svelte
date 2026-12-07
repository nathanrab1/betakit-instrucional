<svelte:options namespace="svg" />

<script lang="ts">
	import { BENJAMIM_BODY, BODY, POWER_BODY, POWER_EAR, type ModuleDef } from '../bench/catalog';
	import { DEFAULT_LEVEL, mix, type Look } from '../bench/simulate';

	/**
	 * One beta kit module drawn in the bench style: the board's real outline, white, with ink lines, and colour only
	 * on what the participant touches (yellow) and what lights up. Millimetres, centred on the board's middle.
	 */
	let { def, look }: { def: ModuleDef; look?: Look } = $props();

	const WHITE = '#FFFFFF';
	const YELLOW = '#FAD01D';
	const GOLD = '#E8C223';
	const BLUE = '#0254FF';
	/** The LDR in the dark: a light gray, warming to yellow as the light grows. */
	const DIM = '#9C99A3';

	const energy = $derived(look?.energy ?? false);
	const signal = $derived(look?.signal ?? 0);
	const held = $derived(look?.held ?? false);
	const on = $derived(look?.on ?? false);
	const level = $derived(look?.value ?? DEFAULT_LEVEL);
	/** The potentiometer's pointer sweeps 270°, from bottom left (0) to bottom right (1). */
	const pointerAngle = $derived(((-225 + level * 270) * Math.PI) / 180);
	const ledColour = $derived(def.led ?? WHITE);
	/** Rays around a lit LED, longer as it brightens. */
	const RAY_ANGLES = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => (index * Math.PI) / 4);

	const W = BODY.width;
	const H = BODY.height;

	/** The KiCad board outline: body, ears with holes, and the side slots. */
	function boardPath(): string {
		const b = H;
		const r = 4.5;
		const a = (x: number, y: number, radius = 3.5) => ` A${radius},${radius} 0 0 1 ${x},${y}`;
		const l = (x: number, y: number) => ` L${x},${y}`;
		return (
			`M${W / 2},${b} L${r},${b}` +
			a(0, b - r, r) +
			l(0, b - 7.5) + l(4.2, b - 7.5) + l(4.2, b - 11.7) + l(0, b - 11.7) + l(0, 25.6) + l(-4.7, 25.6) + l(-4.7, 36.2) +
			a(-8.2, 39.7) + l(-9.7, 39.7) + a(-13.2, 36.2) + l(-13.2, 14.9) + a(-9.7, 11.4) +
			l(4.2, 11.4) + l(4.2, 7.2) + l(0, 7.2) + l(0, r) + a(r, 0, r) +
			l(W - r, 0) + a(W, r, r) +
			l(W, 7.2) + l(W - 4.2, 7.2) + l(W - 4.2, 11.4) + l(W + 9.7, 11.4) + a(W + 13.2, 14.9) + l(W + 13.2, 36.2) +
			a(W + 9.7, 39.7) + l(W + 8.2, 39.7) + a(W + 4.7, 36.2) + l(W + 4.7, 25.6) + l(W, 25.6) +
			l(W, b - 11.7) + l(W - 4.2, b - 11.7) + l(W - 4.2, b - 7.5) + l(W, b - 7.5) + l(W, b - r) + a(W - r, b, r) + ' Z'
		);
	}

	const BOARD = boardPath();

	/**
	 * The Energia board from KiCad, centred: rounded body, and on each side an ear with a hole and a finger that
	 * leaves a slot open at the bottom.
	 */
	function powerPath(): string {
		const x = POWER_BODY.width / 2;
		const y = POWER_BODY.height / 2;
		const e = x + POWER_EAR;
		const r = 3.36;
		const side = (s: 1 | -1) => {
			const sx = (value: number) => -value;
			const sweep = '0 0 1';
			return s === 1
				? ` L${x},-19.37 L${e - 1.88},-19.37 A1.88,1.88 ${sweep} ${e},-17.49 L${e},-5.4 A2,2 ${sweep} ${e - 2},-3.4` +
						` L${e - 3.5},-3.4 A2,2 ${sweep} ${e - 5.5},-5.4 L${e - 5.5},-9.37 L${x},-9.37`
				: ` L${sx(x)},-9.37 L${sx(e - 5.5)},-9.37 L${sx(e - 5.5)},-5.4 A2,2 ${sweep} ${sx(e - 3.5)},-3.4` +
						` L${sx(e - 2)},-3.4 A2,2 ${sweep} ${sx(e)},-5.4 L${sx(e)},-17.49 A1.88,1.88 ${sweep} ${sx(e - 1.88)},-19.37 L${sx(x)},-19.37`;
		};
		return (
			`M${-x + r},${-y} L${x - r},${-y} A${r},${r} 0 0 1 ${x},${-y + r}` +
			side(1) +
			` L${x},${y - r} A${r},${r} 0 0 1 ${x - r},${y} L${-x + r},${y} A${r},${r} 0 0 1 ${-x},${y - r}` +
			side(-1) +
			` L${-x},${-y + r} A${r},${r} 0 0 1 ${-x + r},${-y} Z`
		);
	}

	const POWER = powerPath();
	/** The Energia's ear holes. */
	const POWER_HOLES = [-20.4, 20.4];
	/** The two AA cells: the left one with + at the top, the right one with + at the bottom, as they sit in the holder. */
	const CELLS = [
		{ x: -13.6, plusTop: true },
		{ x: 0.6, plusTop: false },
	];

	/** The Motor DC gearbox's output shaft. */
	const SHAFT = { x: -1.6, y: -32.6 };
	/** The ear holes, from the board's middle. On the Sensor Contato they are the touch pads. */
	const HOLES = [-28.3, 28.3];
	const HOLE_Y = -6.3;

	const isBoard = $derived(def.art !== 'power' && def.art !== 'benjamim');
	const isInput = $derived(def.family === 'entradas');
	const label = $derived(def.name.toUpperCase());
	const labelSize = $derived(label.length > 13 ? 2.4 : 3);
	const labelWidth = $derived(label.length * labelSize * 0.84 + 4);
	const labelY = $derived(def.art === 'power' ? 5 : def.art === 'motor' ? -12.2 : def.art === 'led' ? 4.6 : 8.6);

	/** Ticks around the potentiometer knob. */
	const TICKS = [0, 1, 2, 3, 4, 5, 6].map((index) => {
		const angle = ((-225 + index * 45) * Math.PI) / 180;
		return { x1: 9.4 * Math.cos(angle), y1: -2.2 + 9.4 * Math.sin(angle), x2: 10.6 * Math.cos(angle), y2: -2.2 + 10.6 * Math.sin(angle) };
	});

	/** Fairy lights: bulbs along an arc above the board, from the − pad to the + pad. */
	const FAIRY = Array.from({ length: 7 }, (_, index) => {
		const t = index / 6;
		const angle = Math.PI * (1 - t);
		return { x: 2 + 17 * Math.cos(angle), y: -24 - 12 * Math.sin(angle) };
	});
</script>

{#if isBoard}
	<path class="shadow" d={BOARD} transform="translate({-W / 2 + 1.4} {-H / 2 + 1.4})" />
	<path class="board" d={BOARD} transform="translate({-W / 2} {-H / 2})" />
	{#each HOLES as hx (hx)}
		<circle
			class={def.art === 'contato' ? 'touch' : 'hole'}
			cx={hx}
			cy={HOLE_Y}
			r="3.4"
			style={def.art === 'contato' && held ? `fill: ${GOLD}` : undefined}
		/>
	{/each}
{:else if def.art === 'power'}
	<path class="shadow" d={POWER} transform="translate(1.4 1.4)" />
	<path class="board" d={POWER} />
	{#each POWER_HOLES as hx (hx)}
		<circle class="hole" cx={hx} cy="-14.1" r="2.6" />
	{/each}
{/if}

{#each def.jacks.filter((jack) => !jack.plug && def.art !== 'benjamim') as jack (jack.id)}
	{#if jack.facing === 'up'}
		<rect class="jack" x={jack.x - 3.6} y={jack.y + 2.2} width="7.2" height="9" />
		<rect class="jack" x={jack.x - 2.6} y={jack.y} width="5.2" height="2.2" />
		<circle class="mouth" cx={jack.x} cy={jack.y + 1.1} r="1.2" />
	{:else}
		<rect class="jack" x={jack.x - 3.6} y={jack.y - 11.2} width="7.2" height="9" />
		<rect class="jack" x={jack.x - 2.6} y={jack.y - 2.2} width="5.2" height="2.2" />
		<circle class="mouth" cx={jack.x} cy={jack.y - 1.1} r="1.2" />
	{/if}
{/each}

{#if def.art === 'push'}
	<rect class="line" x="-8" y="-10.2" width="16" height="16" />
	<circle class="control" cx="0" cy="-2.2" r={held ? 4.9 : 5.6} style="fill: {held ? GOLD : YELLOW}" />
	{#each [[-6.8, -9], [6.8, -9], [-6.8, 4.6], [6.8, 4.6]] as [x, y], index (index)}
		<circle class="ink" cx={x} cy={y} r="0.7" />
	{/each}
{:else if def.art === 'switch'}
	<rect class="line" x="-9" y="-6" width="18" height="7.6" />
	<rect class="control" x={on ? 0.4 : -7.6} y="-4.6" width="7.2" height="4.8" />
	{#each [-5, 0, 5] as x (x)}
		<line class="leg" x1={x} y1="1.6" x2={x} y2="3.6" />
	{/each}
{:else if def.art === 'tilt'}
	<!-- The tilt switch: a capsule with a ball inside. Tilted (on), it leans and the ball rolls onto the contacts. -->
	<g transform="rotate({on ? 18 : 0} 0 -2.6)">
		<rect class="control" x="-9" y="-6.4" width="18" height="7.6" rx="3.8" style="fill: {on ? GOLD : YELLOW}" />
		<line class="leg" x1="7.4" y1="-5" x2="7.4" y2="-0.2" />
		<circle class="ink" cx={on ? 4.6 : -4.6} cy="-2.6" r="2.2" />
	</g>
{:else if def.art === 'contato'}
	<!-- The touch sensor's chip is black, like the real part. -->
	<rect class="body" x="-6" y="-7" width="12" height="7" />
	<circle class="hole-ring" cx="-4.2" cy="-5.2" r="0.7" />
	{#each [-4, -1.3, 1.3, 4] as x (x)}
		<line class="leg" x1={x} y1="-8.6" x2={x} y2="-7" />
		<line class="leg" x1={x} y1="0" x2={x} y2="1.6" />
	{/each}
{:else if def.art === 'pot'}
	<circle class="line" cx="0" cy="-2.2" r="8" />
	<circle class="control" cx="0" cy="-2.2" r="5.6" />
	<line class="pointer" x1="0" y1="-2.2" x2={4.6 * Math.cos(pointerAngle)} y2={-2.2 + 4.6 * Math.sin(pointerAngle)} />
	{#each TICKS as tick, index (index)}
		<line class="leg" x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2} />
	{/each}
{:else if def.art === 'ldr'}
	<circle class="control" cx="0" cy="-3" r="5.4" style="fill: {mix(DIM, YELLOW, level)}" />
	<path class="wire" d="M-3.6,-5.4 h7.2 v1.6 h-7.2 v1.6 h7.2 v1.6 h-7.2" />
	<rect class="line" x="7.6" y="-6" width="5" height="5" />
	<circle class="ink" cx="10.1" cy="-3.5" r="1" />
{:else if def.art === 'led'}
	{#if signal > 0}
		{#each RAY_ANGLES as angle, index (index)}
			<line
				class="ray"
				x1={7 * Math.cos(angle)}
				y1={-6.8 + 7 * Math.sin(angle)}
				x2={(7.4 + 3 * signal) * Math.cos(angle)}
				y2={-6.8 + (7.4 + 3 * signal) * Math.sin(angle)}
				style="stroke: {def.led === WHITE ? GOLD : ledColour}"
			/>
		{/each}
	{/if}
	<circle
		class="led"
		cx="0"
		cy="-6.8"
		r="5.6"
		style="stroke: {def.led === WHITE ? 'var(--color-ink)' : def.led}; fill: {def.led === WHITE ? mix(WHITE, YELLOW, signal * 0.35) : mix(WHITE, ledColour, signal)}"
	/>
	<circle class="glint" cx="-1.8" cy="-8.6" r="1.3" />
{:else if def.art === 'buzzer'}
	<!-- The buzzer is black, like the real part: its sound hole and the + mark show light on it. -->
	<circle class="body" cx="0" cy="-4.4" r="6.6" />
	<circle class="hole-ring" cx="0" cy="-4.4" r="1.6" />
	<text class="mark light" x="-4.6" y="-6.6">+</text>
	{#each [1, 2, 3].filter((wave) => signal > 0 && wave <= Math.ceil(signal * 3)) as wave (wave)}
		<path class="wave" d="M{7.4 + wave * 2.2},{-4.4 - 2.4 - wave} q{1.6 + wave * 0.4},{2.4 + wave} 0,{4.8 + wave * 2}" />
	{/each}
{:else if def.art === 'motor'}
	<!-- A gear motor standing up: the can's end over the pads, a white clamp screwed to the board, the gearbox past the top edge. -->
	<rect class="shadow" x="-8.4" y="-37.4" width="14.8" height="20" rx="0.8" transform="translate(1.4 1.4)" />
	<rect class="line" x="-9" y="-1.6" width="14.8" height="3.8" rx="1" />
	<rect class="line" x="-9" y="-37.4" width="14.8" height="20" rx="0.8" />
	{#each [-6.6, 3.4] as x (x)}
		<circle class="leg" cx={x} cy="-35" r="1.2" />
	{/each}
	<circle class="line" cx={SHAFT.x} cy={SHAFT.y} r="2.6" />
	<g transform="rotate({look?.spin ?? 0} {SHAFT.x} {SHAFT.y})">
		<line class="pointer" x1={SHAFT.x} y1={SHAFT.y - 2.4} x2={SHAFT.x} y2={SHAFT.y + 2.4} />
	</g>
	<circle class="ink" cx={SHAFT.x} cy="-24" r="0.6" />
	<circle class="ink" cx={SHAFT.x + 2.4} cy="-21" r="0.5" />
	<rect class="line" x="-15" y="-10" width="27" height="8" rx="3" />
	<rect class="line" x="-10.6" y="-18.4" width="15.4" height="16.4" rx="1.2" />
	{#each [-12.6, 9.6] as x (x)}
		<circle class="line" cx={x} cy="-6" r="1.9" />
		<circle class="ink" cx={x} cy="-6" r="0.8" />
	{/each}
	{#each [-5.1, 3.8] as x (x)}
		<circle class="line" cx={x} cy="5.2" r="1.4" />
		<line class="leg" x1={x} y1="2.2" x2={x} y2="4" />
	{/each}
	{#if signal > 0}
		<path class="wave" d={look?.reverse ? 'M2.6,-41 a5,3 0 0 0 -8.4,0' : 'M-5.8,-41 a5,3 0 0 1 8.4,0'} />
		<path class="ink" d={look?.reverse ? 'M-6.8,-42.4 l1,2.6 l1.8,-2 z' : 'M3.6,-42.4 l-1,2.6 l-1.8,-2 z'} />
	{/if}
	<!-- The direction switch: a latching push button, pressed in when reversed. -->
	<rect class="line" x="3.4" y="12" width="8.2" height="8.6" />
	<rect class="control" x={look?.reverse ? 5.4 : 5} y={look?.reverse ? 14 : 13.6} width={look?.reverse ? 4.2 : 5} height={look?.reverse ? 4.6 : 5.4} style="fill: {look?.reverse ? GOLD : YELLOW}" />
{:else if def.art === 'vibracao'}
	<circle class="line" cx="0" cy="-4.4" r="6" />
	<circle class="line" cx="0" cy="-4.4" r="3.4" />
	<path class="wire" d="M4.4,-8.4 q4,-3 7,-1" />
	<path class="wire" d="M5.6,-6.4 q4,-1 6.6,1" />
	{#if signal > 0}
		<path class="wave" d="M-8.6,-8.4 q-1.6,4 0,8" />
		<path class="wave" d="M-10.8,-9.4 q-2,5 0,10" />
	{/if}
{:else if def.art === 'fada'}
	<path class="wire" d={'M' + FAIRY.map((bulb) => `${bulb.x},${bulb.y}`).join(' L')} />
	<line class="wire" x1={FAIRY[0].x} y1={FAIRY[0].y} x2="-6" y2="-12" />
	<line class="wire" x1={FAIRY[FAIRY.length - 1].x} y1={FAIRY[FAIRY.length - 1].y} x2="8" y2="-12" />
	{#each FAIRY as bulb, index (index)}
		<circle class="bulb" cx={bulb.x} cy={bulb.y} r="1.7" style="fill: {mix(WHITE, YELLOW, signal)}" />
	{/each}
	<circle class="pad" cx="-6" cy="-12" r="1.8" />
	<circle class="pad" cx="8" cy="-12" r="1.8" />
	<text class="mark" x="-10.6" y="-6.6">−</text>
	<text class="mark" x="10.6" y="-6.6">+</text>
{:else if def.art === 'power'}
	<circle class="status" cx="-1.5" cy="-32.4" r="1.2" style="fill: {on ? BLUE : WHITE}" />
	<rect class="line" x="5.8" y="-33.2" width="3.4" height="2" />
	<rect class="line" x="-2.4" y="-30" width="1.8" height="1.4" />
	<!-- The slide switch, and the battery wires' two pads. -->
	<rect class="line" x="3.4" y="-26.4" width="11" height="4.4" />
	<!-- On with the knob to the left, as on the real board. -->
	<rect class="control" x={on ? 4.4 : 9.6} y="-27.6" width="3.8" height="4" />
	{#each [-2.6, 4.9] as x (x)}
		<circle class="leg" cx={x} cy="-18.1" r="0.9" />
	{/each}
	<rect class="line" x="-15" y="-15.6" width="30" height="49.6" rx="2.4" />
	{#each CELLS as cell (cell.x)}
		<rect class="line" x={cell.x} y="-12.6" width="13" height="43.6" rx="2.6" />
		<rect class="line" x={cell.x + 4.5} y={cell.plusTop ? -14.2 : 31} width="4" height="1.6" rx="0.6" />
		<path class="wire" d="M{cell.x + 3},{cell.plusTop ? 32.4 : -14} l1.4,-0.8 l1.4,0.8 l1.4,-0.8 l1.4,0.8 l1.4,-0.8 l1.4,0.8" />
		<text class="mark" x={cell.x + 4.6} y={cell.plusTop ? -6 : 28.4}>+</text>
	{/each}
{:else if def.art === 'benjamim'}
	<rect class="shadow" x={-BENJAMIM_BODY.width / 2 + 1} y={-BENJAMIM_BODY.height / 2 + 1} width={BENJAMIM_BODY.width} height={BENJAMIM_BODY.height} />
	<rect class="plug" x="-1.7" y={BENJAMIM_BODY.height / 2 - 0.4} width="3.4" height="8.4" rx="1.4" />
	<line class="band" x1="-1.7" y1={BENJAMIM_BODY.height / 2 + 5.2} x2="1.7" y2={BENJAMIM_BODY.height / 2 + 5.2} />
	<line class="band" x1="-1.7" y1={BENJAMIM_BODY.height / 2 + 2.8} x2="1.7" y2={BENJAMIM_BODY.height / 2 + 2.8} />
	<rect class="body" x={-BENJAMIM_BODY.width / 2} y={-BENJAMIM_BODY.height / 2} width={BENJAMIM_BODY.width} height={BENJAMIM_BODY.height} />
	{#each [-4, 4] as x (x)}
		<circle class="socket" cx={x} cy={-BENJAMIM_BODY.height / 2 + 2.6} r="2.2" />
		<circle class="ink" cx={x} cy={-BENJAMIM_BODY.height / 2 + 2.6} r="1" />
	{/each}
{/if}

{#if isBoard}
	{#if isInput}
		<circle class="status" cx="-2.9" cy="-20.3" r="1.5" style="fill: {mix(WHITE, YELLOW, signal)}" />
	{/if}
	<circle class="status" cx="-2.9" cy="20.3" r="1.5" style="fill: {energy ? BLUE : WHITE}" />
{/if}

{#if def.art !== 'benjamim'}
	<rect class="label" x={-labelWidth / 2} y={labelY} width={labelWidth} height="5.4" />
	<text class="label-text" x="0" y={labelY + 3.9} style="font-size: {labelSize}px">{label}</text>
{/if}

<style>
	.shadow {
		fill: var(--color-ink);
	}

	.board {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.9;
		stroke-linejoin: round;
	}

	.hole {
		fill: var(--color-bg-editorial);
		stroke: var(--color-ink);
		stroke-width: 0.6;
	}

	.touch,
	.control {
		fill: var(--color-yellow);
		stroke: var(--color-ink);
		stroke-width: 0.8;
	}

	/* The P2 jacks on the boards are black, like the real ones; the mouth shows as a light ring. */
	.jack {
		fill: var(--color-ink);
		stroke: var(--color-ink);
		stroke-width: 0.6;
	}

	.mouth {
		fill: var(--color-ink);
		stroke: var(--color-white);
		stroke-width: 0.5;
	}

	.ink {
		fill: var(--color-ink);
	}

	.line {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.8;
	}

	.leg,
	.wire {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 0.6;
		stroke-linecap: round;
	}

	.pointer {
		stroke: var(--color-ink);
		stroke-width: 1.1;
		stroke-linecap: round;
	}

	.led {
		fill: var(--color-white);
		stroke-width: 1.4;
	}

	.glint {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.3;
	}

	.ray,
	.wave {
		fill: none;
		stroke-width: 0.9;
		stroke-linecap: round;
	}

	.wave {
		stroke: var(--color-ink);
	}

	.bulb {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.6;
	}

	.pad {
		fill: var(--color-ink);
	}

	/* The small status LEDs, off until the simulation arrives. */
	.status {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.5;
	}

	.mark {
		fill: var(--color-ink);
		font-family: var(--font-subheading);
		font-size: 4px;
		font-weight: var(--weight-bold);
	}

	.body {
		fill: var(--color-ink);
	}

	.hole-ring {
		fill: var(--color-ink);
		stroke: var(--color-white);
		stroke-width: 0.6;
	}

	.mark.light {
		fill: var(--color-white);
	}

	.plug {
		fill: var(--color-white);
		stroke: var(--color-ink);
		stroke-width: 0.6;
	}

	.band {
		stroke: var(--color-ink);
		stroke-width: 0.6;
	}

	.socket {
		fill: var(--color-white);
	}

	.label {
		fill: var(--color-yellow);
		stroke: var(--color-ink);
		stroke-width: 0.5;
	}

	.label-text {
		fill: var(--color-ink);
		font-family: var(--font-label);
		letter-spacing: 0.08em;
		text-anchor: middle;
	}
</style>
