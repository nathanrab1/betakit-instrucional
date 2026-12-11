<script lang="ts">
	import { onMount } from 'svelte';
	import { onFrameShown } from '../lib/frameShown';
	import { FAMILIES, MODULES, moduleDef, type Family, type ModuleDef } from '../bench/catalog';
	import {
		hangsFrom,
		jackPose,
		jackTaken,
		partFrame,
		rotate,
		sameJack,
		type Bench,
		type Cable,
		type JackPose,
		type JackRef,
		type Part,
		type Turn,
	} from '../bench/geometry';
	import { PRESETS, testPreset, type Preset } from '../bench/presets';
	import { BENCH_TEST_PARAM, readBenchTest } from '../bench/testMessage';
	import { readBenchSession, writeBenchSession } from '../bench/session';
	import { DEFAULT_LEVEL, HELD_TYPES, SLIDER_TYPES, TOGGLE_TYPES, simulate, type Look } from '../bench/simulate';
	import ModuleArt from './ModuleArt.svelte';

	/** Screen pixels per millimetre: the default, and the limits of the zoom. */
	const DEFAULT_SCALE = 3;
	const MIN_SCALE = 1;
	const MAX_SCALE = 12;
	const WHEEL_STEP = 1.0015;
	const BUTTON_STEP = 1.25;
	/** A press that moves less than this many screen pixels is a tap, not a drag. */
	const TAP_SLOP = 5;
	/** How close, in screen pixels, a released cable or a dragged benjamim must come to a jack to plug in. */
	const REACH = 24;
	/** The plug at each end of a cable, out from the jack's mouth, in millimetres. */
	const PLUG_LENGTH = 8;
	const PLUG_WIDTH = 4;
	const MAX_UNDO = 50;

	let bench = $state<Bench>(readBenchSession());
	let view = $state({ x: 0, y: 0, scale: DEFAULT_SCALE });
	let selected = $state<{ kind: 'part' | 'cable'; uid: string } | null>(null);
	/** The first jack of a cable made by two taps, waiting for the second. */
	let pending = $state<JackRef | null>(null);
	/** A cable being pulled: where it starts and where its loose end is, in the world. */
	let pulling = $state<{ from: JackRef; x: number; y: number } | null>(null);
	/** The mouse over the bench with no button down, in the world: a pending cable follows it. */
	let hover = $state<{ x: number; y: number } | null>(null);
	/** A module dragged out of the list: its type and the pointer on screen. */
	/** A part dragged over the rail or the drawer: dropped there, it leaves the bench with its cables. */
	let discarding = $state(false);
	let carrying = $state<{ type: string; x: number; y: number; overBench: boolean } | null>(null);
	let undoCount = $state(0);
	/** The simulation: while it runs the circuit is used, not edited. */
	let running = $state(false);
	/** False while the map hides this page's dialog: the motors' turning frames wait for it to show again. */
	let shown = $state(true);

	$effect(() => onFrameShown((value) => (shown = value)));
	/** Momentary modules held down, by pointer: the button, the touch pads. */
	let holds = $state<{ pointerId: number; uid: string }[]>([]);
	/** The Motor DC propellers' angles, and the clock that shakes vibrating modules. */
	let spins = $state<Record<string, number>>({});
	let clock = $state(0);
	const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** Inside the map's bench dialog, whose bar already names the bench, the page's own title is hidden. */
	const embedded = typeof window !== 'undefined' && window.self !== window.top;

	let surface: HTMLDivElement | undefined = $state();
	let history: string[] = [];
	let uidCounter = 0;

	type Gesture =
		| { kind: 'pan'; lastX: number; lastY: number }
		| { kind: 'part'; uid: string; startX: number; startY: number; partX: number; partY: number; before: string; moved: boolean }
		| { kind: 'cable'; from: JackRef; startX: number; startY: number; before: string; regrab: boolean }
		| { kind: 'pinch'; distance: number; midX: number; midY: number };

	const pointers = new Map<number, { x: number; y: number }>();
	let gesture: Gesture | null = null;

	const held = $derived(new Set(holds.map((hold) => hold.uid)));
	const readings = $derived(running ? simulate(bench, held) : null);

	function lookOf(part: Part): Look {
		const reading = readings?.get(part.uid);
		return {
			energy: reading?.energy ?? false,
			signal: reading?.signal ?? 0,
			held: held.has(part.uid),
			on: !!part.controls?.on,
			value: part.controls?.value ?? DEFAULT_LEVEL,
			reverse: !!part.controls?.reverse,
			spin: spins[part.uid] ?? 0,
		};
	}

	/** A vibrating module (Motor de Vibração running) trembles around its place. */
	function tremble(part: Part): { x: number; y: number } {
		if (!running || reducedMotion) {
			return { x: 0, y: 0 };
		}

		const strength = part.type === 'motor-vibracao' ? (readings?.get(part.uid)?.signal ?? 0) : 0;

		if (strength <= 0) {
			return { x: 0, y: 0 };
		}

		const phase = clock / 16 + part.uid.length;
		return { x: Math.sin(phase * 2.3) * 0.9 * strength, y: Math.cos(phase * 3.1) * 0.6 * strength };
	}

	const selectedPart = $derived(selected?.kind === 'part' ? bench.parts.find((part) => part.uid === selected?.uid) : undefined);
	const zoomPercent = $derived(Math.round((view.scale / DEFAULT_SCALE) * 100));

	$effect(() => {
		writeBenchSession($state.snapshot(bench));
	});

	onMount(() => {
		fit();

		// “testar na bancada” on the module cards: by address outside the map, by message from the map inside it.
		const test = (moduleId: string | null) => {
			const preset = moduleId ? testPreset(moduleId) : null;

			if (!preset) {
				return;
			}

			if (running) {
				toggleSimulation();
			}

			choosePreset(preset);
		};
		const params = new URLSearchParams(window.location.search);
		test(params.get(BENCH_TEST_PARAM));
		const onMessage = (event: MessageEvent) => {
			if (event.source === window.parent && event.origin === window.location.origin) {
				test(readBenchTest(event.data));
			}
		};
		window.addEventListener('message', onMessage);

		const wheel = (event: WheelEvent) => {
			event.preventDefault();
			const point = local(event);
			zoomAt(point.x, point.y, Math.pow(WHEEL_STEP, -event.deltaY * (event.deltaMode === 1 ? 16 : 1)));
		};

		surface?.addEventListener('wheel', wheel, { passive: false });

		// When the drawer opens or closes, or the window changes, the bench keeps its middle where it was.
		let size = surface ? { width: surface.clientWidth, height: surface.clientHeight } : null;
		const resize = new ResizeObserver(() => {
			if (!surface || !size) {
				return;
			}

			const next = { width: surface.clientWidth, height: surface.clientHeight };
			view = { ...view, x: view.x + (next.width - size.width) / 2, y: view.y + (next.height - size.height) / 2 };
			size = next;
		});

		if (surface) {
			resize.observe(surface);
		}

		return () => {
			surface?.removeEventListener('wheel', wheel);
			window.removeEventListener('message', onMessage);
			resize.disconnect();
		};
	});

	// ---------------------------------------------------------------- simulation

	let audio: { context: AudioContext; gain: GainNode; oscillator: OscillatorNode } | null = null;

	/** The buzzer is an active one: a fixed tone, louder as the signal grows. All buzzers share one tone. */
	function startSound(): void {
		try {
			const context = new AudioContext();
			const oscillator = context.createOscillator();
			const gain = context.createGain();
			oscillator.type = 'square';
			oscillator.frequency.value = 2300;
			gain.gain.value = 0;
			oscillator.connect(gain).connect(context.destination);
			oscillator.start();
			audio = { context, gain, oscillator };
		} catch {
			audio = null;
		}
	}

	function stopSound(): void {
		audio?.oscillator.stop();
		void audio?.context.close();
		audio = null;
	}

	$effect(() => {
		let loudest = 0;

		for (const part of bench.parts) {
			if (part.type === 'buzzer') {
				loudest = Math.max(loudest, readings?.get(part.uid)?.signal ?? 0);
			}
		}

		if (audio) {
			audio.gain.gain.setTargetAtTime(loudest * 0.05, audio.context.currentTime, 0.015);
		}
	});

	function toggleSimulation(): void {
		running = !running;
		holds = [];
		pending = null;
		pulling = null;
		selected = null;
		gesture = null;

		if (running) {
			startSound();
		} else {
			stopSound();
			spins = {};
		}
	}

	$effect(() => {
		if (!running || !shown) {
			return;
		}

		let frame = 0;
		let last = performance.now();
		const step = (now: number) => {
			const delta = Math.min(100, now - last);
			last = now;
			clock = now;
			const next: Record<string, number> = { ...spins };
			let turning = false;

			for (const part of bench.parts) {
				const speed = part.type === 'motor-dc' ? (readings?.get(part.uid)?.signal ?? 0) : 0;

				if (speed > 0) {
					// Full speed: two turns a second.
					next[part.uid] = ((next[part.uid] ?? 0) + (part.controls?.reverse ? -1 : 1) * speed * 0.72 * delta) % 360;
					turning = true;
				}
			}

			if (turning) {
				spins = next;
			}

			frame = requestAnimationFrame(step);
		};

		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});

	$effect(() => () => stopSound());

	function setControl(part: Part, change: Partial<NonNullable<Part['controls']>>): void {
		part.controls = { ...part.controls, ...change };
	}

	function newUid(prefix: string): string {
		uidCounter += 1;
		return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
	}

	// ---------------------------------------------------------------- history

	function snapshot(): string {
		return JSON.stringify($state.snapshot(bench));
	}

	function remember(before: string): void {
		history.push(before);

		if (history.length > MAX_UNDO) {
			history.shift();
		}

		undoCount = history.length;
	}

	function undo(): void {
		const before = history.pop();

		if (!before) {
			return;
		}

		bench = JSON.parse(before) as Bench;
		undoCount = history.length;
		selected = null;
		pending = null;
	}

	// ---------------------------------------------------------------- view

	function local(event: { clientX: number; clientY: number }): { x: number; y: number } {
		const rect = surface?.getBoundingClientRect();
		return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
	}

	function toWorld(x: number, y: number): { x: number; y: number } {
		return { x: (x - view.x) / view.scale, y: (y - view.y) / view.scale };
	}

	function zoomAt(x: number, y: number, factor: number): void {
		const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
		const ratio = scale / view.scale;
		view = { x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio, scale };
	}

	function zoomButton(factor: number): void {
		const rect = surface?.getBoundingClientRect();
		zoomAt((rect?.width ?? 0) / 2, (rect?.height ?? 0) / 2, factor);
	}

	/** Shows every part, or the default zoom around the origin when the bench is empty. */
	function fit(): void {
		const rect = surface?.getBoundingClientRect();
		const width = rect?.width ?? 800;
		const height = rect?.height ?? 600;

		if (bench.parts.length === 0) {
			view = { x: width / 2, y: height / 2, scale: DEFAULT_SCALE };
			return;
		}

		let left = Infinity;
		let top = Infinity;
		let right = -Infinity;
		let bottom = -Infinity;

		for (const part of bench.parts) {
			const def = moduleDef(part.type);
			const frame = partFrame(part, bench.parts);

			if (!def) {
				continue;
			}

			const half = frame.rot % 2 === 0 ? { x: def.halfWidth, y: def.halfHeight } : { x: def.halfHeight, y: def.halfWidth };
			left = Math.min(left, frame.x - half.x - PLUG_LENGTH);
			right = Math.max(right, frame.x + half.x + PLUG_LENGTH);
			top = Math.min(top, frame.y - half.y - PLUG_LENGTH);
			bottom = Math.max(bottom, frame.y + half.y + PLUG_LENGTH);
		}

		const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(width / (right - left), height / (bottom - top)) * 0.85));
		view = { x: width / 2 - ((left + right) / 2) * scale, y: height / 2 - ((top + bottom) / 2) * scale, scale };
	}

	// ---------------------------------------------------------------- parts

	/** A free spot near the middle of the view, so new parts do not land on each other. */
	function freeSpot(): { x: number; y: number } {
		const rect = surface?.getBoundingClientRect();
		const centre = toWorld((rect?.width ?? 800) / 2, (rect?.height ?? 600) / 2);
		let spot = centre;

		for (let step = 1; step < 40; step += 1) {
			if (!bench.parts.some((part) => Math.hypot(part.x - spot.x, part.y - spot.y) < 12)) {
				break;
			}

			spot = { x: centre.x + step * 14, y: centre.y + step * 14 };
		}

		return spot;
	}

	function addPart(type: string, at: { x: number; y: number }): void {
		remember(snapshot());
		const part: Part = { uid: newUid('p'), type, x: Math.round(at.x), y: Math.round(at.y), rot: 0 };
		bench.parts.push(part);
		selected = { kind: 'part', uid: part.uid };
		pending = null;
	}

	/** Puts a part where it is drawn and forgets the jack it hung from. */
	function detach(part: Part): void {
		if (!part.attach) {
			return;
		}

		const frame = partFrame(part, bench.parts);
		part.x = frame.x;
		part.y = frame.y;
		part.rot = frame.rot;
		delete part.attach;
	}

	function rotateSelected(): void {
		const part = selectedPart;

		if (!part || part.attach) {
			return;
		}

		remember(snapshot());
		// Benjamins plugged into this part are placed from its jacks and turn with it.
		part.rot = ((part.rot + 1) % 4) as Turn;
	}

	function deleteSelected(): void {
		if (!selected) {
			return;
		}

		remember(snapshot());

		if (selected.kind === 'cable') {
			const uid = selected.uid;
			bench.cables = bench.cables.filter((cable) => cable.uid !== uid);
		} else {
			removePart(selected.uid);
		}

		selected = null;
	}

	// ---------------------------------------------------------------- ready-made projects

	/** A project waiting for the participant to agree to clear the bench. */
	let confirming = $state.raw<Preset | null>(null);
	let confirmDialog: HTMLDialogElement | undefined = $state();

	function choosePreset(preset: Preset): void {
		if (bench.parts.length === 0) {
			openPreset(preset);
			return;
		}

		confirming = preset;
	}

	/** Replaces the bench with a ready-made project; “desfazer” brings the old bench back. */
	function openPreset(preset: Preset): void {
		remember(snapshot());
		bench.parts = structuredClone(preset.bench.parts);
		bench.cables = structuredClone(preset.bench.cables);
		selected = null;
		pending = null;
		confirming = null;
		fit();
	}

	$effect(() => {
		if (confirming && confirmDialog && !confirmDialog.open) {
			confirmDialog.showModal();
		} else if (!confirming && confirmDialog?.open) {
			confirmDialog.close();
		}
	});

	/** Takes everything off the bench; “desfazer” brings it back. */
	function clearBench(): void {
		if (bench.parts.length === 0 && bench.cables.length === 0) {
			return;
		}

		remember(snapshot());
		bench.parts = [];
		bench.cables = [];
		selected = null;
		pending = null;
	}

	/** Takes a part off the bench with its cables; benjamins plugged into it stay where they are. */
	function removePart(uid: string): void {
		for (const part of bench.parts) {
			if (part.attach?.part === uid) {
				detach(part);
			}
		}

		bench.cables = bench.cables.filter((cable) => cable.a.part !== uid && cable.b.part !== uid);
		bench.parts = bench.parts.filter((part) => part.uid !== uid);
	}

	// ---------------------------------------------------------------- jacks

	/** Every free jack that a cable may end in, with its pose. A plug is never one. */
	function freeJacks(except?: string): { ref: JackRef; pose: JackPose }[] {
		const found: { ref: JackRef; pose: JackPose }[] = [];

		for (const part of bench.parts) {
			if (part.uid === except) {
				continue;
			}

			for (const jack of moduleDef(part.type)?.jacks ?? []) {
				const ref = { part: part.uid, jack: jack.id };
				const pose = jackPose(part, jack.id, bench.parts);

				if (pose && !jackTaken(bench, ref)) {
					found.push({ ref, pose });
				}
			}
		}

		return found;
	}

	function nearestJack(world: { x: number; y: number }, candidates: { ref: JackRef; pose: JackPose }[]): JackRef | null {
		let best: JackRef | null = null;
		let bestDistance = REACH / view.scale;

		for (const candidate of candidates) {
			const distance = Math.hypot(candidate.pose.x - world.x, candidate.pose.y - world.y);

			if (distance <= bestDistance) {
				best = candidate.ref;
				bestDistance = distance;
			}
		}

		return best;
	}

	function connect(a: JackRef, b: JackRef, before: string): boolean {
		if (a.part === b.part || jackTaken(bench, a) || jackTaken(bench, b)) {
			return false;
		}

		remember(before);
		const cable: Cable = { uid: newUid('c'), a, b };
		bench.cables.push(cable);
		selected = null;
		return true;
	}

	/** While a benjamim is dragged, its plug goes into a free jack when its tip comes close to one. */
	function snapBenjamim(part: Part): void {
		const def = moduleDef(part.type);
		const plug = def?.jacks.find((jack) => jack.plug);

		if (!plug) {
			return;
		}

		// Its own jack would otherwise count as taken by itself.
		delete part.attach;
		const tip = rotate(plug.x, plug.y, part.rot);
		const world = { x: part.x + tip.x, y: part.y + tip.y };
		const candidates = freeJacks(part.uid).filter((candidate) => {
			const host = bench.parts.find((other) => other.uid === candidate.ref.part);
			return host && !hangsFrom(host, part.uid, bench.parts);
		});
		const target = nearestJack(world, candidates);

		if (target) {
			part.attach = target;
		} else {
			delete part.attach;
		}
	}

	// ---------------------------------------------------------------- pointer on the bench

	function targetOf(event: PointerEvent): { jack?: JackRef; part?: string; cable?: string } {
		const element = event.target instanceof Element ? event.target : null;
		const jack = element?.closest<SVGElement>('[data-jack]');
		const part = element?.closest<SVGElement>('[data-part]');
		const cable = element?.closest<SVGElement>('[data-cable]');

		if (jack?.dataset.jack && jack.dataset.owner) {
			return { jack: { part: jack.dataset.owner, jack: jack.dataset.jack } };
		}

		return { part: part?.dataset.part, cable: cable?.dataset.cable };
	}

	function onPointerDown(event: PointerEvent): void {
		if ((event.button !== 0 && event.pointerType === 'mouse') || (event.target as Element | null)?.closest('.zoom, .slider')) {
			return;
		}

		const point = local(event);
		surface?.setPointerCapture(event.pointerId);

		// A finger holding a button stays out of pans and pinches, so two buttons can be held at once.
		if (running) {
			const pressed = targetOf(event).part;
			const part = pressed ? bench.parts.find((candidate) => candidate.uid === pressed) : undefined;

			if (part && HELD_TYPES.has(part.type)) {
				holds = [...holds, { pointerId: event.pointerId, uid: part.uid }];
				return;
			}
		}

		pointers.set(event.pointerId, point);

		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()];
			finishGesture(null);
			gesture = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
			return;
		}

		if (pointers.size > 2) {
			return;
		}

		const target = targetOf(event);
		const world = toWorld(point.x, point.y);

		if (running) {
			const part = target.part ? bench.parts.find((candidate) => candidate.uid === target.part) : undefined;

			if (part && TOGGLE_TYPES.has(part.type)) {
				if (part.type === 'motor-dc') {
					setControl(part, { reverse: !part.controls?.reverse });
				} else {
					setControl(part, { on: !part.controls?.on });
				}

				return;
			}

			gesture = { kind: 'pan', lastX: point.x, lastY: point.y };
			return;
		}

		if (target.jack) {
			const ref = target.jack;

			if (pending && !sameJack(pending, ref)) {
				connect(pending, ref, snapshot());
				pending = null;
				return;
			}

			if (pending) {
				// A second click on the same jack lets the cable go.
				pending = null;
				return;
			}

			const held = bench.cables.find((cable) => sameJack(cable.a, ref) || sameJack(cable.b, ref));
			const before = snapshot();

			if (held) {
				// Pulling a plugged cable end out: the cable hangs from its other end until it is dropped.
				const other = sameJack(held.a, ref) ? held.b : held.a;
				bench.cables = bench.cables.filter((cable) => cable.uid !== held.uid);
				gesture = { kind: 'cable', from: other, startX: point.x, startY: point.y, before, regrab: true };
				pulling = { from: other, x: world.x, y: world.y };
			} else {
				gesture = { kind: 'cable', from: ref, startX: point.x, startY: point.y, before, regrab: false };
				pulling = { from: ref, x: world.x, y: world.y };
			}

			selected = null;
			return;
		}

		pending = null;

		if (target.part) {
			const part = bench.parts.find((candidate) => candidate.uid === target.part);

			if (part) {
				selected = { kind: 'part', uid: part.uid };
				const frame = partFrame(part, bench.parts);
				gesture = {
					kind: 'part',
					uid: part.uid,
					startX: world.x,
					startY: world.y,
					partX: frame.x,
					partY: frame.y,
					before: snapshot(),
					moved: false,
				};
			}

			return;
		}

		if (target.cable) {
			selected = { kind: 'cable', uid: target.cable };
			return;
		}

		selected = null;
		gesture = { kind: 'pan', lastX: point.x, lastY: point.y };
	}

	function onPointerMove(event: PointerEvent): void {
		if (!pointers.has(event.pointerId)) {
			// Between the two clicks of a cable, its loose end follows the mouse.
			if (pending) {
				const point = local(event);
				hover = toWorld(point.x, point.y);
			}

			return;
		}

		const point = local(event);
		pointers.set(event.pointerId, point);

		if (!gesture) {
			return;
		}

		if (gesture.kind === 'pinch') {
			const [a, b] = [...pointers.values()];

			if (!a || !b) {
				return;
			}

			const distance = Math.hypot(a.x - b.x, a.y - b.y);
			const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
			view = { ...view, x: view.x + mid.x - gesture.midX, y: view.y + mid.y - gesture.midY };
			zoomAt(mid.x, mid.y, distance / Math.max(1, gesture.distance));
			gesture = { kind: 'pinch', distance, midX: mid.x, midY: mid.y };
			return;
		}

		if (gesture.kind === 'pan') {
			view = { ...view, x: view.x + point.x - gesture.lastX, y: view.y + point.y - gesture.lastY };
			gesture = { ...gesture, lastX: point.x, lastY: point.y };
			return;
		}

		const world = toWorld(point.x, point.y);

		if (gesture.kind === 'cable') {
			pulling = pulling ? { ...pulling, x: world.x, y: world.y } : null;
			return;
		}

		const uid = gesture.uid;
		const part = bench.parts.find((candidate) => candidate.uid === uid);

		if (!part) {
			return;
		}

		const dx = world.x - gesture.startX;
		const dy = world.y - gesture.startY;

		if (!gesture.moved && Math.hypot(dx, dy) * view.scale < TAP_SLOP) {
			return;
		}

		if (!gesture.moved) {
			detach(part);
			gesture.moved = true;
		}

		part.x = gesture.partX + dx;
		part.y = gesture.partY + dy;
		discarding = overLibrary(event);

		if (part.type === 'benjamim') {
			snapBenjamim(part);
		}
	}

	function onPointerUp(event: PointerEvent): void {
		release(event.pointerId);

		if (!pointers.has(event.pointerId)) {
			return;
		}

		const point = local(event);
		pointers.delete(event.pointerId);

		if (gesture?.kind === 'pinch') {
			if (pointers.size < 2) {
				gesture = null;
			}

			return;
		}

		finishGesture(point);
	}

	function finishGesture(point: { x: number; y: number } | null): void {
		const current = gesture;
		const discard = discarding && point !== null;
		gesture = null;
		discarding = false;

		if (!current) {
			return;
		}

		if (current.kind === 'part' && current.moved && discard) {
			removePart(current.uid);
			selected = null;
			remember(current.before);
			return;
		}

		if (current.kind === 'part' && current.moved) {
			const part = bench.parts.find((candidate) => candidate.uid === current.uid);

			if (part && !part.attach) {
				part.x = Math.round(part.x);
				part.y = Math.round(part.y);
			}

			remember(current.before);
		}

		if (current.kind === 'cable') {
			pulling = null;
			const world = point ? toWorld(point.x, point.y) : null;
			const target = world ? nearestJack(world, freeJacks(current.from.part)) : null;
			const tapped = point && Math.hypot(point.x - current.startX, point.y - current.startY) < TAP_SLOP;

			if (target && connect(current.from, target, current.before)) {
				return;
			}

			if (current.regrab) {
				// A pulled-out cable dropped away from every jack is taken off the bench.
				remember(current.before);
				return;
			}

			if (tapped) {
				pending = current.from;
				hover = world;
			}
		}
	}

	function release(pointerId: number): void {
		if (holds.some((hold) => hold.pointerId === pointerId)) {
			holds = holds.filter((hold) => hold.pointerId !== pointerId);
		}
	}

	function onPointerCancel(event: PointerEvent): void {
		pointers.delete(event.pointerId);
		release(event.pointerId);
		finishGesture(null);
	}

	// ---------------------------------------------------------------- list of modules

	let listDrag: { pointerId: number; type: string; startX: number; startY: number; dragging: boolean } | null = null;
	let swallowClick = false;

	function onListDown(event: PointerEvent, type: string): void {
		if (event.button !== 0 && event.pointerType === 'mouse') {
			return;
		}

		listDrag = { pointerId: event.pointerId, type, startX: event.clientX, startY: event.clientY, dragging: false };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function overBench(event: PointerEvent): boolean {
		const rect = surface?.getBoundingClientRect();
		return !!rect && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
	}

	/** Over the rail or the open drawer, the strip left of the bench and below the bar. */
	function overLibrary(event: PointerEvent): boolean {
		const rect = surface?.getBoundingClientRect();
		return !!rect && event.clientX < rect.left && event.clientY >= rect.top && event.clientY <= rect.bottom;
	}

	function onListMove(event: PointerEvent): void {
		if (!listDrag || listDrag.pointerId !== event.pointerId) {
			return;
		}

		if (!listDrag.dragging && Math.hypot(event.clientX - listDrag.startX, event.clientY - listDrag.startY) < TAP_SLOP) {
			return;
		}

		listDrag.dragging = true;
		carrying = { type: listDrag.type, x: event.clientX, y: event.clientY, overBench: overBench(event) };
	}

	function onListUp(event: PointerEvent): void {
		if (!listDrag || listDrag.pointerId !== event.pointerId) {
			return;
		}

		if (listDrag.dragging) {
			swallowClick = true;

			if (overBench(event)) {
				const point = local(event);
				addPart(listDrag.type, toWorld(point.x, point.y));
			}
		}

		listDrag = null;
		carrying = null;
	}

	function onListCancel(): void {
		listDrag = null;
		carrying = null;
	}

	function onListClick(type: string): void {
		if (swallowClick) {
			swallowClick = false;
			return;
		}

		addPart(type, freeSpot());
	}

	// ---------------------------------------------------------------- keyboard

	function onKeyDown(event: KeyboardEvent): void {
		const target = event.target as HTMLElement | null;

		if (target && (target.tagName === 'INPUT' || target.isContentEditable)) {
			return;
		}

		if (running || confirming) {
			return;
		}

		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
			event.preventDefault();
			undo();
			return;
		}

		if (event.key === 'Escape') {
			pending = null;
			selected = null;
			return;
		}

		if (event.key === 'Delete' || event.key === 'Backspace') {
			if (selected) {
				event.preventDefault();
				deleteSelected();
			}

			return;
		}

		if (event.key.toLowerCase() === 'r' && !event.metaKey && !event.ctrlKey) {
			rotateSelected();
			return;
		}

		const steps: Record<string, [number, number]> = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
		const step = steps[event.key];
		const part = selectedPart;

		if (step && part && target?.closest('.bench')) {
			event.preventDefault();
			remember(snapshot());
			detach(part);
			part.x += step[0];
			part.y += step[1];
		}
	}

	// ---------------------------------------------------------------- drawing

	type DrawnCable = { uid: string; path: string; plugs: string[] };

	function plugPolygon(pose: JackPose): string {
		const end = { x: pose.x + pose.dx * PLUG_LENGTH, y: pose.y + pose.dy * PLUG_LENGTH };
		const side = { x: -pose.dy * (PLUG_WIDTH / 2), y: pose.dx * (PLUG_WIDTH / 2) };
		return [
			[pose.x + side.x, pose.y + side.y],
			[end.x + side.x, end.y + side.y],
			[end.x - side.x, end.y - side.y],
			[pose.x - side.x, pose.y - side.y],
		]
			.map(([x, y]) => `${x},${y}`)
			.join(' ');
	}

	function cablePath(a: JackPose, b: { x: number; y: number; dx: number; dy: number }): string {
		const start = { x: a.x + a.dx * PLUG_LENGTH, y: a.y + a.dy * PLUG_LENGTH };
		const end = { x: b.x + b.dx * PLUG_LENGTH, y: b.y + b.dy * PLUG_LENGTH };
		const reach = Math.min(60, Math.max(14, Math.hypot(end.x - start.x, end.y - start.y) * 0.5));
		return `M${start.x},${start.y} C${start.x + a.dx * reach},${start.y + a.dy * reach} ${end.x + b.dx * reach},${end.y + b.dy * reach} ${end.x},${end.y}`;
	}

	const drawnCables = $derived(
		bench.cables
			.map((cable): DrawnCable | null => {
				const partA = bench.parts.find((part) => part.uid === cable.a.part);
				const partB = bench.parts.find((part) => part.uid === cable.b.part);
				const a = partA ? jackPose(partA, cable.a.jack, bench.parts) : null;
				const b = partB ? jackPose(partB, cable.b.jack, bench.parts) : null;
				return a && b ? { uid: cable.uid, path: cablePath(a, b), plugs: [plugPolygon(a), plugPolygon(b)] } : null;
			})
			.filter((cable): cable is DrawnCable => cable !== null),
	);

	const loose = $derived.by(() => {
		const hanging = pulling ?? (pending && hover ? { from: pending, x: hover.x, y: hover.y } : null);

		if (!hanging) {
			return null;
		}

		const part = bench.parts.find((candidate) => candidate.uid === hanging.from.part);
		const from = part ? jackPose(part, hanging.from.jack, bench.parts) : null;

		if (!from) {
			return null;
		}

		const dx = hanging.x - from.x;
		const dy = hanging.y - from.y;
		const length = Math.hypot(dx, dy) || 1;
		const end = { x: hanging.x, y: hanging.y, dx: -dx / length, dy: -dy / length };
		return { path: cablePath(from, { ...end, x: end.x - end.dx * PLUG_LENGTH, y: end.y - end.dy * PLUG_LENGTH }), plug: plugPolygon(from) };
	});

	const jackTargets = $derived(
		bench.parts.flatMap((part) =>
			(moduleDef(part.type)?.jacks ?? [])
				.filter((jack) => !jack.plug && !bench.parts.some((other) => other.attach?.part === part.uid && other.attach.jack === jack.id))
				.map((jack) => {
					const pose = jackPose(part, jack.id, bench.parts);
					return pose ? { part: part.uid, jack: jack.id, x: pose.x, y: pose.y } : null;
				})
				.filter((target) => target !== null),
		),
	);

	/** While a cable is pulled or waits for its second tap, the free jacks it can reach are ringed. */
	const offered = $derived.by(() => {
		const from = pulling?.from ?? pending;
		return from ? freeJacks(from.part).map((candidate) => candidate.pose) : [];
	});

	const pendingPose = $derived.by(() => {
		const part = pending ? bench.parts.find((candidate) => candidate.uid === pending?.part) : undefined;
		return part && pending ? jackPose(part, pending.jack, bench.parts) : null;
	});

	const reversed = $derived(readings ? bench.parts.filter((part) => readings.get(part.uid)?.reversed) : []);
	const powerOn = $derived(bench.parts.some((part) => part.type === 'power' && part.controls?.on));

	const hint = $derived(
		running
			? reversed.length > 0
				? 'Um cabo entrou por cima de um módulo de entrada. A energia entra por baixo e sai por cima: troque o cabo de lado.'
				: !bench.parts.some((part) => part.type === 'power')
					? 'Ponha um módulo Energia na bancada: é ele que dá energia ao circuito.'
					: !powerOn
						? 'Toque no módulo Energia para ligar.'
						: ''
			: discarding
			? 'Solte para tirar o módulo da bancada, com os cabos dele.'
			: pending
			? 'Agora clique no conector P2 do outro módulo. Clique fora para soltar o cabo.'
			: bench.parts.length === 0
				? openFamily
					? 'Arraste um módulo da lista para a bancada, ou toque nele.'
					: 'Toque numa família à esquerda para ver os módulos.'
				: bench.cables.length === 0 && bench.parts.length > 1
					? 'Puxe um cabo de uma entrada P2 até outra.'
					: '',
	);

	/** While running, the potentiometer and the LDR get a slider under them, upright on the screen. */
	const sliders = $derived(
		running
			? bench.parts
					.filter((part) => SLIDER_TYPES.has(part.type))
					.map((part) => {
						const def = moduleDef(part.type);
						const frame = partFrame(part, bench.parts);
						const below = def ? (frame.rot % 2 === 0 ? def.halfHeight : def.halfWidth) : 0;
						return {
							part,
							x: frame.x * view.scale + view.x,
							y: (frame.y + below + 10) * view.scale + view.y,
						};
					})
			: [],
	);

	function iconBox(def: ModuleDef): string {
		const width = def.halfWidth * 2 + 6;
		const height = Math.max(def.halfHeight * 2 + 4, width * 0.7);
		return `${-width / 2} ${-height / 2} ${width} ${height}`;
	}

	/** The rail: the four module families, then the ready-made projects. */
	type Drawer = Family | 'projetos';
	const families: { id: Drawer; title: string; modules: ModuleDef[] }[] = [
		...FAMILIES.map((family) => ({ ...family, modules: MODULES.filter((module) => module.family === family.id) })),
		{ id: 'projetos', title: 'Projetos', modules: [] },
	];
	/** The family whose drawer is open beside the rail; it starts on Energia, where a circuit begins. */
	/** On a phone held upright there is no room for the drawer beside the bench: it starts closed. */
	let drawer = $state<Drawer | null>(window.matchMedia('(max-width: 560px)').matches ? null : 'energia');
	const openFamily = $derived(families.find((family) => family.id === drawer));
