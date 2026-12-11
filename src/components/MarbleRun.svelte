<script lang="ts">
	import { onMount } from 'svelte';
	import { onFrameShown } from '../lib/frameShown';
	import { MARBLE_RADIUS, STEP, buildWorld, dropMarble, inCup, step, type Marble, type World } from '../marble/marblePhysics';
	import { playArrival, playSound, wakeSound } from '../marble/marbleSound';
	import { BELL_NOTES, bellNote, COLUMNS, MAX_ITEMS, PIECES, RAIL_COLORS, ROWS, railColor, readRun, sampleRun, writeRun, type BellNote, type Hole, type PieceKind, type RailColor } from '../marble/marbleStore';

	const INK = '#0D0E12';
	const WOOD = '#DDA56A';
	const WOOD_DARK = '#A87C48';
	/** The space between holes, in px: it grows to fill the screen, between these limits. */
	const SPACING_MAX = 40;
	const SPACING_MIN = 14;
	/** How much smaller than its box a piece counts, in hole spacings, when telling whether two pieces overlap. */
	const OVERLAP_SLACK = 0.1;
	/** Each piece's box in hole spacings, around its hole, for the selection outline and for grabbing it. */
	const BOXES: Record<PieceKind, { width: number; height: number }> = {
		funil: { width: 2.7, height: 2.1 },
		copinho: { width: 1.8, height: 1.6 },
		sino: { width: 1.8, height: 1.8 },
		xilofone: { width: 2.9, height: 1.7 },
		trampolim: { width: 3.8, height: 0.9 },
	};

	// The last run built in this browser, or a small one the first time.
	let run = $state(readRun() ?? sampleRun());
	let spacing = $state(24);
	let stage: HTMLDivElement | undefined = $state();
	let box: HTMLElement | undefined = $state();
	let shell: HTMLElement | undefined = $state();
	let bar: HTMLElement | undefined = $state();
	let board: SVGSVGElement | undefined = $state();
	let helpOpen = $state(false);
	let helpButton: HTMLButtonElement | undefined = $state();
	let helpCard: HTMLElement | undefined = $state();
	/** What a tap chose: a rail or a piece, by its place in the run. */
	let selected = $state<{ type: 'rail' | 'piece'; index: number } | null>(null);
	/** Whether the ramp is picked in the box: only then do taps on the holes make ramps. */
	let ramp = $state(false);
	/** The colour the next ramps get. */
	let paint = $state<RailColor>(RAIL_COLORS[0].kind);
	/** The note the next bells ring, shown only by its colour. */
	let bellPaint = $state<BellNote>(BELL_NOTES[0].kind);
	/** The first hole of a rail being made, and where the pointer is meanwhile, in board px. */
	let railStart = $state<Hole | null>(null);
	let pointer = $state<{ x: number; y: number } | null>(null);
	/** The keyboard's hole: the arrow keys move it, Space or Enter acts there as a tap does. */
	let cursor = $state<Hole>({ column: Math.floor(COLUMNS / 2), row: Math.floor(ROWS / 2) });
	/** Whether the board has the keyboard's focus: the cursor shows only then, not after a tap or a click. */
	let focused = $state(false);
	/** A drag: a new piece from the box, following the pointer, or a piece on the board moving from hole to hole. */
	let drag = $state<
		| { type: 'new'; kind: PieceKind; pointer: number; startX: number; startY: number; x: number; y: number; moved: boolean }
		| { type: 'move'; index: number; pointer: number; startX: number; startY: number; moved: boolean; outside: boolean }
		| { type: 'start'; pointer: number }
		| { type: 'rail'; index: number; pointer: number; startX: number; startY: number; moved: boolean; from: Hole; to: Hole }
		| null
	>(null);
	/** A tap on the board's background or a rail, waiting for the pointer to come up where it went down. */
	let press: { pointer: number; x: number; y: number; rail: number } | null = null;
	/** Set when a drag from the box ends, so the click that follows it does not add a second piece. */
	let dropped = false;

	/** The picked piece, if it is a bell: then the row over the box holds the bells' colours, each a note, instead. */
	const pickedBell = $derived(selected?.type === 'piece' && run.pieces[selected.index]?.kind === 'sino' ? run.pieces[selected.index] : null);
	const showPaints = $derived((ramp || selected?.type === 'rail' || pickedBell !== null) && !running);
	const currentPaint = $derived(selected?.type === 'rail' ? run.rails[selected.index]?.color : paint);
	const full = $derived(run.rails.length + run.pieces.length >= MAX_ITEMS);

	/** The marble: where it is, while it runs and after it stops, until the board is touched again. */
	let marble = $state<{ x: number; y: number } | null>(null);
	let running = $state(false);

	// Closing the map's dialog stops a rolling marble, so its frames do not go on unseen behind the map.
	$effect(() =>
		onFrameShown((shown) => {
			if (!shown && running) {
				stop(null);
			}
		}),
	);
	/** Seconds since the marble was dropped, and how the last run ended. */
	let elapsed = $state(0);
	let ending = $state<'copinho' | 'chao' | 'parou' | null>(null);
	let frame = 0;
	const ENDINGS = { copinho: 'Chegou ao copinho', chao: 'Caiu no chão', parou: 'Parou' };

	function seconds(value: number): string {
		return `${value.toFixed(1).replace('.', ',')} s`;
	}

	/** Drops the marble above the start column and runs it until it rests in a cup, falls off or stops for good. */
	function drop(): void {
		wakeSound();
		selected = null;
		railStart = null;
		pointer = null;
		ramp = false;
		const world: World = buildWorld($state.snapshot(run));
		const ball: Marble = dropMarble(run.start);
		let last = performance.now();
		let pending = 0;
		let resting = 0;
		let still = 0;
		elapsed = 0;
		ending = null;
		running = true;
		marble = { x: ball.x, y: ball.y };

		const tick = (now: number): void => {
			// At most a twentieth of a second per frame, so a tab left in the background does not jump.
			pending += Math.min(0.05, (now - last) / 1000);
			last = now;

			while (pending >= STEP) {
				pending -= STEP;
				elapsed += STEP;

				for (const sound of step(ball, world)) {
					playSound(sound);
				}

				const speed = Math.hypot(ball.vx, ball.vy);
				resting = inCup(ball, world) && speed < 0.6 ? resting + STEP : 0;
				still = speed < 0.08 ? still + STEP : 0;

				if (resting > 0.4) {
					playArrival();
					stop('copinho');
					break;
				}

				if (ball.y > ROWS + 2) {
					stop('chao');
					break;
				}

				if (still > 1.5 || elapsed > 60) {
					stop('parou');
					break;
				}
			}

			marble = { x: ball.x, y: ball.y };

			if (running) {
				frame = requestAnimationFrame(tick);
			}
		};

		frame = requestAnimationFrame(tick);
	}

	function stop(end: 'copinho' | 'chao' | 'parou' | null): void {
		cancelAnimationFrame(frame);
		running = false;
		ending = end;

		if (!end) {
			marble = null;
		}
	}

	/** Back to building: the marble and the last result go away. */
	function settle(): void {
		if (!running && marble) {
			marble = null;
			ending = null;
		}
	}
	const width = $derived((COLUMNS + 1) * spacing);
	const height = $derived((ROWS + 1) * spacing);
	/** The strip over the board where the marble waits, outside it, and the board's hard shadow, in px. */
	const above = $derived(Math.round(spacing * 0.8));
	const SHADOW = 4;

	// Every change is kept at once.
	$effect(() => {
		writeRun($state.snapshot(run));
	});

	function holeX(column: number): number {
		return (column + 1) * spacing;
	}

	function holeY(row: number): number {
		return (row + 1) * spacing;
	}

	/** A point in the page to the board's px, whether it is on the board, and its nearest hole. */
	function locate(clientX: number, clientY: number): { x: number; y: number; inside: boolean; hole: Hole; near: boolean } {
		const rect = board?.getBoundingClientRect();
		const x = clientX - (rect?.left ?? 0);
		const y = clientY - (rect?.top ?? 0) - above;
		const column = Math.min(COLUMNS - 1, Math.max(0, Math.round(x / spacing - 1)));
		const row = Math.min(ROWS - 1, Math.max(0, Math.round(y / spacing - 1)));
		const near = Math.hypot(x - holeX(column), y - holeY(row)) < spacing * 0.45;
		return { x, y, inside: x >= 0 && y >= 0 && x <= width && y <= height, hole: { column, row }, near };
	}

	/**
	 * Where a piece stands, in hole spacings: its box turned, as the upright rectangle around it, a little smaller so two
	 * pieces may touch.
	 */
	function footprint(kind: PieceKind, column: number, row: number, turn: number): { left: number; right: number; top: number; bottom: number } {
		const size = BOXES[kind];
		const angle = (turn * Math.PI) / 4;
		const cos = Math.abs(Math.cos(angle));
		const sin = Math.abs(Math.sin(angle));
		const halfWidth = (cos * size.width + sin * size.height) / 2 - OVERLAP_SLACK;
		const halfHeight = (sin * size.width + cos * size.height) / 2 - OVERLAP_SLACK;
		return { left: column - halfWidth, right: column + halfWidth, top: row - halfHeight, bottom: row + halfHeight };
	}

	/** Whether a piece fits there without standing on another; `skip` is its own place in the run, when it moves. */
	function fits(kind: PieceKind, column: number, row: number, turn: number, skip = -1): boolean {
		const here = footprint(kind, column, row, turn);
		return run.pieces.every((other, index) => {
			if (index === skip) {
				return true;
			}

			const there = footprint(other.kind, other.column, other.row, other.turn);
			return here.right <= there.left || there.right <= here.left || here.bottom <= there.top || there.bottom <= here.top;
		});
	}

	/** The free hole nearest to the one asked for, where the piece fits, or none if the board is too full. */
	function freeHole(kind: PieceKind, hole: Hole): Hole | null {
		let best: Hole | null = null;
		let bestDistance = Infinity;

		for (let row = 0; row < ROWS; row += 1) {
			for (let column = 0; column < COLUMNS; column += 1) {
				const distance = Math.hypot(column - hole.column, row - hole.row);

				if (distance < bestDistance && fits(kind, column, row, 0)) {
					best = { column, row };
					bestDistance = distance;
				}
			}
		}

		return best;
	}

	function addPiece(kind: PieceKind, asked: Hole): void {
		const hole = full ? null : freeHole(kind, asked);

		if (!hole) {
			return;
		}

		run.pieces.push(kind === 'sino' ? { kind, column: hole.column, row: hole.row, turn: 0, note: bellPaint } : { kind, column: hole.column, row: hole.row, turn: 0 });
		selected = { type: 'piece', index: run.pieces.length - 1 };
		ramp = false;
		railStart = null;
		pointer = null;
	}

	/** The ramp in the box, picked or let go; it lets go by itself once a ramp is made. */
	function toggleRamp(): void {
		if (running) {
			return;
		}

		settle();
		ramp = !ramp;
		selected = null;
		railStart = null;
		pointer = null;
	}

	/**
	 * A tap on a hole while the ramp is picked: the first one starts a ramp, a second one ends it there, the same one
	 * again lets it go.
	 */
	function tapHole(hole: Hole): void {
		selected = null;

		if (!ramp) {
			return;
		}

		if (!railStart) {
			railStart = hole;
			return;
		}

		if (railStart.column !== hole.column || railStart.row !== hole.row) {
			if (!full) {
				run.rails.push({ from: railStart, to: hole, color: paint });
			}

			// One ramp at a time: the ramp in the box is let go once a ramp is made.
			ramp = false;
		}

		railStart = null;
		pointer = null;
	}

	/** A colour from the row under the box: the next ramps get it, and so does the ramp picked, if one is. */
	/** A bell's colour: the picked bell takes its note, and so do the next bells; it rings once, to be heard. */
	function chooseNote(note: BellNote): void {
		bellPaint = note;

		if (pickedBell) {
			pickedBell.note = note;
		}

		wakeSound();
		playSound({ kind: 'sino', note });
	}

	function choosePaint(color: RailColor): void {
		paint = color;

		if (selected?.type === 'rail') {
			run.rails[selected.index].color = color;
		}
	}

	function turn(step: number): void {
		if (selected?.type !== 'piece') {
			return;
		}

		const piece = run.pieces[selected.index];
		const next = (piece.turn + step + 8) % 8;

		// A turn that would put it over another piece does not happen.
		if (fits(piece.kind, piece.column, piece.row, next, selected.index)) {
			piece.turn = next;
		}
	}

	function remove(): void {
		if (!selected) {
			return;
		}

		if (selected.type === 'rail') {
			run.rails.splice(selected.index, 1);
		} else {
			run.pieces.splice(selected.index, 1);
		}

		selected = null;
	}

	function clear(): void {
		run = { rails: [], pieces: [], start: run.start };
		settle();
		selected = null;
		railStart = null;
	}

	// From the box: a drag puts the piece on the hole it is dropped on; a tap, or Enter, puts it on the keyboard's hole.
	function onBoxDown(event: PointerEvent, kind: PieceKind): void {
		if (event.button !== 0 || drag || full || running) {
			return;
		}

		settle();

		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		drag = { type: 'new', kind, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
	}

	function onBoxMove(event: PointerEvent): void {
		if (drag?.type !== 'new' || event.pointerId !== drag.pointer) {
			return;
		}

		drag.x = event.clientX;
		drag.y = event.clientY;
		drag.moved ||= Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6;
	}

	function onBoxUp(event: PointerEvent): void {
		if (drag?.type !== 'new' || event.pointerId !== drag.pointer) {
			return;
		}

		if (drag.moved) {
			dropped = true;
			const spot = locate(event.clientX, event.clientY);

			if (spot.inside) {
				addPiece(drag.kind, spot.hole);
			}
		}

		drag = null;
	}

	function onBoxClick(kind: PieceKind): void {
		if (dropped) {
			dropped = false;
			return;
		}

		if (running) {
			return;
		}

		settle();

		addPiece(kind, cursor);
	}

	// On the board: a piece is dragged from hole to hole, and off the board to take it away; a tap picks a piece or a
	// rail, or taps a hole.
	function onBoardDown(event: PointerEvent): void {
		// While the marble runs the board is only watched.
		if (event.button !== 0 || drag || running) {
			return;
		}

		settle();
		const target = event.target as Element;

		if (target.closest('[data-start]')) {
			board?.setPointerCapture(event.pointerId);
			drag = { type: 'start', pointer: event.pointerId };
			return;
		}

		const piece = target.closest('[data-piece]');

		if (piece) {
			board?.setPointerCapture(event.pointerId);
			drag = { type: 'move', index: Number(piece.getAttribute('data-piece')), pointer: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false, outside: false };
			return;
		}

		const rail = target.closest('[data-rail]');
		const index = rail ? Number(rail.getAttribute('data-rail')) : -1;
		press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, rail: index };

		// The picked ramp is dragged whole, hole by hole: first a tap picks it, then it moves. Not while ramps are being made,
		// where a press is for the holes.
		if (index >= 0 && selected?.type === 'rail' && selected.index === index && !ramp && !railStart) {
			board?.setPointerCapture(event.pointerId);
			const { from, to } = run.rails[index];
			drag = { type: 'rail', index, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false, from: { ...from }, to: { ...to } };
		}
	}

	function onBoardMove(event: PointerEvent): void {
		const spot = locate(event.clientX, event.clientY);

		if (railStart) {
			pointer = { x: spot.x, y: spot.y };
		}

		if (drag?.type === 'start' && event.pointerId === drag.pointer) {
			run.start = spot.hole.column;
			return;
		}

		if (drag?.type === 'rail' && event.pointerId === drag.pointer) {
			drag.moved ||= Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6;

			if (!drag.moved) {
				return;
			}

			// Whole holes from where it was grabbed, kept so both ends stay on the board.
			const { from, to } = drag;
			const columns = Math.round((event.clientX - drag.startX) / spacing);
			const rows = Math.round((event.clientY - drag.startY) / spacing);
			const across = Math.min(COLUMNS - 1 - Math.max(from.column, to.column), Math.max(-Math.min(from.column, to.column), columns));
			const down = Math.min(ROWS - 1 - Math.max(from.row, to.row), Math.max(-Math.min(from.row, to.row), rows));
			run.rails[drag.index] = {
				from: { column: from.column + across, row: from.row + down },
				to: { column: to.column + across, row: to.row + down },
				color: run.rails[drag.index].color,
			};
			selected = { type: 'rail', index: drag.index };
			return;
		}

		if (drag?.type !== 'move' || event.pointerId !== drag.pointer) {
			return;
		}

		drag.moved ||= Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6;

		if (!drag.moved) {
			return;
		}

		drag.outside = !spot.inside;
		const piece = run.pieces[drag.index];

		// It holds only on holes where it does not stand on another piece.
		if (spot.inside && (piece.column !== spot.hole.column || piece.row !== spot.hole.row) && fits(piece.kind, spot.hole.column, spot.hole.row, piece.turn, drag.index)) {
			piece.column = spot.hole.column;
			piece.row = spot.hole.row;
		}
	}

	function onBoardUp(event: PointerEvent): void {
		if (drag?.type === 'start' && event.pointerId === drag.pointer) {
			drag = null;
			return;
		}

		// A ramp dragged stays picked where it was let go; one only tapped goes on as a tap.
		if (drag?.type === 'rail' && event.pointerId === drag.pointer) {
			const { moved } = drag;
			drag = null;

			if (moved) {
				press = null;
				return;
			}
		}

		if (drag?.type === 'move' && event.pointerId === drag.pointer) {
			const { index, moved, outside } = drag;
			drag = null;

			if (moved && outside) {
				run.pieces.splice(index, 1);
				selected = null;
			} else if (!moved) {
				selected = selected?.type === 'piece' && selected.index === index ? null : { type: 'piece', index };
				railStart = null;
			}

			return;
		}

		if (!press || event.pointerId !== press.pointer) {
			return;
		}

		const { rail, x, y } = press;
		press = null;

		if (Math.hypot(event.clientX - x, event.clientY - y) > 6) {
			return;
		}

		const spot = locate(event.clientX, event.clientY);

		if (ramp && spot.near && spot.inside) {
			tapHole(spot.hole);
		} else if (rail >= 0 && !railStart) {
			selected = selected?.type === 'rail' && selected.index === rail ? null : { type: 'rail', index: rail };
		} else {
			selected = null;
			railStart = null;
			pointer = null;
		}
	}

	function onBoardKey(event: KeyboardEvent): void {
		if (running) {
			return;
		}

		settle();
		const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
		const move = moves[event.key];

		if (move) {
			event.preventDefault();
			focused = true;
			cursor = {
				column: Math.min(COLUMNS - 1, Math.max(0, cursor.column + move[0])),
				row: Math.min(ROWS - 1, Math.max(0, cursor.row + move[1])),
			};

			if (railStart) {
				pointer = { x: holeX(cursor.column), y: holeY(cursor.row) };
			}

			return;
		}

		if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
			event.preventDefault();
			tapHole(cursor);
		} else if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault();
			remove();
		}
	}

	function closeHelp(): void {
		helpOpen = false;
		helpButton?.focus();
	}

	function onPointer(event: PointerEvent): void {
		if (helpOpen && event.target instanceof Node && !helpCard?.contains(event.target) && !helpButton?.contains(event.target)) {
			helpOpen = false;
		}
	}

	function onKey(event: KeyboardEvent): void {
		if (event.key !== 'Escape') {
			return;
		}

		if (helpOpen) {
			event.preventDefault();
			closeHelp();
		} else if (railStart || selected) {
			event.preventDefault();
			railStart = null;
			pointer = null;
			selected = null;
		} else if (ramp) {
			event.preventDefault();
			ramp = false;
		}
	}

	onMount(() => {
		// On a short screen the bar and the box stand in a column on the left and the board takes the rest, full height.
		const short = window.matchMedia('(max-height: 500px)');

		const fit = (): void => {
			if (!stage || !shell) {
				return;
			}

			if (short.matches) {
				const room = shell.clientWidth - (bar?.offsetWidth ?? 264) - 24;
				const tall = shell.clientHeight - 20;
				spacing = Math.floor(Math.max(SPACING_MIN, Math.min(SPACING_MAX, room / (COLUMNS + 1), tall / (ROWS + 1.8))));
				return;
			}

			const style = getComputedStyle(stage);
			const gap = parseFloat(style.columnGap || '0');
			const room = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - (box?.offsetWidth ?? 120) - gap - 12;
			const tall = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 12;
			spacing = Math.floor(Math.max(SPACING_MIN, Math.min(SPACING_MAX, room / (COLUMNS + 1), tall / (ROWS + 1.8))));
		};

		const observer = new ResizeObserver(fit);

		if (shell) {
			observer.observe(shell);
		}

		short.addEventListener('change', fit);
		fit();
		return () => {
			observer.disconnect();
			short.removeEventListener('change', fit);
			cancelAnimationFrame(frame);
		};
	});
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} />

