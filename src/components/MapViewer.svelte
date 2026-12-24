<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { loadParticipantAvatar } from '../avatar/participant';
	import { publicUrl } from '../lib/publicUrl';
	import OrientationNotice from './OrientationNotice.svelte';
	import MapTutorial from './MapTutorial.svelte';
	import PaintingViewer from './PaintingViewer.svelte';
	import { createMakerspaceGame } from '../map/createMakerspaceGame';
	import type { MakerspaceSession, MiniMapView, PaintingArt } from '../map/createMakerspaceGame';
	import type { MapManifest } from '../map/createMakerspaceGame';
	import { JOYSTICK_REACH, type JoystickView } from '../map/createMakerspaceGame';
	import { COVER_FADE_MS } from '../map/spatialNavigation';
	import { readLaserCut } from '../laser/cutMessage';
	import { readPrintJob } from '../print3d/printMessage';
	import { HANG_MESSAGE, readPaintingMessage } from '../painting/paintingMessage';
	import { readDressMessage } from '../embroidery/garment';
	import { COFFEE_MS } from '../map/coffeeStation';
	import { BENCH_TEST_MESSAGE, BENCH_TEST_PARAM, readBenchTest, type BenchTestMessage } from '../bench/testMessage';
	import { BEATS_STOP_MESSAGE, type BeatsStopMessage } from '../beats/stopMessage';
	import { frameShownMessage } from '../lib/frameShown';
	import { CUP_GRID, cupPose, drawCup } from '../map/coffeeCup';
	import { APPLE_GRID, bitesAt, drawApple } from '../map/bigApple';
	import { EATING_MS } from '../map/treeStation';
	import { markPart, onBadgesEarned } from '../badges/badgeStore';
	import { BADGES, MAGNET_SIZE, type Badge } from '../badges/badges';

	let host: HTMLDivElement | undefined = $state();
	let status = $state('Carregando o mapa…');
	let ready = $state(false);
	let canZoomIn = $state(false);
	let canZoomOut = $state(false);
	/** Where the avatar is, shown at the top centre of the screen. */
	let covered = $state(false);
	/** The touch joystick under the finger, or `null`. */
	let joystick = $state<JoystickView | null>(null);
	let walkHint = $state(true);
	let coffeeNear = $state(false);
	let coffeeDrinking = $state(false);
	/** The big coffee cup shown over the map while drinking. */
	let cupCanvas: HTMLCanvasElement | undefined = $state();
	let computerNear = $state(false);
	let computerOpen = $state(false);
	/** The app loads on the first visit and stays loaded, so the bed keeps its pieces until the page closes. */
	let computerLoaded = $state(false);
	let computerDialog: HTMLDialogElement | undefined = $state();
	let computerFrame: HTMLIFrameElement | undefined = $state();
	/** The TV corner: near the sofa, and the video game screen open while the avatar sits. */
	let tvNear = $state(false);
	let tvOpen = $state(false);
	let tvDialog: HTMLDialogElement | undefined = $state();
	let tvFrame: HTMLIFrameElement | undefined = $state();
	/** The video game page loads on the first visit and stays loaded while the map page is open. */
	let tvLoaded = $state(false);
	/** The easel: near it, and the painting editor open; the editor stays loaded once opened. */
	let easelNear = $state(false);
	let easelOpen = $state(false);
	let easelLoaded = $state(false);
	let easelDialog: HTMLDialogElement | undefined = $state();
	let easelFrame: HTMLIFrameElement | undefined = $state();
	/** The electronics bench: near it, and the bench app open; the app stays loaded once opened. */
	let benchNear = $state(false);
	let benchOpen = $state(false);
	let benchLoaded = $state(false);
	let benchDialog: HTMLDialogElement | undefined = $state();
	let benchFrame: HTMLIFrameElement | undefined = $state();
	/** The bench page's address, set when it first loads; it carries a module to test when the cards sent one. */
	let benchSrc = $state('');
	/** A module whose test circuit waits for the bench to open: “testar na bancada” on the module cards. */
	let benchTest: string | null = null;
	/** The module cabinet: near it, and the module cards open; the cards stay loaded once opened. */
	/** The garden tree: near it, watering it, its apples grown, and eating one (the big apple over the map). */
	let treeNear = $state(false);
	let treeBusy = $state(false);
	let treeApples = $state(false);
	let treeEating = $state(false);
	let appleCanvas: HTMLCanvasElement | undefined = $state();
	/** The garden birds: near them, and throwing them seeds. */
	let birdsNear = $state(false);
	let birdsFeeding = $state(false);
	/** The garden fountain: near it, and tossing a coin. */
	let fountainNear = $state(false);
	let fountainTossing = $state(false);
	/** The garden flower bed: near it, and smelling it. */
	let flowersNear = $state(false);
	/** The day/night switch beside the entrance: near it, and whether it is night. */
	let switchNear = $state(false);
	let night = $state(false);
	let flowersSmelling = $state(false);
	/** The bubble jar: near it, and the bubble archery game open; it stays loaded once opened. */
	let bubblesNear = $state(false);
	let bubblesOpen = $state(false);
	let bubblesLoaded = $state(false);
	let bubblesDialog: HTMLDialogElement | undefined = $state();
	let bubblesFrame: HTMLIFrameElement | undefined = $state();
	/** The kite's reel: near it, and the kite game open; it stays loaded once opened. */
	let kiteNear = $state(false);
	let kiteOpen = $state(false);
	let kiteLoaded = $state(false);
	let kiteDialog: HTMLDialogElement | undefined = $state();
	let kiteFrame: HTMLIFrameElement | undefined = $state();
	/** The telescope beside the laser room: near it, and the constellation game open; it stays loaded once opened. */
	let telescopeNear = $state(false);
	let telescopeOpen = $state(false);
	let telescopeLoaded = $state(false);
	let telescopeDialog: HTMLDialogElement | undefined = $state();
	let telescopeFrame: HTMLIFrameElement | undefined = $state();
	/** The rooms' programmable lamps: near one, its block editor open, and which lamp (its room); the editor stays loaded once opened. */
	let lampNear = $state(false);
	let lampId = $state('eletronica');
	let lampOpen = $state(false);
	let lampLoaded = $state(false);
	let lampDialog: HTMLDialogElement | undefined = $state();
	let lampFrame: HTMLIFrameElement | undefined = $state();
	/** The Copa's fridge: near it, and its door open up close; it stays loaded once opened. */
	let fridgeNear = $state(false);
	let fridgeOpen = $state(false);
	let fridgeLoaded = $state(false);
	let fridgeDialog: HTMLDialogElement | undefined = $state();
	let fridgeFrame: HTMLIFrameElement | undefined = $state();
	/** Badges just earned, shown one at a time in a small notice in the corner. */
	let badgeQueue: Badge[] = $state([]);
	const badgeShown = $derived(badgeQueue[0] ?? null);
	let badgeToast: HTMLDivElement | undefined = $state();
	/** The garden swing: near it, and the avatar riding it. */
	let swingNear = $state(false);
	let swingRiding = $state(false);
	/** The house cat: near it, and petting it. */
	let catNear = $state(false);
	let catPetting = $state(false);
	/** The garden dog: near it, and fetching the ball. */
	let dogNear = $state(false);
	let dogFetching = $state(false);
	/** The mannequin: near it while it has a knit top to give, and whether the avatar wears that top. */
	let mannequinNear = $state(false);
	let shirtWorn = $state(false);
	/** The tutorial totem left of the entrance: near it, and the tutorial opens. */
	let tutorialNear = $state(false);
	let tutorialOpen = $state(false);
	let cabinetNear = $state(false);
	let cabinetOpen = $state(false);
	let cabinetLoaded = $state(false);
	let cabinetDialog: HTMLDialogElement | undefined = $state();
	let cabinetFrame: HTMLIFrameElement | undefined = $state();
	/** The beat synthesizer: near it, and the beat maker open; it stays loaded once opened, so the beat is kept. */
	let beatsNear = $state(false);
	let beatsOpen = $state(false);
	let beatsLoaded = $state(false);
	let beatsDialog: HTMLDialogElement | undefined = $state();
	let beatsFrame: HTMLIFrameElement | undefined = $state();
	/** The sewing bench: near it, and the embroidery open; it stays loaded once opened. */
	let embroideryNear = $state(false);
	let embroideryOpen = $state(false);
	let embroideryLoaded = $state(false);
	let embroideryDialog: HTMLDialogElement | undefined = $state();
	let embroideryFrame: HTMLIFrameElement | undefined = $state();
	/** A painting (a room's corner painting or one on the gallery wall): in front of it, and shown large; which one. */
	let paintingNear = $state(false);
	let paintingOpen = $state(false);
	let paintingArt = $state<PaintingArt | null>(null);
	let paintingDialog: HTMLDialogElement | undefined = $state();
	let paintingViewer: PaintingViewer | undefined = $state();
	/** The light table: near it, and the light wall open; it stays loaded once opened. */
	let lightNear = $state(false);
	let lightOpen = $state(false);
	let lightLoaded = $state(false);
	let lightDialog: HTMLDialogElement | undefined = $state();
	let lightFrame: HTMLIFrameElement | undefined = $state();
	/** The Impressão 3D room computer: near it, and the 3D printer's bed open; it stays loaded once opened. */
	let printerNear = $state(false);
	let printerOpen = $state(false);
	let printerLoaded = $state(false);
	let printerDialog: HTMLDialogElement | undefined = $state();
	let printerFrame: HTMLIFrameElement | undefined = $state();
	/** The cork board: near it, and the notes open; they stay loaded once opened. */
	let boardNear = $state(false);
	let boardOpen = $state(false);
	let boardLoaded = $state(false);
	let boardDialog: HTMLDialogElement | undefined = $state();
	let boardFrame: HTMLIFrameElement | undefined = $state();
	/** The marble pegboard: near it, and the builder open; it stays loaded once opened. */
	let marbleNear = $state(false);
	let marbleOpen = $state(false);
	let marbleLoaded = $state(false);
	let marbleDialog: HTMLDialogElement | undefined = $state();
	let marbleFrame: HTMLIFrameElement | undefined = $state();
	/** The round table: near it, and the balance game open; it stays loaded once opened. */
	let balanceNear = $state(false);
	let balanceOpen = $state(false);
	let balanceLoaded = $state(false);
	let balanceDialog: HTMLDialogElement | undefined = $state();
	let balanceFrame: HTMLIFrameElement | undefined = $state();
	/** The idea table in the Criatividade: near it, and the idea generator open; it stays loaded once opened. */
	let ideasNear = $state(false);
	let ideasOpen = $state(false);
	let ideasLoaded = $state(false);
	let ideasDialog: HTMLDialogElement | undefined = $state();
	let ideasFrame: HTMLIFrameElement | undefined = $state();
	/** The "mapa" window: the map in small with each place's symbol; a click on a place goes there. */
	let mapOpen = $state(false);
	let mapDialog: HTMLDialogElement | undefined = $state();
	let mapToggle: HTMLButtonElement | undefined = $state();
	let miniMap = $state<{ src: string; width: number; height: number; places: MiniPlace[] } | null>(null);

	type MiniPlace = {
		room: string | null;
		title: string;
		/** Centre and size of the place, in percent of the map. */
		left: number;
		top: number;
		width: number;
		height: number;
		icon: string | null;
	};
	let portrait = $state(
		typeof window !== 'undefined' && window.matchMedia('(orientation: portrait)').matches,
	);
	/** On a touch screen, outside the installed app: the "tela cheia" button shows, and whether full screen is on. */
	let fullScreenAvailable = $state(false);
	let fullScreenOn = $state(false);
	let session: MakerspaceSession | undefined;
	let stage: HTMLDivElement | undefined = $state();

	// A station's dialog covers the map. While one is open the map sleeps (`setCovered`), and each dialog tells its
	// frame when it shows or hides (`frameShownMessage`): a frame stays loaded once opened, and an app that animates
	// would otherwise go on drawing behind the map after its dialog closes.
	$effect(() => {
		const root = stage;

		if (!root) {
			return;
		}

		const seen = new Map<HTMLDialogElement, boolean>();
		const sync = (): void => {
			let covered = false;

			for (const dialog of root.querySelectorAll<HTMLDialogElement>('dialog.computer')) {
				const open = dialog.open;
				covered ||= open;

				if (seen.get(dialog) !== open) {
					seen.set(dialog, open);
					dialog.querySelector('iframe')?.contentWindow?.postMessage(frameShownMessage(open), window.location.origin);
				}
			}

			session?.setCovered(covered);
		};
		const observer = new MutationObserver(sync);
		observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['open'] });
		sync();
		return () => observer.disconnect();
	});

	function resolveManifest(manifestUrl: string, manifest: MapManifest): MapManifest {
		const base = new URL(manifestUrl, window.location.href);

		return {
			...manifest,
			mapUrl: new URL(manifest.mapUrl, base).href,
			tilesets: manifest.tilesets.map((tileset) => ({
				...tileset,
				imageUrl: new URL(tileset.imageUrl, base).href,
			})),
		};
	}

	function interactiveTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement) || target === document.body) {
			return false;
		}

		const tag = target.tagName;
		return (
			tag === 'BUTTON' ||
			tag === 'A' ||
			tag === 'INPUT' ||
			tag === 'SELECT' ||
			tag === 'TEXTAREA' ||
			target.isContentEditable
		);
	}

	function handoff(event?: MouseEvent): void {
		if (!event || event.detail === 0) {
			return;
		}

		host?.focus({ preventScroll: true });
	}

	function showOverview(event?: MouseEvent): void {
		session?.fitMap();
		handoff(event);
	}

	// Plays the cup over `COFFEE_MS`: steaming, tilted to drink, then empty. With reduced motion it only
	// shows the full cup, then the empty one.
	$effect(() => {
		const context = coffeeDrinking ? cupCanvas?.getContext('2d', { willReadFrequently: true }) : null;

		if (!context) {
			return;
		}

		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const start = performance.now();
		let frame = 0;

		const draw = (now: number): void => {
			const elapsed = now - start;
			const progress = Math.min(1, elapsed / COFFEE_MS);

			if (reduced) {
				const full = progress < 0.5;
				drawCup(context, { tilt: 0, level: full ? 1 : 0, steam: full ? 1 : 0 }, 0);
			} else {
				drawCup(context, cupPose(progress), elapsed / 1000);
			}

			frame = requestAnimationFrame(draw);
		};

		draw(start);
		return () => cancelAnimationFrame(frame);
	});

	// The big apple over `EATING_MS`: whole, then one bite after another (a step each, so reduced motion keeps it).
	$effect(() => {
		const context = treeEating ? appleCanvas?.getContext('2d') : null;

		if (!context) {
			return;
		}

		const start = performance.now();
		let shown = -1;
		let frame = 0;

		const draw = (now: number): void => {
			const bites = bitesAt(Math.min(1, (now - start) / EATING_MS));

			if (bites !== shown) {
				shown = bites;
				drawApple(context, bites);
			}

			frame = requestAnimationFrame(draw);
		};

		draw(start);
		return () => cancelAnimationFrame(frame);
	});

	onMount(() => {
		const orientation = window.matchMedia('(orientation: portrait)');
		const syncOrientation = (): void => {
			portrait = orientation.matches;
		};
		syncOrientation();
		orientation.addEventListener('change', syncOrientation);
		const handoffFromMap = (): void => {
			host?.focus({ preventScroll: true });
		};
		host?.addEventListener('pointerdown', handoffFromMap);
		// On a touch screen the first touch puts the page in full screen, hiding the browser's address bar. Browsers
		// allow it only in answer to a touch, and only once here: after that the "tela cheia" button enters and leaves.
		const fullScreen = (): void => {
			if (!document.fullscreenElement) {
				enterFullScreen();
			}
		};
		const syncFullScreen = (): void => {
			fullScreenOn = document.fullscreenElement !== null;
		};
		const touchScreen = window.matchMedia('(pointer: coarse)').matches;
		const installed = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
		fullScreenAvailable = touchScreen && !installed && document.fullscreenEnabled === true;

		if (fullScreenAvailable) {
			window.addEventListener('touchend', fullScreen, { once: true, capture: true });
			document.addEventListener('fullscreenchange', syncFullScreen);
		}

		let cancelled = false;
		let coverTimer = 0;
		let coverLocked = false;

		const onEscape = (event: KeyboardEvent): void => {
			if (event.key !== 'Escape' || portrait || !ready || computerOpen || tvOpen || easelOpen || benchOpen || cabinetOpen || beatsOpen || embroideryOpen || lightOpen || paintingOpen || printerOpen || boardOpen || marbleOpen || balanceOpen || bubblesOpen || kiteOpen || telescopeOpen || lampOpen || fridgeOpen || ideasOpen || tutorialOpen || mapOpen) {
				return;
			}

			if (interactiveTarget(event.target) || interactiveTarget(document.activeElement)) {
				return;
			}

			showOverview();
		};

		window.addEventListener('keydown', onEscape);

		/** A cut file saved on the laser computer: close its screen so the participant watches the laser cut. */
		const onMessage = (event: MessageEvent): void => {
			if (event.origin !== window.location.origin) {
				return;
			}

			// The module cards: “testar na bancada” closes them and walks the avatar to the bench, which opens with
			// the module's test circuit.
			if (cabinetFrame && event.source === cabinetFrame.contentWindow) {
				const module = readBenchTest(event.data);

				if (module) {
					benchTest = module;
					session?.closeCabinet();
					session?.goToBench();
				}

				return;
			}

			// The embroidery: a knit top dressed from it goes on the mannequin, and the screen closes so it shows there.
			if (embroideryFrame && event.source === embroideryFrame.contentWindow) {
				const dress = readDressMessage(event.data);

				if (dress) {
					session?.dressMannequin(dress.image);
					embroideryDialog?.close();
				}

				return;
			}

			// The painting editor: the painting in progress shows on the easel; a hung one goes on the wall.
			if (easelFrame && event.source === easelFrame.contentWindow) {
				const painting = readPaintingMessage(event.data);

				if (painting?.type === HANG_MESSAGE) {
					session?.hangPainting(painting.slot, painting.image);
					markPart('hang');
					// Close the editor so the participant sees the painting go up on the wall.
					easelDialog?.close();
				} else if (painting) {
					session?.paintEasel(painting.image);
					markPart('paint');
				}

				return;
			}

			// The 3D printer app: a saved STL closes its screen so the participant watches the printer print it.
			if (printerFrame && event.source === printerFrame.contentWindow) {
				const job = readPrintJob(event.data);

				if (job) {
					printerDialog?.close();
					session?.print3d(job);
				}

				return;
			}

			if (!computerFrame || event.source !== computerFrame.contentWindow) {
				return;
			}

			const cut = readLaserCut(event.data);

			if (!cut) {
				return;
			}

			computerDialog?.close();
			session?.cutLaser(cut);
		};

		window.addEventListener('message', onMessage);

		async function start(): Promise<void> {
			const manifestUrl = publicUrl('maps/manifest.json');
			const [mapResult, avatarResult] = await Promise.allSettled([
				fetch(manifestUrl).then(async (response) => {
					if (!response.ok) {
						throw new Error(`Manifest request failed with ${response.status}.`);
					}

					return resolveManifest(manifestUrl, (await response.json()) as MapManifest);
				}),
				loadParticipantAvatar(),
			]);

			if (cancelled || !host) {
				return;
			}

			if (avatarResult.status === 'rejected') {
				throw new Error('avatar');
			}

			if (mapResult.status === 'rejected') {
				throw mapResult.reason;
			}

			session = createMakerspaceGame(host, mapResult.value, avatarResult.value, {
				onReady: () => {
					status = '';
					ready = true;
				},
				onError: (detail) => {
					console.error(detail);
					status = 'Não foi possível carregar o mapa.';
					ready = false;
				},
				onCameraChange: (availability) => {
					canZoomIn = availability.canZoomIn;
					canZoomOut = availability.canZoomOut;
				},
				onSpatialChange: () => {},
				onJoystick: (view) => {
					joystick = view;
				},
				onDestination: () => {
					walkHint = false;
				},
				onCoffeeChange: (state) => {
					if (state.busy) {
						markPart('coffee');
					}

					coffeeNear = state.near;
					coffeeDrinking = state.busy;
				},
				onEaselChange: (state) => {
					easelNear = state.near;
					easelOpen = state.busy;

					if (state.busy) {
						easelLoaded = true;
					}
				},
				onBenchChange: (state) => {
					if (state.busy) {
						markPart('bench');
					}

					benchNear = state.near;
					benchOpen = state.busy;

					if (!state.busy) {
						return;
					}

					if (!benchLoaded) {
						const query = benchTest ? `?${BENCH_TEST_PARAM}=${encodeURIComponent(benchTest)}` : '';
						benchSrc = `${publicUrl('bancada/')}${query}`;
						benchLoaded = true;
					} else if (benchTest) {
						const message: BenchTestMessage = { type: BENCH_TEST_MESSAGE, module: benchTest };
						benchFrame?.contentWindow?.postMessage(message, window.location.origin);
					}

					benchTest = null;
				},
				onTreeChange: (state) => {
					if (state.busy && !state.eating) {
						markPart('tree');
					}

					treeNear = state.near;
					treeBusy = state.busy;
					treeApples = state.apples;
					treeEating = state.eating;
				},
				onBirdsChange: (state) => {
					if (state.busy) {
						markPart('birds');
					}

					birdsNear = state.near;
					birdsFeeding = state.busy;
				},
				onFountainChange: (state) => {
					if (state.busy) {
						markPart('coin');
					}

					fountainNear = state.near;
					fountainTossing = state.busy;
				},
				onSwitchChange: (state, isNight) => {
					switchNear = state.near;
					night = isNight;
				},
				onFlowersChange: (state) => {
					if (state.busy) {
						markPart('flowers');
					}

					flowersNear = state.near;
					flowersSmelling = state.busy;
				},
				onSwingChange: (state) => {
					swingNear = state.near;
					swingRiding = state.busy;
				},
				onBubblesChange: (state) => {
					bubblesNear = state.near;
					bubblesOpen = state.busy;

					if (state.busy) {
						bubblesLoaded = true;
					}
				},
				onKiteChange: (state) => {
					kiteNear = state.near;
					kiteOpen = state.busy;

					if (state.busy) {
						kiteLoaded = true;
					}
				},
				onFridgeChange: (state) => {
					fridgeNear = state.near;
					fridgeOpen = state.busy;

					if (state.busy) {
						fridgeLoaded = true;
					}
				},
				onSwingLoop: () => {
					markPart('loop');
				},
				onRoomVisit: (room, all) => {
					visitedRooms.add(room);
					try {
						localStorage.setItem(ROOMS_KEY, JSON.stringify([...visitedRooms]));
					} catch {
						// Storage refused: the rooms count only while the page is open.
					}

					if (all.every((title) => visitedRooms.has(title))) {
						markPart('rooms');
					}
				},
				onTelescopeChange: (state) => {
					telescopeNear = state.near;
					telescopeOpen = state.busy;

					if (state.busy) {
						telescopeLoaded = true;
					}
				},
				onLampChange: (state, lamp) => {
					// Several lamps report; only the one the avatar is by, or the one leaving, changes what shows.
					if (!state.near && !state.busy && lamp !== lampId) {
						return;
					}

					lampId = lamp;
					lampNear = state.near;
					lampOpen = state.busy;

					if (state.busy) {
						lampLoaded = true;
					}
				},
				onCatChange: (state) => {
					if (state.busy) {
						markPart('cat');
					}

					catNear = state.near;
					catPetting = state.busy;
				},
				onMannequinChange: (state, worn) => {
					if (worn) {
						markPart('wear');
					}

					mannequinNear = state.near;
					shirtWorn = worn;
				},
				onDogChange: (state) => {
					if (state.busy) {
						markPart('dog');
					}

					dogNear = state.near;
					dogFetching = state.busy;
				},
				onTutorialChange: (state) => {
					tutorialNear = state.near;
					tutorialOpen = state.busy;
				},
				onMarbleChange: (state) => {
					if (state.busy) {
						markPart('marble');
					}

					marbleNear = state.near;
					marbleOpen = state.busy;

					if (state.busy) {
						marbleLoaded = true;
					}
				},
				onIdeasChange: (state) => {
					if (state.busy) {
						markPart('ideas');
					}

					ideasNear = state.near;
					ideasOpen = state.busy;

					if (state.busy) {
						ideasLoaded = true;
					}
				},
				onBalanceChange: (state) => {
					balanceNear = state.near;
					balanceOpen = state.busy;

					if (state.busy) {
						balanceLoaded = true;
					}
				},
				onNoticeBoardChange: (state) => {
					if (state.busy) {
						markPart('notes');
					}

					boardNear = state.near;
					boardOpen = state.busy;

					if (state.busy) {
						boardLoaded = true;
					}
				},
				onPaintingChange: (state, art) => {
					paintingNear = state.near;
					paintingOpen = state.busy;
					paintingArt = art;
				},
				onLightChange: (state) => {
					if (state.busy) {
						markPart('light');
					}

					lightNear = state.near;
					lightOpen = state.busy;

					if (state.busy) {
						lightLoaded = true;
					}
				},
				onEmbroideryChange: (state) => {
					if (state.busy) {
						markPart('embroidery');
					}

					embroideryNear = state.near;
					embroideryOpen = state.busy;

					if (state.busy) {
						embroideryLoaded = true;
					}
				},
				onPrinterChange: (state) => {
					if (state.busy) {
						markPart('print3d');
					}

					printerNear = state.near;
					printerOpen = state.busy;

					if (state.busy) {
						printerLoaded = true;
					}
				},
				onBeatsChange: (state) => {
					beatsNear = state.near;
					beatsOpen = state.busy;

					if (state.busy) {
						beatsLoaded = true;
					}
				},
				onCabinetChange: (state) => {
					if (state.busy) {
						markPart('modules');
					}

					cabinetNear = state.near;
					cabinetOpen = state.busy;

					if (state.busy) {
						cabinetLoaded = true;
					}
				},
				onTvChange: (state) => {
					if (state.busy) {
						markPart('tv');
					}

					tvNear = state.near;
					tvOpen = state.busy;

					if (state.busy) {
						tvLoaded = true;
					}
				},
				onComputerChange: (state) => {
					if (state.busy) {
						markPart('laser');
					}

					computerNear = state.near;
					computerOpen = state.busy;

					if (state.busy) {
						computerLoaded = true;
					}
				},
				onCover: (apply) => {
					if (cancelled || coverLocked) {
						return;
					}

					coverLocked = true;
					const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

					const finish = (): void => {
						coverLocked = false;
						covered = false;
					};

					if (reduced) {
						apply();
						finish();
						return;
					}

					covered = true;
					coverTimer = window.setTimeout(() => {
						if (!cancelled) {
							apply();
						}

						covered = false;
						coverTimer = window.setTimeout(finish, COVER_FADE_MS);
					}, COVER_FADE_MS);
				},
			});
		}

		start().catch((error: unknown) => {
			console.error(error);
			if (!cancelled) {
				status =
					error instanceof Error && error.message === 'avatar'
						? 'Não foi possível carregar o avatar.'
						: 'Não foi possível carregar o mapa.';
			}
		});

		return () => {
			orientation.removeEventListener('change', syncOrientation);
			host?.removeEventListener('pointerdown', handoffFromMap);
			window.removeEventListener('touchend', fullScreen, { capture: true });
			document.removeEventListener('fullscreenchange', syncFullScreen);
			window.removeEventListener('keydown', onEscape);
			window.removeEventListener('message', onMessage);
			window.clearTimeout(coverTimer);
			cancelled = true;
			ready = false;
			covered = false;
			session?.destroy();
			session = undefined;
		};
	});

	/** Full screen hides the browser's address bar on a phone; asked for in answer to a touch only. */
	function enterFullScreen(): void {
		document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
	}

	function toggleFullScreen(): void {
		if (document.fullscreenElement) {
			document.exitFullscreen().catch(() => undefined);
		} else {
			enterFullScreen();
		}
	}

	function zoomIn(event: MouseEvent): void {
		session?.zoomIn();
		handoff(event);
	}

	function zoomOut(event: MouseEvent): void {
		session?.zoomOut();
		handoff(event);
	}

	/** Builds the window's picture the first time: the map drawn by the game, and its places in percent of it. */
	function readMiniMap(view: MiniMapView): NonNullable<typeof miniMap> {
		const { width, height } = view.image;
		return {
			src: view.image.toDataURL(),
			width,
			height,
			places: view.places.map((place) => ({
				room: place.room,
				title: place.title,
				left: ((place.bounds.x + place.bounds.width / 2) / width) * 100,
				top: ((place.bounds.y + place.bounds.height / 2) / height) * 100,
				width: (place.bounds.width / width) * 100,
				height: (place.bounds.height / height) * 100,
				icon: place.icon?.toDataURL() ?? null,
			})),
		};
	}

	function openMap(): void {
		if (!miniMap) {
			const view = session?.miniMap();

			if (!view) {
				return;
			}

			miniMap = readMiniMap(view);
		}

		mapOpen = true;
		session?.setCovered(true);
		mapDialog?.showModal();
	}

	/** The window closed (Esc, the close button, a choice): the map runs again. */
	function onMapClose(): void {
		mapOpen = false;
		session?.setCovered(false);
	}

	function choosePlace(place: MiniPlace, event: MouseEvent): void {
		mapDialog?.close();

		if (place.room) {
			session?.goToRoom(place.room);
		} else {
			session?.goToGarden();
		}

		handoff(event);
	}

	function chooseOverview(event: MouseEvent): void {
		mapDialog?.close();
		showOverview(event);
	}

	/** A press on the dimmed backdrop, outside the window, closes it. */
	function onMapPointerDown(event: PointerEvent): void {
		if (event.target === mapDialog) {
			mapDialog?.close();
			mapToggle?.focus();
		}
	}

	function drinkCoffee(event: MouseEvent): void {
		session?.drinkCoffee();
		handoff(event);
	}

	function useComputer(): void {
		session?.useComputer();
	}

	function useEasel(): void {
		session?.useEasel();
	}

	/** The easel dialog's close event: the avatar can walk again. */
	function closeEasel(): void {
		session?.closeEasel();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = easelDialog;

		if (!dialog) {
			return;
		}

		if (easelOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => easelFrame?.focus());
		} else if (!easelOpen && dialog.open) {
			dialog.close();
		}
	});

	function useBench(): void {
		session?.useBench();
	}

	/** The bench dialog's close event: the avatar can walk again. */
	function closeBench(): void {
		session?.closeBench();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = benchDialog;

		if (!dialog) {
			return;
		}

		if (benchOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => benchFrame?.focus());
		} else if (!benchOpen && dialog.open) {
			dialog.close();
		}
	});

	function feedBirds(): void {
		session?.feedBirds();
	}

	function tossCoin(): void {
		session?.tossCoin();
	}

	function smellFlowers(): void {
		session?.smellFlowers();
	}

	function useSwing(): void {
		session?.useSwing();
	}

	function useBubbles(): void {
		session?.useBubbles();
	}

	/** The bubble archery dialog's close event: the avatar can walk again. */
	function closeBubbles(): void {
		session?.closeBubbles();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = bubblesDialog;

		if (!dialog) {
			return;
		}

		if (bubblesOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => bubblesFrame?.focus());
		} else if (!bubblesOpen && dialog.open) {
			dialog.close();
		}
	});

	function useKite(): void {
		session?.useKite();
	}

	/** The kite game dialog's close event: the avatar can walk again. */
	function closeKite(): void {
		session?.closeKite();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = kiteDialog;

		if (!dialog) {
			return;
		}

		if (kiteOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => kiteFrame?.focus());
		} else if (!kiteOpen && dialog.open) {
			dialog.close();
		}
	});

	/** The indoor rooms the avatar has walked into, kept with the badges, for "Explorador". */
	const ROOMS_KEY = 'betakit.rooms.v1';
	const visitedRooms = new Set<string>(
		(() => {
			try {
				const stored: unknown = JSON.parse(localStorage.getItem(ROOMS_KEY) ?? '[]');
				return Array.isArray(stored) ? stored.filter((room): room is string => typeof room === 'string') : [];
			} catch {
				return [];
			}
		})(),
	);

	// A badge earned here or in a game in one of the dialogs: a small notice in the corner, one after another.
	$effect(() => onBadgesEarned((badges) => {
		badgeQueue = [...badgeQueue, ...badges];
	}));

	$effect(() => {
		const toast = badgeToast;

		if (!badgeShown || !toast) {
			toast?.hidePopover?.();
			return;
		}

		// A browser without popovers shows the notice as a plain fixed box, at the top of the page's own layers.
		if (typeof toast.showPopover !== 'function') {
			toast.classList.add('badge-toast-fallback');
		} else {
			// Shown again for each badge, so it comes above any dialog opened since.
			if (toast.matches(':popover-open')) {
				toast.hidePopover();
			}

			toast.showPopover();
		}

		// Always in front: a dialog (or full screen) opened while the notice shows would cover it, so the notice is
		// lifted back above it, without its entrance again.
		const layers = () => `${document.querySelectorAll('dialog[open]').length}:${document.fullscreenElement ? 1 : 0}`;
		let seen = layers();
		const lift = window.setInterval(() => {
			const now = layers();

			if (now === seen || typeof toast.showPopover !== 'function') {
				seen = now;
				return;
			}

			seen = now;
			toast.classList.add('badge-toast-still');
			toast.hidePopover();
			toast.showPopover();
		}, 150);
		const timer = window.setTimeout(() => {
			badgeQueue = badgeQueue.slice(1);
		}, 4000);
		return () => {
			window.clearInterval(lift);
			window.clearTimeout(timer);
			toast.classList.remove('badge-toast-fallback', 'badge-toast-still');
		};
	});

	function useFridge(): void {
		session?.useFridge();
	}

	/** The fridge door's close event: the avatar can walk again. */
	function closeFridge(): void {
		session?.closeFridge();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = fridgeDialog;

		if (!dialog) {
			return;
		}

		if (fridgeOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => fridgeFrame?.focus());
		} else if (!fridgeOpen && dialog.open) {
			dialog.close();
		}
	});

	function useTelescope(): void {
		session?.useTelescope();
	}

	/** The constellation game dialog's close event: the avatar can walk again. */
	function closeTelescope(): void {
		session?.closeTelescope();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = telescopeDialog;

		if (!dialog) {
			return;
		}

		if (telescopeOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => telescopeFrame?.focus());
		} else if (!telescopeOpen && dialog.open) {
			dialog.close();
		}
	});

	function useLamp(): void {
		session?.useLamp();
	}

	/** The lamp's block editor dialog's close event: the avatar can walk again and the lamp runs its program. */
	function closeLamp(): void {
		session?.closeLamp();

		// Every lamp programmed: the badge “Programador”.
		if (session?.lampsProgrammed()) {
			markPart('lamps');
		}

		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = lampDialog;

		if (!dialog) {
			return;
		}

		if (lampOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => lampFrame?.focus());
		} else if (!lampOpen && dialog.open) {
			dialog.close();
		}
	});

	function petCat(): void {
		session?.petCat();
	}

	function throwBall(): void {
		session?.throwBall();
	}

	function useMannequin(): void {
		session?.useMannequin();
	}

	function useTree(): void {
		session?.useTree();
	}

	function useTutorial(): void {
		session?.useTutorial();
	}

	/** The tutorial's close event: the avatar can walk again. */
	function closeTutorial(): void {
		session?.closeTutorial();
		host?.focus({ preventScroll: true });
	}

	function useCabinet(): void {
		session?.useCabinet();
	}

	/** The module cards dialog's close event: the avatar can walk again. */
	function closeCabinet(): void {
		session?.closeCabinet();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = cabinetDialog;

		if (!dialog) {
			return;
		}

		if (cabinetOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => cabinetFrame?.focus());
		} else if (!cabinetOpen && dialog.open) {
			dialog.close();
		}
	});

	function useBeats(): void {
		session?.useBeats();
	}

	/** The beat maker dialog's close event: the beat stops and the avatar can walk again. */
	function closeBeats(): void {
		const message: BeatsStopMessage = { type: BEATS_STOP_MESSAGE };
		beatsFrame?.contentWindow?.postMessage(message, window.location.origin);
		session?.closeBeats();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = beatsDialog;

		if (!dialog) {
			return;
		}

		if (beatsOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => beatsFrame?.focus());
		} else if (!beatsOpen && dialog.open) {
			dialog.close();
		}
	});

	function useMarble(): void {
		session?.useMarble();
	}

	/** The marble run dialog's close event: the avatar can walk again. */
	function closeMarble(): void {
		session?.closeMarble();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = marbleDialog;

		if (!dialog) {
			return;
		}

		if (marbleOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => marbleFrame?.focus());
		} else if (!marbleOpen && dialog.open) {
			dialog.close();
		}
	});

	function useBalance(): void {
		session?.useBalance();
	}

	/** The balance game dialog's close event: the avatar can walk again. */
	function closeBalance(): void {
		session?.closeBalance();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = balanceDialog;

		if (!dialog) {
			return;
		}

		if (balanceOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => balanceFrame?.focus());
		} else if (!balanceOpen && dialog.open) {
			dialog.close();
		}
	});

	function useIdeas(): void {
		session?.useIdeas();
	}

	/** The idea generator dialog's close event: the avatar can walk again. */
	function closeIdeas(): void {
		session?.closeIdeas();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = ideasDialog;

		if (!dialog) {
			return;
		}

		if (ideasOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => ideasFrame?.focus());
		} else if (!ideasOpen && dialog.open) {
			dialog.close();
		}
	});

	function useNoticeBoard(): void {
		session?.useNoticeBoard();
	}

	/** The notes dialog's close event: the board shows the notes left, and the avatar can walk again. */
	function closeNoticeBoard(): void {
		session?.closeNoticeBoard();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = boardDialog;

		if (!dialog) {
			return;
		}

		if (boardOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => boardFrame?.focus());
		} else if (!boardOpen && dialog.open) {
			dialog.close();
		}
	});

	function useEmbroidery(): void {
		session?.useEmbroidery();
	}

	/** The embroidery dialog's close event: the avatar can walk again. */
	function closeEmbroidery(): void {
		session?.closeEmbroidery();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = embroideryDialog;

		if (!dialog) {
			return;
		}

		if (embroideryOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => embroideryFrame?.focus());
		} else if (!embroideryOpen && dialog.open) {
			dialog.close();
		}
	});

	function useLight(): void {
		session?.useLight();
	}

	/** The light table dialog's close event: the avatar can walk again, and the table shows the wall. */
	function closeLight(): void {
		session?.closeLight();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = lightDialog;

		if (!dialog) {
			return;
		}

		if (lightOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => lightFrame?.focus());
		} else if (!lightOpen && dialog.open) {
			dialog.close();
		}
	});

	function viewPainting(): void {
		session?.viewPainting();
	}

	/** The painting dialog's close event: the avatar can walk again. */
	function closePainting(): void {
		session?.closePainting();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = paintingDialog;

		if (!dialog) {
			return;
		}

		if (paintingOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => paintingViewer?.focus());
		} else if (!paintingOpen && dialog.open) {
			dialog.close();
		}
	});

	function usePrinter(): void {
		session?.usePrinter();
	}

	/** The 3D printer dialog's close event: the avatar can walk again. */
	function closePrinter(): void {
		session?.closePrinter();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = printerDialog;

		if (!dialog) {
			return;
		}

		if (printerOpen && !dialog.open) {
			dialog.showModal();
			void tick().then(() => printerFrame?.focus());
		} else if (!printerOpen && dialog.open) {
			dialog.close();
		}
	});

	function useTv(): void {
		session?.useTv();
	}

	/** The video game dialog's close event: the avatar stands up from the sofa. */
	function closeTv(): void {
		session?.closeTv();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = tvDialog;

		if (!dialog) {
			return;
		}

		if (tvOpen && !dialog.open) {
			dialog.showModal();
			// Focus the screen, not the X, so the X shows no focus ring after an E press.
			void tick().then(() => tvFrame?.focus());
		} else if (!tvOpen && dialog.open) {
			dialog.close();
		}
	});

	/** The dialog's close event: the X button, or Escape while focus is in the dialog outside the app. */
	function closeComputer(): void {
		session?.closeComputer();
		host?.focus({ preventScroll: true });
	}

	$effect(() => {
		const dialog = computerDialog;

		if (!dialog) {
			return;
		}

		if (computerOpen && !dialog.open) {
			dialog.showModal();
			// The dialog would focus its first control, the X, and show its focus ring after an E press. The
			// laser bed app takes focus instead, so the keyboard works there at once.
			void tick().then(() => computerFrame?.focus());
		} else if (!computerOpen && dialog.open) {
			dialog.close();
		}
	});