</script>

<svelte:window onkeydown={onKeyDown} />

<div class="app" class:discarding>
	<header class="bar">
		<h1 class:visually-hidden={embedded}>bancada de eletrônica</h1>
		<div class="tools">
			<!-- While the circuit runs, only the button that stops it stays. -->
			{#if !running}
				<button type="button" class="secondary" onclick={undo} disabled={undoCount === 0}>desfazer</button>
				<button type="button" class="secondary" onclick={rotateSelected} disabled={!selectedPart || !!selectedPart.attach}>girar</button>
				<button type="button" class="secondary" onclick={deleteSelected} disabled={!selected}>
					{selected?.kind === 'cable' ? 'desconectar' : 'apagar'}
				</button>
				<button type="button" class="clear" onclick={clearBench} disabled={bench.parts.length === 0}>limpar mesa</button>
			{/if}
			<button type="button" class="run" class:on={running} aria-pressed={running} onclick={toggleSimulation}>
				{running ? 'parar simulação' : 'iniciar simulação'}
			</button>
		</div>
	</header>

	<nav class="rail" aria-label="famílias de módulos">
		{#each families as family (family.id)}
			<button
				type="button"
				class="family"
				class:on={drawer === family.id}
				disabled={running}
				aria-expanded={drawer === family.id}
				aria-controls="drawer"
				onclick={() => (drawer = drawer === family.id ? null : family.id)}
			>
				<span class="dot {family.id}"></span>
				<span class="family-name">{family.title}</span>
			</button>
		{/each}
	</nav>

	{#if openFamily}
		<section class="drawer" id="drawer" aria-label={openFamily.title}>
			<div class="drawer-head">
				<h2>{openFamily.title}</h2>
				<button type="button" class="close" aria-label="fechar gaveta" onclick={() => (drawer = null)}>✕</button>
			</div>
			{#if openFamily.id === 'projetos'}
				<ul>
					{#each PRESETS as preset (preset.id)}
						<li>
							<button type="button" class="module preset" disabled={running} onclick={() => choosePreset(preset)}>
								<span class="preset-name">{preset.name}</span>
								<span class="preset-description">{preset.description}</span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
			<ul>
				{#each openFamily.modules as module (module.id)}
					<li>
						<button
							type="button"
							class="module"
							disabled={running}
							onpointerdown={(event) => onListDown(event, module.id)}
							onpointermove={onListMove}
							onpointerup={onListUp}
							onpointercancel={onListCancel}
							onclick={() => onListClick(module.id)}
						>
							<svg class="icon" viewBox={iconBox(module)} aria-hidden="true"><ModuleArt def={module} /></svg>
							<span>{module.name}</span>
						</button>
					</li>
				{/each}
			</ul>
			{/if}
		</section>
	{/if}

	<div
		class="bench"
		style:grid-column="3"
		bind:this={surface}
		role="application"
		aria-label="bancada"
		style="background-size: {10 * view.scale}px {10 * view.scale}px; background-position: {view.x}px {view.y}px"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerCancel}
	>
		<svg class="world">
			<g transform="translate({view.x} {view.y}) scale({view.scale})">
				{#each bench.parts as part (part.uid)}
					{@const def = moduleDef(part.type)}
					{@const frame = partFrame(part, bench.parts)}
					{@const shake = tremble(part)}
					{#if def}
						<g
							class="part"
							class:selected={selected?.kind === 'part' && selected.uid === part.uid}
							class:leaving={discarding && gesture?.kind === 'part' && gesture.uid === part.uid}
							data-part={part.uid}
							class:usable={running && (HELD_TYPES.has(part.type) || TOGGLE_TYPES.has(part.type))}
							transform="translate({frame.x + shake.x} {frame.y + shake.y}) rotate({frame.rot * 90})"
							role="button"
							tabindex="0"
							aria-label={def.name}
							onfocus={() => {
								if (!running) selected = { kind: 'part', uid: part.uid };
							}}
						>
							{#if selected?.kind === 'part' && selected.uid === part.uid}
								<rect
									class="outline"
									x={-def.halfWidth - 3}
									y={-def.halfHeight - 3}
									width={def.halfWidth * 2 + 6}
									height={def.halfHeight * 2 + 6}
								/>
							{/if}
							<ModuleArt {def} look={lookOf(part)} />
						</g>
					{/if}
				{/each}

				{#each drawnCables as cable (cable.uid)}
					<g class="cable" class:selected={selected?.kind === 'cable' && selected.uid === cable.uid} data-cable={cable.uid}>
						<path class="cable-hit" d={cable.path} />
						<path class="cable-glow" d={cable.path} />
						<path class="cable-line" d={cable.path} />
						{#each cable.plugs as plug, index (index)}
							<polygon class="plug" points={plug} />
						{/each}
					</g>
				{/each}

				<!-- Above the cables, so a press on a plug grabs its jack. A jack holding a benjamim leaves the press to it. -->
				{#each running ? [] : jackTargets as target (target.part + target.jack)}
					<circle
						class="jack-hit"
						data-jack={target.jack}
						data-owner={target.part}
						cx={target.x}
						cy={target.y}
						r={Math.max(4, 14 / view.scale)}
					/>
				{/each}

				{#each reversed as part (part.uid)}
					{@const frame = partFrame(part, bench.parts)}
					<g class="warning" transform="translate({frame.x + 16} {frame.y - 22})">
						<path d="M0,-5 L5.4,4.4 L-5.4,4.4 Z" />
						<text x="0" y="3.4">!</text>
					</g>
				{/each}

				{#each offered as pose, index (index)}
					<circle class="offer" cx={pose.x} cy={pose.y} r="3.2" />
				{/each}

				{#if pendingPose}
					<circle class="pending" cx={pendingPose.x} cy={pendingPose.y} r="3.6" />
				{/if}

				{#if loose}
					<g class="loose">
						<path class="cable-line" d={loose.path} />
						<polygon class="plug" points={loose.plug} />
					</g>
				{/if}
			</g>
		</svg>

		{#each sliders as slider (slider.part.uid)}
			<label class="slider" style="left: {slider.x}px; top: {slider.y}px">
				<span>{slider.part.type === 'ldr' ? 'escuro' : '−'}</span>
				<input
					type="range"
					min="0"
					max="1"
					step="0.01"
					value={slider.part.controls?.value ?? DEFAULT_LEVEL}
					aria-label={slider.part.type === 'ldr' ? 'luz no LDR' : 'giro do potenciômetro'}
					oninput={(event) => setControl(slider.part, { value: Number((event.currentTarget as HTMLInputElement).value) })}
				/>
				<span>{slider.part.type === 'ldr' ? 'claro' : '+'}</span>
			</label>
		{/each}

		{#if hint}
			<p class="hint">{hint}</p>
		{/if}

		<div class="zoom">
			<button type="button" class="secondary" aria-label="afastar" onclick={() => zoomButton(1 / BUTTON_STEP)}>−</button>
			<span class="percent">{zoomPercent}%</span>
			<button type="button" class="secondary" aria-label="aproximar" onclick={() => zoomButton(BUTTON_STEP)}>+</button>
			<button type="button" class="secondary" onclick={fit}>centralizar</button>
		</div>
	</div>

	<dialog
		class="confirm"
		bind:this={confirmDialog}
		aria-labelledby="confirm-title"
		oncancel={(event) => {
			event.preventDefault();
			confirming = null;
		}}
	>
		{#if confirming}
			{@const preset = confirming}
			<h2 id="confirm-title">Abrir “{preset.name}”?</h2>
			<p>Isso apaga a mesa atual. Se mudar de ideia, “desfazer” traz a mesa de volta.</p>
			<div class="confirm-actions">
				<button type="button" class="secondary" onclick={() => (confirming = null)}>cancelar</button>
				<button type="button" class="clear" onclick={() => openPreset(preset)}>abrir projeto</button>
			</div>
		{/if}
	</dialog>

	{#if carrying}
		{@const def = moduleDef(carrying.type)}
		{#if def}
			<svg
				class="carried"
				style="left: {carrying.x}px; top: {carrying.y}px; width: {(def.halfWidth * 2 + 6) * view.scale}px; height: {(def.halfHeight * 2 + 6) * view.scale}px"
				viewBox="{-def.halfWidth - 3} {-def.halfHeight - 3} {def.halfWidth * 2 + 6} {def.halfHeight * 2 + 6}"
				aria-hidden="true"
			>
				<ModuleArt {def} />
			</svg>
		{/if}
	{/if}
</div>

<style>
	.app {
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-columns: auto auto minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
		background: var(--color-bg-editorial);
		color: var(--color-fg);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	.bar {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-2) var(--space-4);
		background: var(--color-bg-brand);
		border-bottom: var(--stroke-button) solid var(--color-border);
	}

	h1 {
		margin: 0;
		color: var(--color-fg-on-brand);
		font-family: var(--font-display);
		font-size: var(--text-heading-sm);
		font-weight: var(--weight-regular);
		line-height: var(--leading-tight);
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.tools {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
		margin-left: auto;
	}

	button {
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: var(--space-2) var(--space-4);
		color: var(--color-fg-strong);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
		cursor: pointer;
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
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

	.secondary {
		background: var(--color-white);
	}

	/* Clearing the bench stands out in the brand's yellow. */
	.clear {
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
	}

	/* Go and stop: the kit's green and red LEDs, a shade darker so the white text reads well. */
	.run {
		margin-left: var(--space-2);
		background: #1e7b3a;
		color: var(--color-white);
	}

	.run.on {
		background: #c62a2f;
	}

	/* On the purple bar a see-through button would turn lilac, the colour of usable things: paper instead. */
	.bar button:disabled {
		opacity: 1;
		background: var(--color-bg-editorial);
		color: var(--color-gray);
	}

	.rail {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-2);
		background: var(--color-white);
		border-right: var(--stroke-button) solid var(--color-border);
		overflow-y: auto;
	}

	.family {
		flex-direction: column;
		gap: var(--space-1);
		width: 5.5rem;
		padding: var(--space-2) var(--space-1);
		background: var(--color-white);
		border-color: transparent;
		box-shadow: none;
	}

	.family.on {
		background: var(--color-bg-editorial);
		border-color: var(--color-border);
		box-shadow: var(--shadow-hard-sm);
	}

	.dot {
		display: block;
		flex: none;
		width: 36px;
		height: 36px;
		border: var(--stroke-button) solid var(--color-border);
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

	/* Ready-made projects: the kit's green, like the button that starts the circuit. */
	.dot.projetos {
		background: #1e7b3a;
	}

	.preset {
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
		padding: var(--space-2);
	}

	.preset-name {
		font-weight: var(--weight-bold);
	}

	.preset-description {
		color: var(--color-gray);
		font-size: 12px;
		font-weight: var(--weight-regular);
		line-height: 1.3;
	}

	.confirm {
		box-sizing: border-box;
		width: min(26rem, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-4);
		background: var(--color-white);
		color: var(--color-fg);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
	}

	.confirm::backdrop {
		background: color-mix(in srgb, var(--color-ink) 45%, transparent);
	}

	.confirm h2 {
		display: block;
		padding: 0;
		background: none;
		border: none;
		font-family: var(--font-subheading);
		font-size: var(--text-body-lg);
		font-weight: var(--weight-bold);
		letter-spacing: normal;
		line-height: var(--leading-tight);
		text-transform: none;
	}

	.confirm p {
		margin: var(--space-2) 0 var(--space-4);
		font-size: var(--text-body-sm);
	}

	.confirm-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}

	.family-name {
		color: var(--color-fg-strong);
		font-family: var(--font-label);
		font-size: 11px;
		font-weight: var(--weight-regular);
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	.drawer {
		width: 14rem;
		overflow-y: auto;
		padding: var(--space-3) var(--space-3) var(--space-5);
		background: var(--color-white);
		border-right: var(--stroke-button) solid var(--color-border);
	}

	.drawer-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--space-2);
	}

	.close {
		min-height: 32px;
		padding: var(--space-1) var(--space-2);
		background: var(--color-white);
		box-shadow: none;
		border-color: transparent;
		font-size: var(--text-body-md);
	}

	h2 {
		display: inline-block;
		margin: 0;
		padding: var(--space-1) var(--space-2);
		background: var(--color-bg-highlight);
		border: var(--stroke-1) solid var(--color-border);
		color: var(--color-fg-on-highlight);
		font-family: var(--font-label);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-regular);
		letter-spacing: var(--tracking-label);
		line-height: var(--leading-none);
		text-transform: uppercase;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.module {
		width: 100%;
		min-height: 40px;
		justify-content: flex-start;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-2);
		background: transparent;
		border-color: transparent;
		box-shadow: none;
		font-size: var(--text-body-sm);
		text-align: left;
		touch-action: none;
	}

	.module:hover:not(:disabled) {
		transform: none;
		background: var(--color-bg-editorial);
	}

	.module:active:not(:disabled) {
		transform: none;
	}

	.icon {
		flex: none;
		width: 44px;
		height: 32px;
	}

	.bench {
		position: relative;
		overflow: hidden;
		background-color: var(--color-bg-editorial);
		background-image: radial-gradient(circle, var(--color-gray) 1px, transparent 1.2px);
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		cursor: grab;
	}

	.world {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	.part {
		cursor: move;
		outline: none;
	}

	.outline {
		fill: none;
		stroke: var(--color-purple);
		stroke-width: 0.8;
		stroke-dasharray: 3 2;
	}

	.part.usable {
		cursor: pointer;
	}

	.warning path {
		fill: var(--color-yellow);
		stroke: var(--color-ink);
		stroke-width: 0.8;
		stroke-linejoin: round;
	}

	.warning text {
		fill: var(--color-ink);
		font-family: var(--font-subheading);
		font-size: 6px;
		font-weight: var(--weight-bold);
		text-anchor: middle;
	}

	.slider {
		position: absolute;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-2);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		color: var(--color-fg-strong);
		font-family: var(--font-label);
		font-size: 11px;
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
		transform: translateX(-50%);
		touch-action: none;
	}

	.slider input {
		width: 7rem;
		accent-color: var(--color-ink);
	}

	.jack-hit {
		fill: transparent;
		cursor: crosshair;
	}

	.cable {
		cursor: pointer;
	}

	.cable-hit {
		fill: none;
		stroke: transparent;
		stroke-width: 8;
	}

	.cable-glow {
		fill: none;
		stroke: transparent;
		stroke-width: 4.4;
		stroke-linecap: round;
	}

	.cable.selected .cable-glow {
		stroke: var(--color-yellow);
	}

	.cable-line {
		fill: none;
		stroke: var(--color-ink);
		stroke-width: 2;
		stroke-linecap: round;
	}

	/* The P2 plugs on the cables are black, like the real ones. */
	.plug {
		fill: var(--color-ink);
	}

	.loose {
		pointer-events: none;
	}

	.offer {
		fill: none;
		stroke: var(--color-yellow);
		stroke-width: 1.2;
		pointer-events: none;
	}

	.pending {
		fill: var(--color-yellow);
		stroke: var(--color-ink);
		stroke-width: 0.6;
		pointer-events: none;
	}

	/* Dropping a part back on the library takes it off the bench. */
	.app.discarding .rail,
	.app.discarding .drawer {
		background: var(--color-bg-editorial);
		outline: var(--stroke-2) dashed var(--color-border);
		outline-offset: calc(-1 * var(--space-2));
	}

	.part.leaving {
		opacity: 0.4;
	}

	.hint {
		position: absolute;
		top: var(--space-4);
		left: var(--space-4);
		max-width: calc(100% - 2 * var(--space-4));
		margin: 0;
		padding: var(--space-2) var(--space-3);
		background: var(--color-bg-highlight);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		color: var(--color-fg-on-highlight);
		font-size: var(--text-body-sm);
		pointer-events: none;
	}

	.zoom {
		position: absolute;
		right: var(--space-4);
		bottom: var(--space-4);
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
		max-width: calc(100% - 2 * var(--space-4));
	}

	.zoom button {
		padding: var(--space-2) var(--space-3);
	}

	.percent {
		min-width: 3.5rem;
		padding: var(--space-2);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		color: var(--color-fg-strong);
		font-weight: var(--weight-bold);
		text-align: center;
	}

	.carried {
		position: fixed;
		z-index: 10;
		transform: translate(-50%, -50%);
		pointer-events: none;
		overflow: visible;
	}

	/*
	 * Narrow (a tablet held upright, the map's dialog on a laptop): the drawer stays a column beside the bench, so
	 * nothing on the bench hides behind it, but a narrower one; the zoom row drops its percentage.
	 */
	@media (max-width: 900px) {
		.drawer {
			width: 11.5rem;
		}

		.percent {
			display: none;
		}

		.zoom {
			right: var(--space-3);
			bottom: var(--space-3);
		}
	}

	/* On a small screen the title is only read aloud, as in the painting editor, so the buttons keep one row. */
	@media (max-height: 480px), (max-width: 560px) {
		h1 {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}

	/* Short (a phone held sideways, the map's dialog on a short screen): 32 px controls, as in the painting editor. */
	@media (max-height: 480px) {
		.bar {
			padding: var(--space-1) var(--space-3);
		}

		button {
			min-height: 32px;
			padding: var(--space-1) var(--space-3);
			font-size: var(--text-body-sm);
		}

		.rail {
			gap: var(--space-1);
			padding: var(--space-2) var(--space-1);
		}

		.family {
			width: 4.75rem;
			padding: var(--space-1);
		}

		.dot {
			width: 22px;
			height: 22px;
		}

		.family-name {
			font-size: 9px;
			letter-spacing: 0.04em;
		}

		.drawer {
			width: 11rem;
			padding: var(--space-2) var(--space-2) var(--space-4);
		}

		.close {
			min-height: 28px;
		}

		.module {
			min-height: 30px;
		}

		.icon {
			width: 36px;
			height: 26px;
		}

		.hint {
			top: var(--space-2);
			left: var(--space-2);
			max-width: calc(100% - 2 * var(--space-2));
			padding: var(--space-1) var(--space-2);
			font-size: 12px;
		}

		.zoom {
			right: var(--space-2);
			bottom: var(--space-2);
			gap: var(--space-1);
		}
	}

	/* A phone held upright, outside the map: the title gives way to the buttons. */
	@media (max-width: 560px) {
		.bar {
			gap: var(--space-2);
			padding: var(--space-1) var(--space-2);
		}

		.tools {
			gap: var(--space-1);
		}

		.tools button {
			padding: var(--space-1) var(--space-2);
			font-size: 13px;
		}

		.rail {
			padding: var(--space-2) var(--space-1);
		}

		.run {
			margin-left: 0;
		}
	}
</style>