<!-- A piece drawn around its hole, in hole spacings: 1 is the space between two holes. -->
{#snippet art(kind: PieceKind | 'rampa', ink: number, note?: BellNote)}
	{#if kind === 'rampa'}
		<line x1="-1.3" y1="-0.45" x2="1.3" y2="0.45" stroke={INK} stroke-width={0.42 + ink * 2} stroke-linecap="round" />
		<line x1="-1.3" y1="-0.45" x2="1.3" y2="0.45" stroke={railColor(paint).fill} stroke-width="0.42" stroke-linecap="round" />
		<circle cx="-1.3" cy="-0.45" r="0.14" fill={WOOD_DARK} stroke={INK} stroke-width={ink} />
		<circle cx="1.3" cy="0.45" r="0.14" fill={WOOD_DARK} stroke={INK} stroke-width={ink} />
	{:else if kind === 'funil'}
		<path d="M-1.2 -0.9H1.2L0.32 0.15V0.9H-0.32V0.15Z" fill="#E2363A" stroke={INK} stroke-width={ink} stroke-linejoin="round" />
		<path d="M-1.2 -0.9H1.2" stroke="#F28A8C" stroke-width={ink * 1.5} />
	{:else if kind === 'copinho'}
		<path d="M-0.75 -0.6H0.75L0.55 0.7H-0.55Z" fill="#0254FF" stroke={INK} stroke-width={ink} stroke-linejoin="round" />
		<ellipse cx="0" cy="-0.6" rx="0.75" ry="0.16" fill="#8FB3FF" stroke={INK} stroke-width={ink} />
	{:else if kind === 'sino'}
		<rect x="-0.12" y="-0.85" width="0.24" height="0.2" fill={WOOD_DARK} stroke={INK} stroke-width={ink} />
		<circle cx="0" cy="0.72" r="0.14" fill={WOOD_DARK} stroke={INK} stroke-width={ink} />
		<path d="M-0.6 0.5C-0.6 -0.1 -0.45 -0.68 0 -0.68C0.45 -0.68 0.6 -0.1 0.6 0.5L0.78 0.66H-0.78Z" fill={bellNote(note).fill} stroke={INK} stroke-width={ink} stroke-linejoin="round" />
		<path d="M-0.32 0.3C-0.32 -0.1 -0.24 -0.42 -0.06 -0.5" fill="none" stroke={bellNote(note).light} stroke-width={ink * 1.6} stroke-linecap="round" />
	{:else if kind === 'xilofone'}
		<rect x="-1.35" y="-0.42" width="2.7" height="0.16" fill={WOOD} stroke={INK} stroke-width={ink} />
		<rect x="-1.35" y="0.26" width="2.7" height="0.16" fill={WOOD} stroke={INK} stroke-width={ink} />
		{#each ['#E2363A', '#FAD01D', '#2A9D4B', '#0254FF'] as color, index (color)}
			<rect x={-1.15 + index * 0.6} y={-0.68 + index * 0.15} width="0.5" height={1.36 - index * 0.15} rx="0.06" fill={color} stroke={INK} stroke-width={ink} />
		{/each}
	{:else}
		<rect x="-1.5" y="-0.08" width="3" height="0.16" fill="#E2363A" stroke={INK} stroke-width={ink} />
		<circle cx="-1.5" cy="0" r="0.26" fill={WOOD} stroke={INK} stroke-width={ink} />
		<circle cx="1.5" cy="0" r="0.26" fill={WOOD} stroke={INK} stroke-width={ink} />
	{/if}
{/snippet}

{#snippet ball()}
	<circle r={MARBLE_RADIUS * spacing} fill="#8FB3FF" stroke={INK} stroke-width="2" />
	<circle cx={-MARBLE_RADIUS * spacing * 0.35} cy={-MARBLE_RADIUS * spacing * 0.35} r={MARBLE_RADIUS * spacing * 0.3} fill="#FFFFFF" />
{/snippet}

<main class="marble" bind:this={shell}>
	<header class="bar" bind:this={bar}>
		<h1>engenhoca de bolinha de gude</h1>
		<button
			type="button"
			class="help-toggle"
			bind:this={helpButton}
			aria-expanded={helpOpen}
			aria-controls="marble-help"
			onclick={() => (helpOpen = !helpOpen)}
		>
			como usar
		</button>
		<button type="button" class="primary" onclick={() => (running ? stop(null) : drop())}>
			{running ? 'parar' : 'soltar bolinha'}
		</button>
		{#if running || ending}
			<p class="time" role="status">{ending ? `${ENDINGS[ending]} em ${seconds(elapsed)}` : seconds(elapsed)}</p>
		{/if}
		{#if selected?.type === 'piece' && !running}
			<button type="button" class="small" aria-label="Girar para a esquerda" onclick={() => turn(-1)}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v6h6M4.5 10A8 8 0 1 1 6 16.5" /></svg>
			</button>
			<button type="button" class="small" aria-label="Girar para a direita" onclick={() => turn(1)}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4v6h-6M19.5 10A8 8 0 1 0 18 16.5" /></svg>
			</button>
		{/if}
		{#if selected && !running}
			<button type="button" onclick={remove}>tirar</button>
		{/if}
		<button type="button" disabled={running} onclick={clear}>limpar</button>
	</header>

	<div class="stage" bind:this={stage}>
		<section class="card" id="marble-help" bind:this={helpCard} hidden={!helpOpen} aria-labelledby="marble-help-title">
			<div class="card-head">
				<h2 id="marble-help-title">Como montar</h2>
				<button type="button" class="small" aria-label="Fechar" onclick={closeHelp}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</div>
			<ol>
				<li>Para fazer uma <b>rampa</b>, escolha <b>rampa</b> na caixa, toque num furo e depois em outro: a rampa vai de um ao outro. A <b>cor</b> se escolhe embaixo da caixa. Para outra rampa, escolha <b>rampa</b> de novo.</li>
				<li><b>Arraste</b> uma peça da caixa até o painel: ela se prende no furo mais perto.</li>
				<li>Toque numa peça para <b>girar</b> ou <b>tirar</b>. Num <b>sino</b>, escolha a cor: cada cor toca um som diferente. Arraste a peça para mudar de lugar, ou para fora do painel para tirar.</li>
				<li>Arraste a <b>bolinha</b> em cima do painel para escolher de onde ela cai, e toque em <b>soltar bolinha</b>. Dá para fazer ela descer bem devagar?</li>
				<li>Toque numa rampa para escolher; depois <b>arraste</b> para mudar de lugar, ou mude a cor ou tire. <b>limpar</b> tira tudo.</li>
			</ol>
			<p>A sua engenhoca fica salva neste navegador.</p>
		</section>

		<aside class="box" bind:this={box} aria-label="Caixa de peças">
			<button type="button" class="piece-button ramp-button" aria-pressed={ramp} disabled={(full && !ramp) || running} onclick={toggleRamp}>
				<svg viewBox="-2 -1.2 4 2.4" aria-hidden="true">{@render art('rampa', 0.09)}</svg>
				rampa
			</button>
			<!-- Over the box, shown only while the ramp, a ramp or a bell is picked; on a short screen, its last row. A bell's
			     colours are its notes, and no note's name shows. -->
			<div class="paints" class:bells={pickedBell !== null} role="group" aria-label={pickedBell ? 'Cor do sino' : 'Cor da rampa'} hidden={!showPaints} inert={!showPaints}>
				{#if pickedBell}
					{#each BELL_NOTES as note (note.kind)}
						<button type="button" class="paint bell" aria-label="sino {note.color}" aria-pressed={pickedBell.note === note.kind} onclick={() => chooseNote(note.kind)}>
							<svg viewBox="-1 -1 2 2" aria-hidden="true">{@render art('sino', 0.12, note.kind)}</svg>
						</button>
					{/each}
				{:else}
					{#each RAIL_COLORS as color (color.kind)}
						<button
							type="button"
							class="paint"
							aria-label={color.name}
							aria-pressed={currentPaint === color.kind}
							style:background={color.fill}
							onclick={() => choosePaint(color.kind)}
						></button>
					{/each}
				{/if}
			</div>
			{#each PIECES as piece (piece.kind)}
				<button
					type="button"
					class="piece-button"
					disabled={full || running}
					onpointerdown={(event) => onBoxDown(event, piece.kind)}
					onpointermove={onBoxMove}
					onpointerup={onBoxUp}
					onpointercancel={onBoxUp}
					onclick={() => onBoxClick(piece.kind)}
				>
					<svg viewBox="-2 -1.2 4 2.4" aria-hidden="true">{@render art(piece.kind, 0.09, bellPaint)}</svg>
					{piece.name}
				</button>
			{/each}
		</aside>

		<svg
			class="board"
			class:focused
			class:making={ramp}
			bind:this={board}
			width={width + SHADOW}
			height={above + height + SHADOW}
			viewBox="0 {-above} {width + SHADOW} {above + height + SHADOW}"
			role="application"
			aria-label="Painel perfurado, {COLUMNS} por {ROWS} furos. Setas movem o cursor; com a rampa escolhida, espaço toca no furo, para começar ou terminar uma rampa."
			tabindex="0"
			onpointerdown={onBoardDown}
			onpointermove={onBoardMove}
			onpointerup={onBoardUp}
			onpointercancel={onBoardUp}
			onkeydown={onBoardKey}
			onfocus={(event) => (focused = (event.currentTarget as Element).matches(':focus-visible'))}
			onblur={() => (focused = false)}
		>
			<rect class="shadow" x={SHADOW} y={SHADOW} {width} {height} />
			<rect x="1.5" y="1.5" width={width - 3} height={height - 3} fill="#C99A6B" stroke={INK} stroke-width="3" />
			{#each Array.from({ length: ROWS }, (_, row) => row) as row (row)}
				{#each Array.from({ length: COLUMNS }, (_, column) => column) as column (column)}
					<circle cx={holeX(column)} cy={holeY(row)} r={Math.max(2, spacing * 0.12)} fill="#7A5634" />
				{/each}
			{/each}

			{#each run.rails as rail, index (index)}
				{@const x1 = holeX(rail.from.column)}
				{@const y1 = holeY(rail.from.row)}
				{@const x2 = holeX(rail.to.column)}
				{@const y2 = holeY(rail.to.row)}
				<g data-rail={index} class="rail" class:picked={selected?.type === 'rail' && selected.index === index}>
					{#if selected?.type === 'rail' && selected.index === index}
						<line {x1} {y1} {x2} {y2} stroke="#FAD01D" stroke-width={spacing * 0.42 + 10} stroke-linecap="round" />
					{/if}
					<line {x1} {y1} {x2} {y2} stroke={INK} stroke-width={spacing * 0.42 + 4} stroke-linecap="round" />
					<line {x1} {y1} {x2} {y2} stroke={railColor(rail.color).fill} stroke-width={spacing * 0.42} stroke-linecap="round" />
					<line x1={x1} y1={y1 - spacing * 0.1} x2={x2} y2={y2 - spacing * 0.1} stroke={railColor(rail.color).top} stroke-width={Math.max(1, spacing * 0.06)} stroke-linecap="round" />
					{#each [rail.from, rail.to] as end, side (side)}
						<circle cx={holeX(end.column)} cy={holeY(end.row)} r={spacing * 0.14} fill={WOOD_DARK} stroke={INK} stroke-width="1.5" />
					{/each}
				</g>
			{/each}

			{#each run.pieces as piece, index (index)}
				{@const size = BOXES[piece.kind]}
				<g
					data-piece={index}
					class="piece"
					class:leaving={drag?.type === 'move' && drag.index === index && drag.outside}
					transform="translate({holeX(piece.column)} {holeY(piece.row)}) rotate({piece.turn * 45}) scale({spacing})"
				>
					<rect x={-size.width / 2} y={-size.height / 2} width={size.width} height={size.height} fill="transparent" />
					{#if selected?.type === 'piece' && selected.index === index}
						<rect
							x={-size.width / 2}
							y={-size.height / 2}
							width={size.width}
							height={size.height}
							rx="0.15"
							fill="rgb(250 208 29 / 0.25)"
							stroke="#FAD01D"
							stroke-width={3 / spacing}
							stroke-dasharray="{6 / spacing} {4 / spacing}"
						/>
					{/if}
					{@render art(piece.kind, 2 / spacing, piece.note)}
				</g>
			{/each}

			{#if railStart}
				{@const sx = holeX(railStart.column)}
				{@const sy = holeY(railStart.row)}
				{#if pointer}
					<line x1={sx} y1={sy} x2={pointer.x} y2={pointer.y} stroke={INK} stroke-width={spacing * 0.42} stroke-linecap="round" stroke-dasharray="{spacing * 0.3} {spacing * 0.3}" opacity="0.45" pointer-events="none" />
				{/if}
				<circle cx={sx} cy={sy} r={spacing * 0.3} fill="none" stroke="#FAD01D" stroke-width="4" pointer-events="none" />
			{/if}

			<!-- The drop point: the marble itself, waiting on the board's top edge, outside it, dragged left and right; it
			     falls from there. Once dropped, it is the marble that rolls. -->
			{#if marble}
				<g transform="translate({marble.x * spacing} {marble.y * spacing})" pointer-events="none">
					{@render ball()}
				</g>
			{:else}
				<g data-start class="start" transform="translate({dropMarble(run.start).x * spacing} {-MARBLE_RADIUS * spacing - 2})">
					<rect x={-spacing * 0.5} y={MARBLE_RADIUS * spacing + 2 - above} width={spacing} height={above} fill="transparent" />
					{@render ball()}
				</g>
			{/if}

			{#if focused}
				<circle class="cursor" cx={holeX(cursor.column)} cy={holeY(cursor.row)} r={spacing * 0.38} />
			{/if}
		</svg>
	</div>

	{#if drag?.type === 'new' && drag.moved}
		<svg class="ghost" style:left="{drag.x}px" style:top="{drag.y}px" width={spacing * 4} height={spacing * 4} viewBox="-2 -2 4 4" aria-hidden="true">
			{@render art(drag.kind, 2 / spacing, bellPaint)}
		</svg>
	{/if}
</main>

<style>
	:global(html),
	:global(body) {
		height: 100%;
	}

	.marble {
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

	button:disabled {
		opacity: 0.45;
		box-shadow: none;
		cursor: default;
		transform: none;
	}

	button svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
		stroke-linejoin: round;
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
		gap: var(--space-4);
		align-items: center;
		justify-content: center;
		min-height: 0;
		padding: var(--space-4);
		overflow: hidden;
	}

	/* The box of pieces: one button per piece, its drawing above its name; it is dragged onto the board. */
	.box {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
		flex: none;
		width: 200px;
		align-self: center;
		position: relative;
	}

	.piece-button {
		flex-direction: column;
		gap: 2px;
		min-height: 0;
		padding: var(--space-1);
		font-size: var(--text-body-sm);
		min-width: 0;
		overflow: hidden;
		touch-action: none;
		cursor: grab;
	}

	.ramp-button {
		cursor: pointer;
	}

	/* The ramp while picked: yellow and pressed in, until it is tapped again. */
	.ramp-button[aria-pressed='true'] {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		box-shadow: none;
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
	}

	/* The ramp's colours, a row of swatches under the box while the ramp or a ramp is picked; the chosen one is ringed. */
	.paints {
		position: absolute;
		bottom: calc(100% + var(--space-2));
		left: 0;
		right: 0;
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: var(--space-1);
	}

	.paints[hidden] {
		display: none;
	}

	.paints.bells {
		grid-template-columns: repeat(5, minmax(0, 1fr));
	}

	/* A bell's colour: the bell itself, in its colour, on white. */
	.paint.bell {
		background: var(--color-white);
	}

	.paint.bell svg {
		width: 80%;
		height: 80%;
		fill: initial;
		stroke: initial;
		stroke-width: initial;
	}

	.paint {
		width: 100%;
		min-height: 0;
		aspect-ratio: 1;
		padding: 0;
		box-shadow: none;
	}

	.paint[aria-pressed='true'] {
		outline: 3px solid var(--color-bg-highlight);
		outline-offset: 1px;
		box-shadow: inset 0 0 0 3px var(--color-white);
	}

	.piece-button svg {
		width: 64px;
		height: 38px;
		fill: initial;
		stroke: initial;
		stroke-width: initial;
	}

	.board {
		flex: none;
		display: block;
		touch-action: none;
		user-select: none;
		cursor: pointer;
	}

	.board:focus {
		outline: none;
	}

	.board.focused {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-1);
	}

	.board.making {
		cursor: crosshair;
	}

	.rail {
		cursor: pointer;
	}

	.rail.picked {
		cursor: grab;
	}

	.board.making .rail {
		cursor: crosshair;
	}

	.start {
		cursor: ew-resize;
	}

	.shadow {
		fill: var(--color-shadow);
	}

	/* The time and how the run ended, on a white tag in the bar. */
	.time {
		margin: 0;
		padding: var(--space-1) var(--space-3);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		color: var(--color-fg-strong);
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
		font-variant-numeric: tabular-nums;
	}

	.piece {
		cursor: grab;
	}

	.piece.leaving {
		opacity: 0.4;
	}

	.cursor {
		fill: none;
		stroke: var(--color-yellow);
		stroke-width: 3;
		pointer-events: none;
	}

	/* The piece being brought from the box, under the pointer. */
	.ghost {
		position: fixed;
		z-index: 3;
		transform: translate(-50%, -50%);
		pointer-events: none;
		opacity: 0.85;
	}

	.card {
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

	@media (max-height: 500px) {
		/* The bar and the box in a column on the left, the board on the right from top to bottom. */
		.marble {
			position: relative;
			display: grid;
			grid-template-columns: 264px minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
			overflow: hidden;
		}

		.bar {
			grid-column: 1;
			grid-row: 1;
			gap: var(--space-2);
			padding: var(--space-2) var(--space-3);
			border-right: var(--stroke-button) solid var(--color-border);
		}

		h1 {
			flex-basis: 100%;
		}

		.help-toggle {
			margin-right: 0;
		}

		.bar button {
			padding: var(--space-1) var(--space-2);
		}

		.bar .small {
			padding: 0;
		}

		.stage {
			display: contents;
		}

		.box {
			grid-column: 1;
			grid-row: 2;
			align-self: stretch;
			align-content: start;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			width: auto;
			padding: var(--space-2) var(--space-3);
			overflow-y: auto;
			border-right: var(--stroke-button) solid var(--color-border);
		}

		/* The colours under the pieces, so the ramp shares its row with them. */
		/* On a short screen the colours take the last row instead, kept in place when hidden so the box does not jump. */
		.paints {
			position: static;
			grid-column: 1 / -1;
			order: 1;
		}

		.paints[hidden] {
			display: grid;
			visibility: hidden;
		}

		.board {
			grid-column: 2;
			grid-row: 1 / -1;
			align-self: center;
			justify-self: center;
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
			gap: var(--space-3);
			padding: var(--space-2);
		}


		.piece-button {
			padding: 2px;
			font-size: 11px;
		}

		.piece-button svg {
			width: 44px;
			height: 26px;
		}

		.card {
			padding: var(--space-3) var(--space-4);
			font-size: var(--text-body-sm);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		button:hover,
		button:active {
			transform: none;
		}
	}
</style>