</script>

<div class="stage" inert={portrait} bind:this={stage}>
	<div class="preview" bind:this={host} tabindex="-1"></div>
	{#if joystick}
		<div class="joystick" style:left="{joystick.x}px" style:top="{joystick.y}px" style:--reach="{JOYSTICK_REACH}px" aria-hidden="true">
			<span class="knob" style:transform="translate({joystick.knobX}px, {joystick.knobY}px)"></span>
		</div>
	{/if}
	<div class="cover" class:on={covered}></div>
	{#if status}
		<p class="status">{status}</p>
	{/if}
	{#if birdsFeeding}
		<p class="visually-hidden" role="status">dando comida aos passarinhos</p>
	{/if}
	{#if fountainTossing}
		<p class="visually-hidden" role="status">jogando uma moedinha na fonte</p>
	{/if}
	{#if flowersSmelling}
		<p class="visually-hidden" role="status">cheirando as flores</p>
	{/if}
	{#if swingRiding}
		<p class="visually-hidden" role="status">balançando no balanço</p>
	{/if}
	{#if catPetting}
		<p class="visually-hidden" role="status">fazendo carinho no gato</p>
	{/if}
	{#if dogFetching}
		<p class="visually-hidden" role="status">jogando a bolinha para o cachorro</p>
	{/if}
	{#if treeBusy && !treeEating}
		<p class="visually-hidden" role="status">regando a árvore</p>
	{/if}
	{#if treeEating}
		<div class="snack">
			<canvas bind:this={appleCanvas} width={APPLE_GRID} height={APPLE_GRID} aria-hidden="true"></canvas>
			<p class="visually-hidden" role="status">comendo uma maçã</p>
		</div>
	{/if}
	{#if coffeeDrinking}
		<div class="snack">
			<canvas bind:this={cupCanvas} width={CUP_GRID} height={CUP_GRID} aria-hidden="true"></canvas>
			<p class="visually-hidden" role="status">tomando um café</p>
		</div>
	{/if}
	{#if ready && coffeeNear && !coffeeDrinking && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={drinkCoffee}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 10h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 12h2a2 2 0 0 1 0 4h-2M8 3v4M12 3v4" />
				</svg>
				tomar um café
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && computerNear && !computerOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useComputer}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 4h18v12H3zM8 20h8M12 16v4" />
				</svg>
				usar o computador
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && easelNear && !easelOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useEasel}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 20l6-6M14 4l6 6-8 8-6-6zM9 9l6 6" />
				</svg>
				pintar
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && benchNear && !benchOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useBench}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 14h18M5 14v6M19 14v6M7 14v-4h4v4M14 14V8M12 8h4M9 10V7" />
				</svg>
				usar a bancada
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && tutorialNear && !tutorialOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useTutorial}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V15M12 18v.01M3 3h18v18H3z" />
				</svg>
				ver o tutorial
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && cabinetNear && !cabinetOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useCabinet}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 3h16v18H4zM4 9h16M4 15h16M10 6h4M10 12h4M10 18h4" />
				</svg>
				abrir o gaveteiro
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && beatsNear && !beatsOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useBeats}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 4h18v16H3zM3 10h18M7 10v10M12 10v10M17 10v10M6 7h3" />
				</svg>
				fazer batidas
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && embroideryNear && !embroideryOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useEmbroidery}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M19 3L5 17M16 3h5v5M4 20l3-3M9 13l2 2M12 10l2 2" />
				</svg>
				bordar
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && lightNear && !lightOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useLight}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="9" cy="10" r="5" />
					<circle cx="15" cy="10" r="5" />
					<circle cx="12" cy="15" r="5" />
				</svg>
				misturar luzes
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && paintingNear && !paintingOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={viewPainting}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 4h16v16H4zM8 8h8v8H8z" />
				</svg>
				apreciar arte
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && printerNear && !printerOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={usePrinter}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 4h18v12H3zM8 20h8M12 16v4" />
				</svg>
				usar o computador
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && marbleNear && !marbleOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useMarble}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 6l12 3M21 12l-12 3M6 18h6" />
					<circle cx="5" cy="3.5" r="1.5" />
				</svg>
				montar engenhoca
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && balanceNear && !balanceOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useBalance}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M8 20h8v-4H8zM10 16l-2-5h8l-2 5M9 11l3-6 3 6" />
				</svg>
				jogar equilíbrio
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && ideasNear && !ideasOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useIdeas}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 7h6v10H3zM9 5h6v12H9zM15 7h6v10h-6zM11 9h2v3h-2M12 14v1" />
				</svg>
				gerar ideia
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && boardNear && !boardOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useNoticeBoard}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 4h16v16H4zM8 8h5v5H8zM15 11h2M9 16h7M10.5 8V6.5" />
				</svg>
				deixar recado
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && tvNear && !tvOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useTv}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 8h12a4 4 0 0 1 4 4v2a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-2a4 4 0 0 1 4-4zM7 10v3M5.5 11.5h3M16 11h.01M18 13h.01" />
				</svg>
				jogar videogame
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && treeNear && !treeBusy && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useTree}>
				{#if treeApples}
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M12 8c-2-1.5-7-1.5-7 4.5C5 17 8 21 10 21c1 0 1.2-.6 2-.6s1 .6 2 .6c2 0 5-4 5-8.5C19 6.5 14 6.5 12 8zM12 8c0-2 1-4 3-5" />
					</svg>
					comer uma maçã
				{:else}
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 10h11v9H4zM7 10V7a2.5 2.5 0 0 1 5 0v3M15 13l5-5M19 6l2 2M8 3v1M12 2v1" />
					</svg>
					regar a árvore
				{/if}
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && birdsNear && !birdsFeeding && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={feedBirds}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M16 10a3 3 0 0 0-6 0c-4 0-6 3-6 6v1h8a6 6 0 0 0 4-7zM16 9l3 1-3 1M4 15l-2-1M9 17v3M13 17v3M7 13c1.5 1.5 3.5 1.5 5 0" />
				</svg>
				dar comida
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && fountainNear && !fountainTossing && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={tossCoin}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="8" />
					<path d="M12 8v8M14.5 9.5h-3.5a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H9.5" />
				</svg>
				jogar moedinha
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && switchNear && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={() => session?.useSwitch()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
				</svg>
				{night ? 'mudar para dia' : 'mudar para noite'}
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && flowersNear && !flowersSmelling && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={smellFlowers}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="8" r="2.5" />
					<path d="M12 5.5a2.5 2.5 0 1 1 2.4 1.8M9.6 7.3A2.5 2.5 0 1 1 12 5.5M14.4 8.7a2.5 2.5 0 1 1-2.4 1.8M12 10.5a2.5 2.5 0 1 1-2.4-1.8M12 10.5V21M12 17c-2.5 0-4-1.5-4-3.5 2.5 0 4 1.5 4 3.5zM12 15c2.5 0 4-1.5 4-3.5-2.5 0-4 1.5-4 3.5z" />
				</svg>
				cheirar as flores
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && swingRiding && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useSwing}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
				</svg>
				descer
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && swingNear && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useSwing}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M3 4h18M7 4v10M17 4v10M5 14h14v3H5z" />
				</svg>
				balançar
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && bubblesNear && !bubblesOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useBubbles}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="8" cy="8" r="4" />
					<circle cx="16" cy="6" r="2" />
					<circle cx="15" cy="15" r="3" />
					<path d="M6 21l3-6" />
				</svg>
				soprar bolhas
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && kiteNear && !kiteOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useKite}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M12 2l6 7-6 9-6-9z" />
					<path d="M12 18l2 4" />
				</svg>
				soltar pipa
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && fridgeNear && !fridgeOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useFridge}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M7 2h10v20H7z" />
					<path d="M7 9h10" />
					<path d="M10 5v2M10 12v3" />
				</svg>
				ver a geladeira
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && telescopeNear && !telescopeOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useTelescope}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.3l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />
				</svg>
				olhar no telescópio
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && lampNear && !lampOpen && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useLamp}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M8 3h8l3 8H5zM12 11v9M8 21h8" />
				</svg>
				programar o abajur
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && dogNear && !dogFetching && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={throwBall}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="8" />
					<path d="M5 9c3 1 5 4 5 10M19 15c-3-1-5-4-5-10" />
				</svg>
				jogar bolinha
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && mannequinNear && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={useMannequin}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M9 3 4 6l2 4 2-1v12h8V9l2 1 2-4-5-3a3 3 0 0 1-6 0z" />
				</svg>
				{shirtWorn ? 'devolver camiseta' : 'vestir camiseta'}
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && catNear && !catPetting && !portrait}
		<div class="action">
			<button type="button" aria-keyshortcuts="E" onclick={petCat}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />
				</svg>
				fazer carinho
				<kbd aria-hidden="true">E</kbd>
			</button>
		</div>
	{:else if ready && walkHint && !portrait}
		<p class="hint">Toque no chão para caminhar.</p>
	{/if}
	<dialog class="computer" bind:this={computerDialog} aria-labelledby="computer-title" onclose={closeComputer}>
		<header class="computer-bar">
			<h2 id="computer-title">computador do laser</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => computerDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if computerLoaded}
			<iframe class="computer-screen" bind:this={computerFrame} src={publicUrl('laser-bed/')} title="mesa de corte"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={easelDialog} aria-labelledby="easel-title" onclose={closeEasel}>
		<header class="computer-bar">
			<h2 id="easel-title">cavalete</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => easelDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if easelLoaded}
			<iframe class="computer-screen" bind:this={easelFrame} src={publicUrl('pintura/')} title="cavalete"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={benchDialog} aria-labelledby="bench-title" onclose={closeBench}>
		<header class="computer-bar">
			<h2 id="bench-title">bancada de eletrônica</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => benchDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if benchLoaded}
			<iframe class="computer-screen" bind:this={benchFrame} src={benchSrc} title="bancada de eletrônica"></iframe>
		{/if}
	</dialog>
	<MapTutorial open={tutorialOpen} onclose={closeTutorial} />
	<dialog class="computer" bind:this={cabinetDialog} aria-labelledby="cabinet-title" onclose={closeCabinet}>
		<header class="computer-bar">
			<h2 id="cabinet-title">gaveteiro de módulos</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => cabinetDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if cabinetLoaded}
			<iframe class="computer-screen" bind:this={cabinetFrame} src={publicUrl('fichas/')} title="fichas dos módulos"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={beatsDialog} aria-labelledby="beats-title" onclose={closeBeats}>
		<header class="computer-bar">
			<h2 id="beats-title">sintetizador de batidas</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => beatsDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if beatsLoaded}
			<iframe class="computer-screen" bind:this={beatsFrame} src={publicUrl('batidas/')} title="gerador de batidas" allow="autoplay"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={embroideryDialog} aria-labelledby="embroidery-title" onclose={closeEmbroidery}>
		<header class="computer-bar">
			<h2 id="embroidery-title">máquina de costura</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => embroideryDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if embroideryLoaded}
			<iframe class="computer-screen" bind:this={embroideryFrame} src={publicUrl('bordado/')} title="bordado em ponto-cruz"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={lightDialog} aria-labelledby="light-title" onclose={closeLight}>
		<header class="computer-bar">
			<h2 id="light-title">mesa de luz</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => lightDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if lightLoaded}
			<iframe class="computer-screen" bind:this={lightFrame} src={publicUrl('luz/')} title="mesa de luz"></iframe>
		{/if}
	</dialog>
	<dialog class="computer painting-view" bind:this={paintingDialog} aria-labelledby="painting-title" onclose={closePainting}>
		<header class="computer-bar">
			<h2 id="painting-title">apreciar arte</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => paintingDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		<PaintingViewer bind:this={paintingViewer} art={paintingOpen ? paintingArt : null} />
	</dialog>
	<dialog class="computer" bind:this={printerDialog} aria-labelledby="printer-title" onclose={closePrinter}>
		<header class="computer-bar">
			<h2 id="printer-title">computador da impressora 3D</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => printerDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if printerLoaded}
			<iframe class="computer-screen" bind:this={printerFrame} src={publicUrl('impressora-3d/')} title="mesa da impressora 3D"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={marbleDialog} aria-labelledby="marble-title" onclose={closeMarble}>
		<header class="computer-bar">
			<h2 id="marble-title">painel de bolinha de gude</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => marbleDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if marbleLoaded}
			<iframe class="computer-screen" bind:this={marbleFrame} src={publicUrl('engenhoca/')} title="engenhoca de bolinha de gude"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={balanceDialog} aria-labelledby="balance-title" onclose={closeBalance}>
		<header class="computer-bar">
			<h2 id="balance-title">mesa redonda</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => balanceDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if balanceLoaded}
			<iframe class="computer-screen" bind:this={balanceFrame} src={publicUrl('equilibrio/')} title="jogo de equilíbrio"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={bubblesDialog} aria-labelledby="bubbles-title" onclose={closeBubbles}>
		<header class="computer-bar">
			<h2 id="bubbles-title">bolhas de sabão</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => bubblesDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if bubblesLoaded}
			<iframe class="computer-screen" bind:this={bubblesFrame} src={publicUrl('bolhas/')} title="jogo de arco e flecha nas bolhas"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={kiteDialog} aria-labelledby="kite-title" onclose={closeKite}>
		<header class="computer-bar">
			<h2 id="kite-title">pipa</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => kiteDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if kiteLoaded}
			<iframe class="computer-screen" bind:this={kiteFrame} src={publicUrl('pipa/')} title="jogo de soltar pipa no vento"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={fridgeDialog} aria-labelledby="fridge-title" onclose={closeFridge}>
		<header class="computer-bar">
			<h2 id="fridge-title">geladeira</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => fridgeDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if fridgeLoaded}
			<iframe class="computer-screen" bind:this={fridgeFrame} src={publicUrl('geladeira/')} title="porta da geladeira com as insígnias"></iframe>
		{/if}
	</dialog>
	<!-- A popover, so the notice is shown in the top layer, over the open dialogs too. -->
	<div class="badge-toast" role="status" popover="manual" bind:this={badgeToast}>
		{#if badgeShown}
			{@const index = BADGES.findIndex((badge) => badge.id === badgeShown.id)}
			<span
				class="badge-magnet"
				style="--sheet: url({publicUrl('badges/magnets.png')}); --index: {index}; --count: {BADGES.length}; --cell: {MAGNET_SIZE * 2}px;"
				aria-hidden="true"
			></span>
			<span class="badge-text">
				<span class="badge-label">nova insígnia!</span>
				<strong>{badgeShown.name}</strong>
			</span>
		{/if}
	</div>
	<dialog class="computer" bind:this={telescopeDialog} aria-labelledby="telescope-title" onclose={closeTelescope}>
		<header class="computer-bar">
			<h2 id="telescope-title">telescópio</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => telescopeDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if telescopeLoaded}
			<iframe class="computer-screen" bind:this={telescopeFrame} src={publicUrl('telescopio/')} title="céu do telescópio para criar constelações"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={lampDialog} aria-labelledby="lamp-title" onclose={closeLamp}>
		<header class="computer-bar">
			<h2 id="lamp-title">abajur</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => lampDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if lampLoaded}
			<iframe class="computer-screen" bind:this={lampFrame} src={`${publicUrl('abajur/')}?abajur=${lampId}`} title="blocos para programar o abajur"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={ideasDialog} aria-labelledby="ideas-title" onclose={closeIdeas}>
		<header class="computer-bar">
			<h2 id="ideas-title">gerador de ideias</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => ideasDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if ideasLoaded}
			<iframe class="computer-screen" bind:this={ideasFrame} src={publicUrl('ideias/')} title="gerador de ideias"></iframe>
		{/if}
	</dialog>
	<dialog class="computer" bind:this={boardDialog} aria-labelledby="board-title" onclose={closeNoticeBoard}>
		<header class="computer-bar">
			<h2 id="board-title">quadro de cortiça</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => boardDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if boardLoaded}
			<iframe class="computer-screen" bind:this={boardFrame} src={publicUrl('recados/')} title="quadro de recados"></iframe>
		{/if}
	</dialog>
	<dialog class="computer tv" bind:this={tvDialog} aria-labelledby="tv-title" onclose={closeTv}>
		<header class="computer-bar">
			<h2 id="tv-title">videogame</h2>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => tvDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</header>
		{#if tvLoaded}
			<iframe class="computer-screen tv-screen" bind:this={tvFrame} src={publicUrl('videogame/')} title="videogame"></iframe>
		{/if}
	</dialog>
	<div class="controls">
		<button type="button" aria-label="Aproximar" disabled={!ready || !canZoomIn} onclick={zoomIn}>+</button>
		<button type="button" aria-label="Afastar" disabled={!ready || !canZoomOut} onclick={zoomOut}>−</button>
		<button type="button" class="map-toggle" bind:this={mapToggle} disabled={!ready} onclick={openMap}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />
			</svg>
			mapa
		</button>
	</div>
	{#if fullScreenAvailable}
		<!-- Full screen: its own button in the top right corner, on a phone only. -->
		<div class="controls corner">
			<button type="button" aria-label={fullScreenOn ? 'Sair da tela cheia' : 'Tela cheia'} aria-pressed={fullScreenOn} onclick={toggleFullScreen}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					{#if fullScreenOn}
						<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
					{:else}
						<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
					{/if}
				</svg>
			</button>
		</div>
	{/if}
</div>
<dialog
	class="computer mini-map"
	style:--map-ratio={miniMap ? miniMap.width / miniMap.height : 1}
	bind:this={mapDialog} aria-labelledby="mini-map-title" onclose={onMapClose} onpointerdown={onMapPointerDown}>
	<header class="computer-bar">
		<h2 id="mini-map-title">mapa</h2>
		<div class="mini-map-actions">
			<button type="button" class="mini-map-overview" onclick={chooseOverview}>ver tudo</button>
			<button type="button" class="computer-close" aria-label="Fechar" onclick={() => mapDialog?.close()}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>
	</header>
	{#if miniMap}
		<div class="mini-map-picture" style:aspect-ratio="{miniMap.width} / {miniMap.height}">
			<img src={miniMap.src} alt="" />
			{#each miniMap.places as place (place.room ?? 'jardim')}
				<button
					type="button"
					class="mini-map-place"
					aria-label={place.title}
					title={place.title}
					style:left="{place.left - place.width / 2}%"
					style:top="{place.top - place.height / 2}%"
					style:width="{place.width}%"
					style:height="{place.height}%"
					onclick={(event) => choosePlace(place, event)}
				>
					{#if place.icon}
						<img src={place.icon} alt="" />
					{/if}
				</button>
			{/each}
		</div>
	{/if}
</dialog>
<OrientationNotice />

<style>
	.preview {
		position: fixed;
		inset: 0;
		background: var(--color-bg-brand);
		touch-action: none;
		overscroll-behavior: none;
	}

	.preview:focus {
		outline: none;
	}

	/* The touch joystick, centred where the finger first touched: a light ring and a yellow knob, like the map buttons. */
	.joystick {
		position: fixed;
		z-index: 1;
		width: calc(var(--reach) * 2 + 24px);
		height: calc(var(--reach) * 2 + 24px);
		border: 4px solid var(--color-ink);
		border-radius: 50%;
		background: rgb(255 255 255 / 0.35);
		transform: translate(-50%, -50%);
		pointer-events: none;
	}

	.knob {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 48px;
		height: 48px;
		margin: -24px 0 0 -24px;
		border: 4px solid var(--color-ink);
		border-radius: 50%;
		background: var(--color-yellow);
		box-shadow: 0 4px 0 var(--color-ink);
	}

	.preview :global(canvas) {
		image-rendering: pixelated;
		image-rendering: crisp-edges;
	}

	.status {
		position: fixed;
		z-index: 1;
		margin: var(--space-4);
		color: var(--color-fg-on-brand);
		background: var(--color-bg-brand);
		font-family: var(--font-body);
		font-size: var(--text-body-md);
		line-height: var(--leading-body);
	}

	:global(html),
	:global(body) {
		margin: 0;
		height: 100%;
		overflow: hidden;
		background: var(--color-bg-brand);
	}

	.cover {
		position: fixed;
		z-index: 3;
		inset: 0;
		background: var(--color-bg-brand);
		opacity: 0;
		pointer-events: none;
		transition: opacity 150ms linear;
	}

	.cover.on {
		opacity: 1;
		pointer-events: auto;
	}


	/* The big coffee cup, or the big apple, over the map. */
	.snack {
		position: fixed;
		z-index: 2;
		top: 50%;
		left: 50%;
		padding: var(--space-6);
		background: var(--color-bg-editorial);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard);
		transform: translate(-50%, -50%);
		pointer-events: none;
	}

	.snack canvas {
		display: block;
		width: 256px;
		height: 256px;
		image-rendering: pixelated;
		image-rendering: crisp-edges;
	}

	@media (max-height: 480px) {
		.snack canvas {
			width: 160px;
			height: 160px;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.snack {
			animation: snack-in var(--motion-duration-base) var(--motion-ease);
		}
	}

	@keyframes snack-in {
		from {
			opacity: 0;
			transform: translate(-50%, -50%) scale(0.9);
		}

		to {
			opacity: 1;
			transform: translate(-50%, -50%);
		}
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
		border: 0;
	}

	.hint {
		position: fixed;
		z-index: 2;
		left: max(var(--space-4), env(safe-area-inset-left));
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
		max-width: 16rem;
		margin: 0;
		padding: var(--space-2) var(--space-3);
		color: var(--color-fg-on-highlight);
		background: var(--color-bg-highlight);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-body);
		font-size: var(--text-body-sm);
		line-height: var(--leading-body);
		pointer-events: none;
	}

	.action {
		position: fixed;
		z-index: 2;
		left: max(var(--space-4), env(safe-area-inset-left));
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
		touch-action: manipulation;
	}

	.action kbd {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: var(--space-5);
		height: var(--space-5);
		padding: 0 var(--space-1);
		background: var(--color-white);
		border: var(--stroke-1) solid var(--color-border);
		/* The button's own type, Montserrat bold: the label font draws its capital E as an epsilon. */
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
		text-transform: uppercase;
	}

	@media (hover: none), (pointer: coarse) {
		.action kbd {
			display: none;
		}
	}

	.computer {
		box-sizing: border-box;
		width: min(1100px, calc(100vw - 2 * var(--space-6)));
		height: min(720px, calc(100dvh - 2 * var(--space-6)));
		max-width: none;
		max-height: none;
		margin: auto;
		padding: 0;
		overflow: hidden;
		background: var(--color-bg-editorial);
		color: var(--color-fg);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard);
	}

	.computer[open] {
		display: flex;
		flex-direction: column;
	}

	.computer::backdrop {
		background: color-mix(in srgb, var(--color-ink) 55%, transparent);
	}

	.computer-bar {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border-bottom: var(--stroke-button) solid var(--color-border);
	}

	.computer-bar h2 {
		margin: 0;
		padding: 0 var(--space-4);
		font-family: var(--font-subheading);
		font-size: var(--text-body-md);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
	}

	.computer-close {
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

	.computer-close svg {
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: square;
	}

	.computer-close:hover {
		background: color-mix(in srgb, var(--color-bg-brand) 82%, var(--color-ink));
	}

	.computer-close:focus-visible {
		outline: var(--stroke-2) solid var(--color-fg-on-brand);
		outline-offset: calc(-2 * var(--stroke-2));
	}

	.computer-screen {
		display: block;
		flex: 1;
		width: 100%;
		min-height: 0;
		border: 0;
		background: var(--color-bg-editorial);
	}

	/* On a phone every station dialog takes the whole screen, without a frame, and the map does not show around it. */
	@media (max-height: 500px), (max-width: 900px) {
		.computer {
			width: 100vw;
			height: 100dvh;
			border: 0;
			box-shadow: none;
		}
	}

	/* On a short screen every station dialog takes more of the height and its bar is thinner. */
	@media (max-height: 480px) {
		.computer-bar h2 {
			padding: 0 var(--space-3);
			font-size: var(--text-body-sm);
		}

		.computer-close {
			width: var(--space-6);
			height: var(--space-6);
		}

		.computer-close svg {
			width: var(--space-4);
			height: var(--space-4);
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.computer[open] {
			animation: computer-in var(--motion-duration-base) var(--motion-ease);
		}
	}

	@keyframes computer-in {
		from {
			opacity: 0;
		}

		to {
			opacity: 1;
		}
	}

	.controls {
		position: fixed;
		z-index: 2;
		right: max(var(--space-4), env(safe-area-inset-right));
		bottom: max(var(--space-4), env(safe-area-inset-bottom));
		display: flex;
		gap: var(--space-2);
		touch-action: manipulation;
	}

	/* The full screen button stands alone in the top right corner. */
	.controls.corner {
		top: max(var(--space-4), env(safe-area-inset-top));
		bottom: auto;
	}

	.action button,
	.controls button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--space-8);
		height: var(--space-8);
		padding: 0;
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		box-shadow: var(--shadow-hard-sm);
		font-family: var(--font-subheading);
		font-size: var(--text-heading-sm);
		font-weight: var(--weight-bold);
		line-height: var(--leading-none);
		cursor: pointer;
		user-select: none;
		transition:
			transform var(--motion-duration-fast) var(--motion-ease),
			box-shadow var(--motion-duration-fast) var(--motion-ease);
	}

	.action button {
		width: auto;
		height: var(--space-8);
		padding: 0 var(--space-4);
		gap: var(--space-2);
		font-size: var(--text-body-md);
		white-space: nowrap;
		pointer-events: auto;
	}

	/* "mapa": a wider button with its icon and text. */
	.controls .map-toggle {
		width: auto;
		gap: var(--space-2);
		padding: 0 var(--space-3);
		font-size: var(--text-body-md);
	}

	/* A painting shown large: a smaller window than the station apps, taller than wide like the frame. */
	.computer.painting-view {
		width: min(560px, calc(100vw - 2 * var(--space-6)));
		height: min(760px, calc(100dvh - 2 * var(--space-6)));
	}

	/* The "mapa" window: as wide as the screen allows for the map's shape, under its bar, on any screen. */
	.computer.mini-map {
		width: min(
			900px,
			calc(100vw - 2 * var(--space-4)),
			calc((100dvh - 2 * var(--space-4) - var(--space-8) - 3 * var(--stroke-button)) * var(--map-ratio, 1)) + 2 * var(--stroke-button)
		);
		/* A modal dialog is pinned to every edge, so a plain auto height would stretch it to the screen. */
		height: fit-content;
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard);
	}

	.mini-map-actions {
		display: flex;
		align-items: stretch;
	}

	.mini-map-overview {
		padding: 0 var(--space-4);
		background: var(--color-bg-highlight);
		color: var(--color-fg-on-highlight);
		border: 0;
		border-left: var(--stroke-button) solid var(--color-border);
		border-radius: var(--radius-none);
		font-family: var(--font-subheading);
		font-size: var(--text-body-sm);
		font-weight: var(--weight-bold);
		cursor: pointer;
	}

	.mini-map-overview:hover,
	.mini-map-overview:focus-visible {
		background: var(--color-white);
	}

	.mini-map-picture {
		position: relative;
		width: 100%;
		container-type: inline-size;
	}

	.mini-map-picture > img {
		display: block;
		width: 100%;
		height: 100%;
	}

	.mini-map-place {
		position: absolute;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		background: transparent;
		border: var(--stroke-2) solid transparent;
		border-radius: var(--radius-none);
		cursor: pointer;
	}

	.mini-map-place:hover,
	.mini-map-place:focus-visible {
		background: color-mix(in srgb, var(--color-white) 25%, transparent);
		border-color: var(--color-border);
		outline: none;
	}

	/* Each symbol at the same size, about five times its drawing on the map, with a white edge that lifts it off
	   the floor's drawing (a cut-out sticker, not a frame). */
	.mini-map-place img {
		width: calc(90 / 1152 * 100cqw);
		filter: drop-shadow(2px 0 0 var(--color-white)) drop-shadow(-2px 0 0 var(--color-white))
			drop-shadow(0 2px 0 var(--color-white)) drop-shadow(0 -2px 0 var(--color-white))
			drop-shadow(3px 3px 0 color-mix(in srgb, var(--color-ink) 45%, transparent));
		image-rendering: pixelated;
		pointer-events: none;
	}

	.action button svg,
	.controls button svg {
		flex: none;
		width: var(--space-5);
		height: var(--space-5);
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: square;
		stroke-linejoin: miter;
	}

	.action button:hover:not(:disabled),
	.controls button:hover:not(:disabled) {
		transform: translateY(var(--motion-hover-offset));
		box-shadow: var(--shadow-hard);
	}

	.action button:active:not(:disabled),
	.controls button:active:not(:disabled) {
		transform: translate(var(--motion-press-offset), var(--motion-press-offset));
		box-shadow: none;
	}

	.action button:focus-visible,
	.controls button:focus-visible {
		outline: var(--stroke-2) solid var(--color-border);
		outline-offset: var(--space-2);
	}

	.controls button:disabled {
		opacity: 0.4;
		box-shadow: none;
		cursor: default;
	}

	@media (orientation: portrait) {
		.stage {
			pointer-events: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cover,
			.action button,
		.controls button {
			transition: none;
		}

				.action button:hover:not(:disabled),
		.action button:active:not(:disabled),
		.controls button:hover:not(:disabled),
		.controls button:active:not(:disabled) {
			transform: none;
		}
	}

	/* A badge just earned: a small notice at the top right, in front of the map and of any open dialog. */
	.badge-toast {
		position: fixed;
		inset: var(--space-4) var(--space-4) auto auto;
		margin: 0;
		display: none;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-4) var(--space-2) var(--space-2);
		color: var(--color-fg-strong);
		background: var(--color-white);
		border: var(--stroke-button) solid var(--color-border);
		box-shadow: var(--shadow-hard-sm);
		pointer-events: none;
	}

	.badge-toast:popover-open {
		display: flex;
		animation: badge-in 0.3s ease-out;
	}

	.badge-toast.badge-toast-still {
		animation: none;
	}

	.badge-toast.badge-toast-fallback {
		display: flex;
		z-index: 2147483647;
	}

	.badge-magnet {
		width: var(--cell);
		height: var(--cell);
		background-image: var(--sheet);
		background-size: calc(var(--cell) * var(--count)) var(--cell);
		background-position: calc(var(--cell) * var(--index) * -1) 0;
		image-rendering: pixelated;
	}

	.badge-text {
		display: flex;
		flex-direction: column;
		line-height: var(--leading-tight);
	}

	.badge-label {
		font-family: var(--font-label);
		font-size: 11px;
		letter-spacing: var(--tracking-label);
		text-transform: uppercase;
	}

	@keyframes badge-in {
		from {
			transform: translateY(-12px);
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.badge-toast {
			animation: none;
		}
	}
</style>
