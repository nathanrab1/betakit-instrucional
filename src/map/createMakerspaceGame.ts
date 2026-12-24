import Phaser from 'phaser';
import type { ParticipantAvatar } from '../avatar/participant';
import { AvatarPresence, type AvatarPose } from './avatarPresence';
import { readCollisions } from './avatarMotion';
import { TREE_LOWER_TOP, TREE_TRUNK_BASE, TreeStation, findGardenTree, type TreeState } from './treeStation';
import { GardenBirds } from './gardenBirds';
import { GardenSwing, SWING_BASE, SWING_MARKER_TOP, findGardenSwing } from './gardenSwing';
import { BUBBLES_BASE, BUBBLES_MARKER_TOP, GardenBubbles, findGardenBubbles } from './gardenBubbles';
import { GardenKite, KITE_BASE, KITE_MARKER_TOP, findGardenKite } from './gardenKite';
import { GardenTelescope, TELESCOPE_BASE, TELESCOPE_MARKER_TOP, findGardenTelescope } from './gardenTelescope';
import { FRIDGE_BASE, FRIDGE_ITEM, FRIDGE_MARKER_TOP, FridgeStation } from './fridgeStation';
import { DayNightSwitch, findDayNightSwitch } from './dayNightSwitch';
import { NightTime } from './nightTime';
import { LAMP_BASE, LAMP_MARKER_TOP, LAMP_OFF_TILE, LAMP_ON_TILE, ProgrammableLamp, findProgrammableLamps } from './programmableLamp';
import { GardenFlowers, findGardenFlowers } from './gardenFlowers';
import { FOUNTAIN_BASE, FOUNTAIN_MARKER_TOP, GardenFountain, findGardenFountain } from './gardenFountain';
import { DOG_HIGHLIGHT_RECT, GardenDog } from './gardenDog';
import { CAT_HIGHLIGHT_RECT, HouseCat, type SortedItem } from './houseCat';
import { CoffeeStation, findCoffeeMachine } from './coffeeStation';
import { loadEasel, loadWall, saveEasel, saveWallPainting } from '../painting/paintingStore';
import { Station, findItemArea, findItemTile, widenOverItems, type StationRect, type StationState } from './station';
import { LaserCutter } from './laserCutter';
import { Printer3d } from './printer3d';
import type { PrintJob } from '../print3d/printMessage';
import { BALANCE_SHAPES_SIZE, drawBalanceShapes } from './balanceShapes';
import { StationHighlight, drawItemTiles } from './stationHighlight';
import { TvStation, findTvScreen, findTvSofa, tvCornerArea } from './tvStation';
import { EaselStation, WALL_SLOTS, findEasel, findGalleryWall } from './easelStation';
import { FRAME, FRAME_TOP, slotCenter } from '../painting/galleryWall';
import { GARMENT, GARMENT_ON_MANNEQUIN, loadMannequin } from '../embroidery/garment';
import { composeWithShirt, isShirtWorn, setShirtWorn } from '../embroidery/wornShirt';
import { drawLightPixels, readLight, sampleShapes } from '../light/lightStore';
import { CORK_ON_BOARD, NOTE_COLORS, readNotes, sampleNotes } from '../notes/noteStore';
import { bellNote, railColor, readRun, sampleRun } from '../marble/marbleStore';
import type { LaserCut } from '../laser/cutMessage';
import { createNavigationGrid } from './pathfinding';
import { indoorAt, readRoomCatalog, roomAtPointer, type RoomBounds, type RoomCatalog } from './rooms';
import { SpatialNavigator, WALK_TRANSITION_MS, type SpatialView } from './spatialNavigation';
import { OBJECT_LAYERS, cutPaintingIcon, drawMiniMap, drawPaletteIcon, drawTreeIcon } from './miniMap';

export type MapManifest = {
	mapUrl: string;
	backgroundColor: string;
	width: number;
	height: number;
	tileWidth: number;
	tileHeight: number;
	tilesets: {
		name: string;
		imageUrl: string;
	}[];
};

type TiledText = {
	text?: string;
	pixelsize?: number;
	bold?: boolean;
	color?: string;
	fontfamily?: string;
	halign?: 'left' | 'center' | 'right';
	valign?: 'top' | 'center' | 'bottom';
	wrap?: boolean;
};

type TiledObject = {
	visible?: boolean;
	rotation?: number;
	x: number;
	y: number;
	width: number;
	height: number;
	text?: TiledText;
};

type TiledLayer = {
	type: string;
	visible?: boolean;
	color?: string;
	objects?: TiledObject[];
};

type TiledMap = {
	layers?: TiledLayer[];
};

export type CameraAvailability = {
	canZoomIn: boolean;
	canZoomOut: boolean;
};

type MapHooks = {
	onReady: () => void;
	onError: (detail: string) => void;
	onCameraChange: (availability: CameraAvailability) => void;
	onSpatialChange: (view: SpatialView) => void;
	onCover: (apply: () => void) => void;
	onDestination?: () => void;
	/** The touch joystick to draw, or `null` when no finger holds it. */
	onJoystick?: (view: JoystickView | null) => void;
	onCoffeeChange?: (state: StationState) => void;
	onComputerChange?: (state: StationState) => void;
	onTvChange?: (state: StationState) => void;
	onEaselChange?: (state: StationState) => void;
	onBenchChange?: (state: StationState) => void;
	onCabinetChange?: (state: StationState) => void;
	onBeatsChange?: (state: StationState) => void;
	onEmbroideryChange?: (state: StationState) => void;
	onLightChange?: (state: StationState) => void;
	onPrinterChange?: (state: StationState) => void;
	onNoticeBoardChange?: (state: StationState) => void;
	onMarbleChange?: (state: StationState) => void;
	onBalanceChange?: (state: StationState) => void;
	onIdeasChange?: (state: StationState) => void;
	onTutorialChange?: (state: StationState) => void;
	onTreeChange?: (state: TreeState) => void;
	onBirdsChange?: (state: StationState) => void;
	onFountainChange?: (state: StationState) => void;
	onFlowersChange?: (state: StationState) => void;
	/** The bubble jar: near it, and its archery game open (`busy`). */
	onBubblesChange?: (state: StationState) => void;
	/** The swing: near it, and the avatar riding it (`busy`). */
	onSwingChange?: (state: StationState) => void;
	/** The kite's reel: near it, and its game open (`busy`). */
	onKiteChange?: (state: StationState) => void;
	/** The telescope beside the laser room: near it, and its constellation game open (`busy`). */
	onTelescopeChange?: (state: StationState) => void;
	/** The Copa's fridge: near it, and its door open up close (`busy`). */
	onFridgeChange?: (state: StationState) => void;
	/** A room's programmable lamp, named after the room: near it, and its block editor open (`busy`). */
	onLampChange?: (state: StationState, lamp: string) => void;
	/** The swing went right over the top of its A. */
	onSwingLoop?: () => void;
	/** The day/night switch beside the entrance: near it, and whether it is night. */
	onSwitchChange?: (state: StationState, night: boolean) => void;
	/** The avatar walked into an indoor room; `all` is every indoor room's title. */
	onRoomVisit?: (room: string, all: readonly string[]) => void;
	onCatChange?: (state: StationState) => void;
	onDogChange?: (state: StationState) => void;
	/** The mannequin: near it (only while it has a knit top to give), and whether the avatar wears that top. */
	onMannequinChange?: (state: StationState, worn: boolean) => void;
	/**
	 * In front of a painting, a room's corner painting or one hung on the gallery wall: `near` offers “apreciar arte”,
	 * and `busy` shows it large. `art` is the painting near or shown, or null when none is.
	 */
	onPaintingChange?: (state: StationState, art: PaintingArt | null) => void;
};

export type { SpatialView, StationState };

/** Value of the `item` tile property that marks the laser room computer. */
const LASER_COMPUTER_ITEM = 'laser_computer';
/** Value of the `item` tile property that marks the Impressão 3D room computer (its monitor half; the desk is `desk_computer`). */
const PRINTER_COMPUTER_ITEM = 'printer_computer';
/** The coffee machine's drawing inside its counter tile, in tile pixels: only this part lightens when near. */
const COFFEE_MACHINE_REGION = { x: 3, y: 1, width: 22, height: 20 };
/**
 * The whole easel drawing over its two tiles, in tile pixels: its legs and frame lighten when near, since the
 * canvas itself is covered in white on the map.
 */
const EASEL_REGION = { x: 2, y: 4, width: 28, height: 58 };
/** The TV body inside its two tiles, in tile pixels: only this part lightens when near. */
const TV_REGION = { x: 8, y: 4, width: 48, height: 28 };
/** Value of the `item` tile property of the electronics bench in the Eletrônica room (4 × 2 tiles). */
const ELECTRONICS_BENCH_ITEM = 'electronics_bench';
const ELECTRONICS_BENCH_TILES = { columns: 4, rows: 2 };
/** Value of the `item` tile property of the module cabinet in the Eletrônica room (2 × 2 tiles, against the north wall). */
const MODULE_CABINET_ITEM = 'module_cabinet';
const MODULE_CABINET_TILES = { columns: 2, rows: 2 };
/** Value of the `item` tile property of the beat synthesizer in the Criatividade room (2 × 1 tiles, facing up). */
const BEAT_SYNTH_ITEM = 'beat_synth';
/** The cardboard box in the Papelão room that the house cat gets into. */
const CAT_BOX_ITEM = 'cat_box';
const BEAT_SYNTH_TILES = { columns: 2, rows: 1 };
/** Value of the `item` tile property of the idea table in the middle of the Criatividade room (2 × 2 tiles, free-standing). */
const IDEA_TABLE_ITEM = 'idea_table';
const IDEA_TABLE_TILES = { columns: 2, rows: 2 };
/** In pixels from the idea table's top, the line of its front edge: an avatar whose feet are above it walks behind it. */
const IDEA_TABLE_BASE = 52;
/** The table's drawing within its 2 × 2 tiles, in pixels: the station counts from it, not from the tiles' empty top. */
const IDEA_TABLE_BODY = { x: 2, y: 30, width: 60, height: 31 };
/** The idea generator answers within one tile of the table's drawing, on every side. */
const IDEA_TABLE_REACH = 32;
/** Value of the `item` tile property of the sewing bench in the Criatividade room (2 × 1 tiles, against the east wall). */
const SEWING_BENCH_ITEM = 'sewing_bench';
const SEWING_BENCH_TILES = { columns: 2, rows: 1 };
/** Value of the `item` tile property of the light table in the Criatividade room's bottom-right corner (2 × 2 tiles). */
const LIGHT_TABLE_ITEM = 'light_table';
const LIGHT_TABLE_TILES = { columns: 2, rows: 2 };
/** In pixels from the light table's top, the line of its tabletop's front: an avatar whose feet are above it walks behind it. */
const LIGHT_TABLE_BASE = 43;
/** The light table's dark panel, in pixels from its top-left: the game draws the wall's light there. */
const LIGHT_PANEL = { x: 10, y: 8, width: 44, height: 23 };
/** Value of the `item` tile property of the mannequin left of the sewing bench (its top tile; it stands two tiles tall). */
const MANNEQUIN_ITEM = 'mannequin';
/** In pixels from the mannequin's top, the line of its base: an avatar whose feet are above it walks behind it. */
const MANNEQUIN_BASE = 58;
/**
 * Beside and above the sewing bench, how far (world px) the feet still reach it: closer than other furniture, so
 * standing between it and the easel does not light both.
 */
const SEWING_BENCH_REACH = 12;
/** In pixels from the sewing bench's top, the line of its tabletop's front: an avatar whose feet are above it walks behind the bench. */
const SEWING_BENCH_BASE = 24;
/**
 * Value of the `item` tile property of the round table with four stools in the Sala / Cozinha (4 × 4 tiles). Its first
 * tile is the top stool's left half, one column in from the group's left edge.
 */
/** Not `round_table`: the tileset's older, unplaced table tiles (45, 46, 61, 62) already carry that name. */
const ROUND_TABLE_ITEM = 'table_with_stools';
const ROUND_TABLE_TILES = { columns: 4, rows: 4, firstColumn: 1 };
/** In pixels from the group's top, just below the table's front edge: an avatar whose feet are above it walks behind the group. */
const ROUND_TABLE_BASE = 90;
/**
 * The group cut into upright strips, each sorted against the avatar on its own line: x and width in pixels from the
 * group's left, and the line in pixels from its top where an avatar whose feet are above it goes behind the strip. The
 * side stools (69, inside their collisions) and the table's left and right ends (80, its rounded front edge there) are
 * nearer the wall than the middle, with the front stool (`ROUND_TABLE_BASE`). One line for all made an avatar standing
 * in front of a side stool, or of the table's end, show behind it.
 */
/**
 * The table's station rect, in pixels from the group's top left: the box of the table's and stools' collisions
 * (`obstacle_020`–`024`), down to the table's front edge, so the avatar answers only right beside them: within
 * `ROUND_TABLE_REACH` above and beside it, and up to the front stool's foot below (the reach below a rect is 48 px).
 */
const ROUND_TABLE_BODY = { x: 18, y: 30, width: 92, height: 62 };
const ROUND_TABLE_REACH = 16;
/** The back stool's top edge, in pixels from the group's top: the marker floats just above it. */
const ROUND_TABLE_TOP = 25;
/**
 * Where the balance game's pieces stand on the tabletop (`drawBalanceShapes`), in pixels from the group's top left.
 * When near, the whole table and its stools lighten, the pieces with them.
 */
const ROUND_TABLE_SHAPES = { x: 55, y: 45, ...BALANCE_SHAPES_SIZE };
/** The strip whose depth the pieces follow: the middle one, in front of the front stool. */
const ROUND_TABLE_MIDDLE_STRIP = 2;
const BALANCE_SHAPES_TEXTURE = 'balance-shapes';
const BALANCE_SHAPES_LIT_TEXTURE = 'balance-shapes-lit';
const ROUND_TABLE_STRIPS = [
	{ x: 0, width: 32, base: 69 },
	{ x: 32, width: 12, base: 80 },
	{ x: 44, width: 40, base: ROUND_TABLE_BASE },
	{ x: 84, width: 12, base: 80 },
	{ x: 96, width: 32, base: 69 },
];
/** Value of the `item` tile property of the cork board in the Sala / Cozinha (3 × 3 tiles, standing by the west wall). */
const NOTICE_BOARD_ITEM = 'notice_board';
/** The board and its legs inside its 3 × 3 tiles: the station's rect. */
const NOTICE_BOARD_BODY = { x: 10, y: 8, width: 58, height: 70 };
/** In pixels from the board's top tile row, the line of its feet: an avatar whose feet are above it walks behind the board. */
const NOTICE_BOARD_BASE = 60;
/** Value of the `item` tile property of the marble run pegboard in the Sala / Cozinha, under the cork board (3 × 3 tiles). */
const MARBLE_PEGBOARD_ITEM = 'marble_pegboard';
/**
 * The pegboard's holes on the map: the builder's hole spacing is 4 map px here, from this point of its tiles (the
 * spacing before the first hole included), so the run built there is drawn here to scale.
 */
const PEGBOARD_ORIGIN = { x: 18, y: 6 };
/**
 * In pixels from the pegboard's top tile row, a line inside its collision, which holds only the lower half (from 48 px
 * down): an avatar whose feet are above it walks behind the board, through its upper half.
 */
const PEGBOARD_BASE = 60;
const PEGBOARD_SPACING = 4;
/**
 * After this long with nothing moving (the avatar, the camera, a laser cut or a 3D print), the map draws at
 * `IDLE_FPS` instead of every display frame; anything moving brings the full rate back at once. The cat, the birds and
 * the glows still animate, a little less smoothly.
 */
const IDLE_AFTER_MS = 600;
const IDLE_FPS = 30;
/** Value of the `item` tile property of the tutorial totem left of the entrance (its top tile; it stands two tiles tall). */
const TUTORIAL_TOTEM_ITEM = 'tutorial_totem';
/** In pixels from the totem's top, the line of its base: an avatar whose feet are above it walks behind the totem. */
const TUTORIAL_TOTEM_BASE = 56;
/** The desk half drawn to the right of the laser computer's monitor half. */
const LASER_DESK_ITEM = 'desk_computer';

/** A place on the "mapa" window: an indoor room, or the garden when `room` is null. */
export type MiniMapPlace = {
	room: string | null;
	title: string;
	/** In map pixels. */
	bounds: RoomBounds;
	/** The place's symbol (its corner painting's drawing, or a drawn one), or null when it has none. */
	icon: HTMLCanvasElement | null;
};

/** The map without its objects (floors, walls, doors, grass), at one map pixel per canvas pixel, and the places on it. */
export type MiniMapView = {
	image: HTMLCanvasElement;
	places: MiniMapPlace[];
};

/** Which corner painting stands for which room on the "mapa" window, by its tiles' `item`. */
const ROOM_PAINTINGS = [
	'cardboard_painting',
	'printer_painting',
	'laser_painting',
	'led_painting',
	'coffee_painting',
	'bookshelf_painting',
	'chalkboard_painting',
];
/** The room with no corner painting whose symbol the game draws: a watercolour palette. */
const PALETTE_ROOM = 'criatividade';

/**
 * A painting to show large. `image` is a PNG data URL: with `framed`, the whole frame at one pixel per map pixel (a
 * room's corner painting, cut from the map); otherwise only the painted canvas (a gallery painting), framed when shown.
 * `name` is the downloaded file's name, without `.png`.
 */
export type PaintingArt = { image: string; framed: boolean; name: string };

/** The file a corner painting downloads as, without `.png`, by its tiles' `item`. */
const PAINTING_FILES: Record<string, string> = {
	cardboard_painting: 'quadro-papelao',
	printer_painting: 'quadro-impressora-3d',
	laser_painting: 'quadro-laser',
	led_painting: 'quadro-led',
	coffee_painting: 'quadro-cafe',
	bookshelf_painting: 'quadro-livros',
	chalkboard_painting: 'quadro-lousa',
};

/** A room's corner painting: where its frame sits in its 2 × 2 tiles, the same frame as the gallery's. */
const CORNER_FRAME = { x: 19, y: 6 };

/** A painting the avatar can stand in front of, with how to light it and what it shows. */
type Artwork = { station: Station; art: () => PaintingArt | null };

export type MakerspaceSession = {
	zoomIn: () => void;
	zoomOut: () => void;
	fitMap: () => void;
	/** Indoor rooms in map order, with their titles. */
	listRooms: () => { room: string; title: string }[];
	/** Shows a room directly, with the avatar at its spawn, as a click on the room in the overview does. */
	goToRoom: (room: string) => void;
	/** Puts the avatar in the garden, at the visit's starting point, and shows the overview. */
	goToGarden: () => void;
	/** The picture and places for the "mapa" window, drawn once on first call; null until the map has loaded. */
	miniMap: () => MiniMapView | null;
	getAvatarPose: () => AvatarPose | null;
	drinkCoffee: () => void;
	/** Plays a cut on the laser cutter: the beam traces the lines, the exhaust fan turns and smoke comes out. */
	cutLaser: (cut: LaserCut) => void;
	/** Plays a print on the 3D printer: the head goes back and forth and the pieces grow behind the glass, layer by layer. */
	print3d: (job: PrintJob) => void;
	useComputer: () => void;
	/** Ends a computer session started by `onComputerChange` reporting `busy`, and lets the avatar walk again. */
	closeComputer: () => void;
	/** At the TV sofa: sits the avatar down and reports `busy` through `onTvChange`. */
	useTv: () => void;
	/** Ends a TV session: the avatar stands up below the sofa and can walk again. */
	closeTv: () => void;
	/** At the easel: opens the painting editor, reported as `busy` through `onEaselChange`. */
	useEasel: () => void;
	/** Ends a painting session and lets the avatar walk again. */
	closeEasel: () => void;
	/** Shows the painting in progress on the easel; null shows a blank canvas. */
	paintEasel: (image: string | null) => void;
	/** At the electronics bench: opens the bench app, reported as `busy` through `onBenchChange`. */
	useBench: () => void;
	/** Ends a bench session and lets the avatar walk again. */
	closeBench: () => void;
	/** Walks the avatar to the electronics bench and opens it on arrival, as a tap on the bench does. */
	goToBench: () => void;
	/** At the module cabinet: opens the module cards, reported as `busy` through `onCabinetChange`. */
	useCabinet: () => void;
	/** Ends a module cards session and lets the avatar walk again. */
	closeCabinet: () => void;
	/** At the beat synthesizer: opens the beat maker, reported as `busy` through `onBeatsChange`. */
	useBeats: () => void;
	/** Ends a beat maker session and lets the avatar walk again. */
	closeBeats: () => void;
	/** At the sewing bench: opens the cross-stitch embroidery, reported as `busy` through `onEmbroideryChange`. */
	useEmbroidery: () => void;
	/** At the light table: opens the light wall, reported as `busy` through `onLightChange`. */
	useLight: () => void;
	/** Ends a light table session: the avatar can walk again, and the table's panel shows the wall as it was left. */
	closeLight: () => void;
	/** Ends an embroidery session and lets the avatar walk again. */
	closeEmbroidery: () => void;
	/** At the Impressão 3D room computer: opens the 3D printer's bed, reported as `busy` through `onPrinterChange`. */
	usePrinter: () => void;
	/** Ends a 3D printer session and lets the avatar walk again. */
	closePrinter: () => void;
	/** At the cork board: opens the notes, reported as `busy` through `onNoticeBoardChange`. */
	useNoticeBoard: () => void;
	/** Ends a notes session, shows the notes kept in the browser on the board and lets the avatar walk again. */
	closeNoticeBoard: () => void;
	/** At the marble pegboard: opens the marble run builder, reported as `busy` through `onMarbleChange`. */
	useMarble: () => void;
	/** Ends a marble run session and lets the avatar walk again. */
	closeMarble: () => void;
	/** At the idea table: opens the idea generator, reported as `busy` through `onIdeasChange`. */
	useIdeas: () => void;
	/** Ends an idea generator session and lets the avatar walk again. */
	closeIdeas: () => void;
	/** At the round table: opens the balance game, reported as `busy` through `onBalanceChange`. */
	useBalance: () => void;
	/** Ends a balance game session and lets the avatar walk again. */
	closeBalance: () => void;
	/** At the tutorial totem: opens the tutorial, reported as `busy` through `onTutorialChange`. */
	useTutorial: () => void;
	/** Ends the tutorial and lets the avatar walk again. */
	closeTutorial: () => void;
	/** Waters the garden tree, or eats one of its apples, when the avatar stands by it. */
	useTree: () => void;
	/** Throws seeds to the garden birds, when the avatar stands by them. */
	feedBirds: () => void;
	/** Tosses a coin into the garden fountain, when the avatar stands by it. */
	tossCoin: () => void;
	/** Smells the garden flower bed, when the avatar stands by it. */
	smellFlowers: () => void;
	/** Opens the bubble archery game, when the avatar stands by the bubble jar. */
	useBubbles: () => void;
	/** Ends a bubble archery session and lets the avatar walk again. */
	closeBubbles: () => void;
	/** Sits the avatar on the garden swing, or gets it down when it rides. */
	useSwing: () => void;
	/** Opens the kite game, when the avatar stands by the kite's reel. */
	useKite: () => void;
	/** Ends a kite game session and lets the avatar walk again. */
	closeKite: () => void;
	/** Opens the constellation game, when the avatar stands by the telescope. */
	useTelescope: () => void;
	/** Ends a constellation game session and lets the avatar walk again. */
	closeTelescope: () => void;
	/** Turns night on or off, when the avatar stands by the switch beside the entrance. */
	useSwitch: () => void;
	/** Opens the fridge's door, when the avatar stands by it. */
	useFridge: () => void;
	/** Closes the fridge's door and lets the avatar walk again. */
	closeFridge: () => void;
	/** Opens the lamp's block editor, when the avatar stands by the lamp. */
	useLamp: () => void;
	/** Closes the lamp's block editor: the avatar can walk again and the lamp runs its program. */
	closeLamp: () => void;
	/** Whether every lamp on the map has a program that does something (the badge “Programador”). */
	lampsProgrammed: () => boolean;
	/** Pets the house cat, when the avatar stands by it. */
	petCat: () => void;
	/** Throws the ball for the garden dog, when the avatar stands by it. */
	throwBall: () => void;
	/** Hangs a painting in a frame at one of the wall spots in the Criatividade room. */
	hangPainting: (slot: number, image: string) => void;
	/**
	 * Dresses the mannequin beside the sewing bench in a knit top from the embroidery (a PNG data URL); a top the
	 * avatar wore from it goes back and the avatar wears its own clothes again.
	 */
	dressMannequin: (image: string) => void;
	/** At the mannequin: the avatar puts on its knit top, or gives it back, reported through `onMannequinChange`. */
	useMannequin: () => void;
	/** In front of a painting: shows it large, reported as `busy` through `onPaintingChange`. */
	viewPainting: () => void;
	/** Puts the large painting away and lets the avatar walk again. */
	closePainting: () => void;
	/**
	 * A station's dialog covers the map, or no longer does: while covered the game loop sleeps, drawing nothing and
	 * running no update, and wakes where it left off.
	 */
	setCovered: (covered: boolean) => void;
	destroy: () => void;
};

/** Maximum manual zoom as a multiple of the fitted view, and of a room frame. */
const MAX_ZOOM_FACTOR = 4;
const BUTTON_ZOOM_FACTOR = 1.25;
const WHEEL_ZOOM_SENSITIVITY = 0.0015;
const DRAG_THRESHOLD = 4;
/** In world px, how far above the avatar's feet the zoom anchors: about the middle of its body. */
const AVATAR_BODY_RISE = 20;
/** In CSS px, how far the joystick's knob may move from where the finger first touched. */
export const JOYSTICK_REACH = 40;
/** In CSS px, how far the knob must move before the avatar walks. */
const JOYSTICK_DEAD_ZONE = 10;
/** A touch held still this long, in milliseconds, shows the joystick without a drag. */
const JOYSTICK_HOLD_MS = 250;
const FOLLOW_RESPONSE = 8;
/**
 * A phone-sized screen, by its shorter side in CSS pixels. There the garden and the rooms are seen closer
 * (`COMPACT_VIEW_HEIGHT`); a larger screen sees them at `GARDEN_VIEW_HEIGHT`. On both, a room is never framed whole:
 * the view keeps the garden's zoom, centred on the avatar, and follows it through the room.
 */
const COMPACT_SCREEN = 500;
/** On a phone-sized screen, a room view shows this many world pixels of height, about nine tiles. */
const COMPACT_VIEW_HEIGHT = 300;
/** On a larger screen, the garden view shows this many world pixels of height, about twelve tiles. */
const GARDEN_VIEW_HEIGHT = 400;
/** The visit opens on the whole house; the avatar's first step brings the view in to the garden view over this long. */
const INTRO_ZOOM_MS = 3000;
/** On a phone-sized screen the avatar sits two 32 px tiles below the centre (world pixels), so more of the map above it shows. */
const COMPACT_AVATAR_DROP = 64;
/**
 * In the fitted overview of a map taller than its overview rows, how close (world pixels) the avatar's feet may come
 * to the view's bottom edge before the view slides down after it into the garden below.
 */
const OVERVIEW_FOLLOW_EDGE = 32;

/** The map's `overview_rows` property: how many rows from the top the fitted overview frames. Absent: all of them. */
function readOverviewRows(data: unknown): number | null {
	const properties = (data as { properties?: unknown } | undefined)?.properties;

	if (!Array.isArray(properties)) {
		return null;
	}

	const property = properties.find(
		(candidate): candidate is { name: string; value: unknown } =>
			typeof candidate === 'object' && candidate !== null && (candidate as { name?: unknown }).name === 'overview_rows',
	);
	return typeof property?.value === 'number' && property.value > 0 ? property.value : null;
}

function compactScreen(): boolean {
	return Math.min(window.innerWidth, window.innerHeight) <= COMPACT_SCREEN;
}

type Gesture = 'idle' | 'drag' | 'pinch' | 'stick';

type HeldView = {
	zoom: number;
	fitted: boolean;
	centerX: number;
	centerY: number;
	roomFramed: boolean;
};

type CameraFrame = {
	zoom: number;
	centerX: number;
	centerY: number;
};

type CameraAnim = {
	key: string;
	from: CameraFrame;
	to: CameraFrame;
	started: number;
	duration: number;
	/** Recomputes the destination every frame, so the move ends on a target that is still moving, such as the walking avatar. */
	track?: () => CameraFrame;
};

/** The touch joystick, in CSS px on the screen: where the finger first touched, and the knob's offset from it. */
export type JoystickView = { x: number; y: number; knobX: number; knobY: number };

type PointerHooks = {
	onSelect: (x: number, y: number) => void;
	onHover: (x: number, y: number) => void;
	/** The touch joystick moved (`direction` is a unit vector, or zero inside the dead zone) or was released (`null`). */
	onStick: (view: JoystickView | null, direction: { x: number; y: number }) => void;
};

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function portraitViewport(): boolean {
	return window.matchMedia('(orientation: portrait)').matches;
}

const LABEL_STROKE = 2;
const LABEL_SHADOW = 3;
/** Label text is redrawn once the camera zoom drifts this far (as a fraction) from the zoom it was drawn at. */
const LABEL_REDRAW_DRIFT = 0.02;

function hexColor(value: string): number {
	return Number.parseInt(value.replace('#', ''), 16);
}

function origin(alignment: string | undefined, center: string): number {
	if (alignment === center) {
		return 0.5;
	}

	if (alignment === 'right' || alignment === 'bottom') {
		return 1;
	}

	return 0;
}

class MapCamera {
	private fitZoom = 1;
	private maxZoom = MAX_ZOOM_FACTOR;
	private gesture: Gesture = 'idle';
	private lastX = 0;
	private lastY = 0;
	private dragDistance = 0;
	private pinchDistance = 1;
	private canZoomIn = false;
	private canZoomOut = false;
	private listening = false;
	private heldView: HeldView | null = null;
	private followSuspended = false;
	private followHeld = false;
	private mode: 'overview' | 'room' = 'overview';
	private userAdjusted = false;
	private roomBounds: RoomBounds | null = null;
	private roomCeiling = 0;
	/** The room view keeps the garden's zoom and follows the avatar: set whenever a room is shown or walked into. */
	private roomFollows = false;
	private anim: CameraAnim | null = null;
	/** The visit opened on the whole house and the avatar has not walked yet: its first step starts `beginIntroZoom`. */
	private introPending = false;
	private pointerHooks: PointerHooks | null = null;
	private tapPointerId = -1;
	private multiTouch = false;
	/** Where the current touch first went down, while it may still become the joystick. */
	private touchStart: { x: number; y: number } | null = null;
	private holdTimer = 0;
	/** Where the avatar is, for the phone-sized room view; null until the avatar exists. */
	private target: (() => { x: number; y: number }) | null = null;

	constructor(
		private readonly scene: Phaser.Scene,
		private readonly worldWidth: number,
		private readonly worldHeight: number,
		private readonly onChange: (availability: CameraAvailability) => void,
		/**
		 * The height, from the top, that the fitted overview frames. The map may reach below it (more garden); the
		 * camera then scrolls there, following the avatar.
		 */
		private readonly overviewHeight: number = worldHeight,
	) {}

	start(): void {
		const parent = this.scene.game.canvas.parentElement;
		const brand = parent ? readTokenColor(parent, '--color-purple') : undefined;

		if (brand !== undefined) {
			this.scene.cameras.main.setBackgroundColor(brand);
		}

		this.scene.input.on('pointerdown', this.onPointerDown);
		this.scene.input.on('pointermove', this.onPointerMove);
		this.scene.input.on('pointerup', this.onPointerUp);
		this.scene.input.on('pointerupoutside', this.onPointerCancel);
		this.scene.input.on('gameout', this.onPointerCancel);
		this.scene.input.on('wheel', this.onWheel);
		this.scene.scale.on('resize', this.onResize);
		this.listening = true;
		this.fitMap();
	}

	stop(): void {
		if (!this.listening) {
			return;
		}

		this.listening = false;
		this.endStick();
		this.gesture = 'idle';
		this.heldView = null;
		this.followSuspended = false;
		this.anim = null;
		this.scene.game.canvas.style.cursor = '';
		this.scene.input.off('pointerdown', this.onPointerDown);
		this.scene.input.off('pointermove', this.onPointerMove);
		this.scene.input.off('pointerup', this.onPointerUp);
		this.scene.input.off('pointerupoutside', this.onPointerCancel);
		this.scene.input.off('gameout', this.onPointerCancel);
		this.scene.input.off('wheel', this.onWheel);
		this.scene.scale.off('resize', this.onResize);
	}

	setPointerHooks(hooks: PointerHooks): void {
		this.pointerHooks = hooks;
	}

	zoomIn(): void {
		this.noteAdjusted();
		this.zoomBy(BUTTON_ZOOM_FACTOR);
	}

	zoomOut(): void {
		this.noteAdjusted();
		this.zoomBy(1 / BUTTON_ZOOM_FACTOR);
	}

	fitMap(): void {
		this.anim = null;
		const camera = this.scene.cameras.main;
		this.updateLimits(camera.width, camera.height);

		if (camera.width < 1 || camera.height < 1) {
			return;
		}

		camera.setZoom(this.fitZoom);
		this.center();
		this.clampScroll();
		this.publish();
	}

	/** Gives the camera the avatar's position, which the phone-sized room view centres on. */
	setTarget(target: () => { x: number; y: number }): void {
		this.target = target;
	}

	holdFollow(): void {
		this.followHeld = true;
		this.followSuspended = true;
	}

	/**
	 * The avatar walked through a door into a room. A room is seen at the garden's zoom on every screen (a phone's
	 * is closer), never framed whole: the view keeps its zoom, with no camera move, and goes on following the avatar.
	 */
	walkToRoom(bounds: RoomBounds): void {
		this.introPending = false;
		this.mode = 'room';
		this.userAdjusted = false;
		this.followHeld = false;
		this.followSuspended = false;
		this.roomFollows = true;
		this.roomBounds = bounds;
		this.roomCeiling = this.composeRoomFrame().zoom;
		this.refreshMax();
		this.stopAnimExceptIntro();
	}

	/**
	 * The avatar walked out of a room into the garden: the room was seen at the garden's zoom (`roomFollows`), so the
	 * view stays as it is and goes on following, with no fade and no zoom move.
	 */
	walkToOverview(): void {
		if (!compactScreen() && !this.roomFollows) {
			this.showGarden();
			return;
		}

		this.roomFollows = false;
		this.mode = 'overview';
		this.userAdjusted = false;
		this.followHeld = false;
		this.roomBounds = null;
		this.roomCeiling = 0;
		this.refreshMax();
		this.stopAnimExceptIntro();
		this.followSuspended = false;
	}

	/**
	 * Stops a camera move, but lets the opening move in from the whole house (`beginIntroZoom`) run to its end when the
	 * avatar walks through a door that keeps the garden's zoom: that move already ends on the garden view.
	 */
	private stopAnimExceptIntro(): void {
		if (this.anim?.key !== 'intro') {
			this.anim = null;
		}
	}

	/** The avatar is in the garden: a closer view around the avatar that follows it (`composeGardenFrame`). */
	showGarden(): void {
		this.introPending = false;
		this.roomFollows = false;
		this.mode = 'overview';
		this.userAdjusted = false;
		this.followHeld = false;
		this.roomBounds = null;
		this.roomCeiling = 0;
		this.refreshMax();
		this.anim = null;
		this.followSuspended = false;
		this.applyFrame(this.composeGardenFrame());
	}

	showRoom(bounds: RoomBounds): void {
		this.introPending = false;
		this.anim = null;
		this.mode = 'room';
		this.userAdjusted = false;
		this.followHeld = false;
		// The room is seen at the garden's zoom, around the avatar, and the view follows it from the start.
		this.followSuspended = false;
		this.roomFollows = true;
		this.roomBounds = bounds;
		const frame = this.composeRoomFrame();
		this.roomCeiling = frame.zoom;
		this.refreshMax();
		this.applyFrame(frame);
	}

	showOverview(): void {
		this.introPending = false;
		this.roomFollows = false;
		this.mode = 'overview';
		this.userAdjusted = false;
		this.followHeld = false;
		this.roomBounds = null;
		this.roomCeiling = 0;
		this.refreshMax();
		this.fitMap();
	}

	/** The visit opens on the whole house, the fitted overview, until the avatar's first step (`beginIntroZoom`). */
	showIntro(): void {
		this.showOverview();
		this.followSuspended = false;
		this.introPending = true;
	}

	/**
	 * The avatar's first step after `showIntro`: the view comes in slowly, over `INTRO_ZOOM_MS`, from the whole house
	 * to the garden view, keeping the walking avatar as its destination; the garden view's follow then takes over.
	 */
	beginIntroZoom(): void {
		if (!this.introPending) {
			return;
		}

		this.introPending = false;
		const duration = reducedMotion() ? 0 : INTRO_ZOOM_MS;
		const to = this.composeGardenFrame();

		if (duration === 0) {
			this.applyFrame(to);
			this.refreshMax();
			return;
		}

		this.anim = {
			key: 'intro',
			from: this.currentFrame(),
			to,
			started: performance.now(),
			duration,
			track: () => this.composeGardenFrame(),
		};
	}

	updateFrame(): void {
		const anim = this.anim;

		if (!anim) {
			return;
		}

		if (anim.track) {
			anim.to = anim.track();
		}

		const t = anim.duration <= 0 ? 1 : Math.min(1, (performance.now() - anim.started) / anim.duration);
		// Smootherstep: speed and acceleration both start and end at zero, so the move never jerks.
		const eased = t * t * t * (t * (t * 6 - 15) + 10);
		// Zoom moves on a log scale, so each moment of the move enlarges the view by the same ratio.
		const zoom = anim.from.zoom * Math.pow(anim.to.zoom / anim.from.zoom, eased);
		// The centre moves with the zoom so that one point of the map stays still on screen, as in a zoom about
		// that point: the view grows or shrinks around it instead of swinging sideways while it zooms. Without a
		// real change of zoom, the centre simply eases along.
		const zoomChanges = Math.abs(anim.to.zoom - anim.from.zoom) > anim.from.zoom * 0.01;
		const along = zoomChanges ? (1 / anim.from.zoom - 1 / zoom) / (1 / anim.from.zoom - 1 / anim.to.zoom) : eased;
		this.applyFrame({
			zoom,
			centerX: anim.from.centerX + (anim.to.centerX - anim.from.centerX) * along,
			centerY: anim.from.centerY + (anim.to.centerY - anim.from.centerY) * along,
		});

		if (t >= 1) {
			this.anim = null;
			this.refreshMax();
		}
	}

	resumeFollow(): void {
		const camera = this.scene.cameras.main;

		// A room seen at the garden's zoom (`roomFollows`, every room now) always follows again.
		if (this.mode === 'room' && !compactScreen() && !this.roomFollows && camera.zoomX <= this.roomCeiling * 1.05) {
			return;
		}

		this.followSuspended = false;
	}

	follow(worldX: number, worldY: number, delta: number): void {
		// The joystick walks the avatar, so the camera keeps following it; a pan or a pinch holds the view.
		if (this.followHeld || this.anim || portraitViewport() || (this.gesture !== 'idle' && this.gesture !== 'stick')) {
			return;
		}

		const camera = this.scene.cameras.main;

		if (this.mode === 'room') {
			const followsAvatar = compactScreen() || this.roomFollows;

			if (followsAvatar ? this.followSuspended : !this.userAdjusted || this.followSuspended || camera.zoomX <= this.roomCeiling * 1.05) {
				return;
			}
		} else if (this.followSuspended || camera.width < 1 || camera.height < 1) {
			return;
		} else if (this.isFitted(camera.zoomX)) {
			this.followBelowOverview(worldY, delta);
			return;
		}

		if (camera.width < 1 || camera.height < 1) {
			return;
		}

		const currentX = camera.scrollX + camera.width / 2;
		const currentY = camera.scrollY + camera.height / 2;
		worldY -= this.avatarDrop();
		const seconds = Math.min(Math.max(delta, 0), 100) / 1000;
		const blend = 1 - Math.exp(-FOLLOW_RESPONSE * seconds);
		camera.scrollX = currentX + (worldX - currentX) * blend - camera.width / 2;
		camera.scrollY = currentY + (worldY - currentY) * blend - camera.height / 2;
		this.clampScroll();
	}

	/**
	 * The fitted overview stays on the overview rows while the avatar is in them, and slides down only as far as
	 * needed to keep the avatar in sight when it walks into the garden below them; it comes back as the avatar returns.
	 */
	private followBelowOverview(worldY: number, delta: number): void {
		if (this.overviewHeight >= this.worldHeight) {
			return;
		}

		const camera = this.scene.cameras.main;
		const display = camera.height / camera.zoomY;
		const currentY = camera.scrollY + camera.height / 2;
		const targetY = Math.max(this.overviewHeight / 2, worldY + OVERVIEW_FOLLOW_EDGE - display / 2);
		const seconds = Math.min(Math.max(delta, 0), 100) / 1000;
		const blend = 1 - Math.exp(-FOLLOW_RESPONSE * seconds);
		camera.scrollY = currentY + (targetY - currentY) * blend - camera.height / 2;
		this.clampScroll();
	}

	private zoomBy(factor: number): void {
		this.anim = null;
		const camera = this.scene.cameras.main;
		const anchor = this.zoomAnchor(camera.width / 2, camera.height / 2);
		this.zoomAround(camera.zoomX * factor, anchor.x, anchor.y);
		// A zoom past a framed room's own view, or anywhere else, goes on following the avatar, even while it walks.
		this.resumeFollow();
	}

	/**
	 * Where every zoom (the + and − buttons, the wheel and the pinch) is anchored, in screen pixels: the avatar's body,
	 * so the avatar stays still on the screen while the map grows or shrinks around it. An avatar off the screen anchors
	 * at the nearest screen edge, so the zoom still heads its way; without an avatar, `fallbackX` and `fallbackY`.
	 */
	private zoomAnchor(fallbackX: number, fallbackY: number): { x: number; y: number } {
		const camera = this.scene.cameras.main;
		const avatar = this.target?.();

		if (!avatar || camera.width < 1 || camera.height < 1) {
			return { x: fallbackX, y: fallbackY };
		}

		const zoom = camera.zoomX || 1;
		const x = (avatar.x - camera.scrollX - camera.width / 2 + camera.width / (2 * zoom)) * zoom;
		const y = (avatar.y - AVATAR_BODY_RISE - camera.scrollY - camera.height / 2 + camera.height / (2 * zoom)) * zoom;
		return {
			x: Math.min(Math.max(x, 0), camera.width),
			y: Math.min(Math.max(y, 0), camera.height),
		};
	}

	private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
		const pointers = this.downPointers();

		if (pointers.length >= 2) {
			this.multiTouch = true;
			this.endStick();
			this.beginPinch(pointers[0], pointers[1]);
			return;
		}

		this.gesture = 'drag';
		this.lastX = pointer.x;
		this.lastY = pointer.y;
		this.dragDistance = 0;
		this.tapPointerId = pointer.id;

		// On a touch screen a drag, or a touch held still, is the walking joystick instead of a camera pan.
		if (pointer.wasTouch) {
			this.touchStart = { x: pointer.x, y: pointer.y };
			window.clearTimeout(this.holdTimer);
			this.holdTimer = window.setTimeout(() => {
				if (this.gesture === 'drag' && this.touchStart && this.downPointers().length === 1) {
					this.beginStick(pointer);
				}
			}, JOYSTICK_HOLD_MS);
		}
	};

	private readonly onPointerMove = (pointer: Phaser.Input.Pointer): void => {
		const pointers = this.downPointers();

		if (pointers.length >= 2) {
			this.multiTouch = true;

			if (this.gesture !== 'pinch') {
				this.endStick();
				this.beginPinch(pointers[0], pointers[1]);
				return;
			}

			this.updatePinch(pointers[0], pointers[1]);
			return;
		}

		if (this.gesture === 'stick') {
			const active = pointers[0];

			if (active) {
				this.moveStick(active);
			}

			return;
		}

		if (this.gesture !== 'drag') {
			this.hover(pointer);
			return;
		}

		const active = pointers[0];

		if (!active) {
			return;
		}

		const dx = active.x - this.lastX;
		const dy = active.y - this.lastY;
		this.dragDistance += Math.hypot(dx, dy);

		if (this.dragDistance < DRAG_THRESHOLD) {
			this.hover(active);
			return;
		}

		if (active.wasTouch) {
			this.beginStick(active);
			return;
		}

		this.anim = null;
		this.noteAdjusted();
		this.suspendFollow();
		this.panBy(dx, dy);
		this.lastX = active.x;
		this.lastY = active.y;
	};

	private readonly onPointerUp = (pointer: Phaser.Input.Pointer): void => {
		const select = this.consumeTap(pointer);
		this.endStick();
		this.settlePointers();

		if (select) {
			this.pointerHooks?.onSelect(select.x, select.y);
		}
	};

	private readonly onPointerCancel = (): void => {
		this.tapPointerId = -1;
		this.endStick();
		this.settlePointers();
		this.scene.game.canvas.style.cursor = '';
	};

	private readonly onWheel = (
		pointer: Phaser.Input.Pointer,
		_over: Phaser.GameObjects.GameObject[],
		deltaX: number,
		deltaY: number,
	): void => {
		const delta = deltaY === 0 ? deltaX : deltaY;

		if (delta === 0) {
			return;
		}

		// Like the + and − buttons, the wheel zooms about the avatar and the follow goes on: only a pan holds the view.
		this.anim = null;
		this.noteAdjusted();
		const anchor = this.zoomAnchor(pointer.x, pointer.y);
		this.zoomAround(this.scene.cameras.main.zoomX * Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY), anchor.x, anchor.y);
		this.resumeFollow();
	};

	private readonly onResize = (
		_gameSize: Phaser.Structs.Size,
		_baseSize: Phaser.Structs.Size,
		_displaySize: Phaser.Structs.Size,
		previousWidth: number,
		previousHeight: number,
	): void => {
		const camera = this.scene.cameras.main;

		if (portraitViewport()) {
			if (!this.heldView) {
				this.heldView = {
					zoom: camera.zoomX,
					fitted: this.mode === 'overview' && (this.isFitted(camera.zoomX) || previousWidth < 1 || previousHeight < 1),
					centerX: camera.scrollX + previousWidth / 2,
					centerY: camera.scrollY + previousHeight / 2,
					roomFramed: this.mode === 'room' && !this.userAdjusted,
				};
			}

			return;
		}

		if (this.heldView) {
			const held = this.heldView;
			this.heldView = null;
			this.updateLimits(camera.width, camera.height);

			if (held.roomFramed && this.mode === 'room' && this.roomBounds) {
				this.reframeRoom();
				return;
			}

			if (held.fitted) {
				this.fitMap();
				return;
			}

			camera.setZoom(this.clampZoom(held.zoom));
			camera.scrollX = held.centerX - camera.width / 2;
			camera.scrollY = held.centerY - camera.height / 2;
			this.clampScroll();
			this.publish();
			return;
		}

		this.updateLimits(camera.width, camera.height);

		if (this.anim) {
			const key = this.anim.key;
			this.anim.to = key === 'overview' ? this.composeOverviewFrame() : this.composeRoomFrame();

			if (key !== 'overview') {
				this.roomCeiling = this.anim.to.zoom;
				this.refreshMax();
			}

			return;
		}

		if (this.mode === 'room' && !this.userAdjusted && this.roomBounds) {
			this.reframeRoom();
			return;
		}

		const wasFitted = this.isFitted(camera.zoomX);
		const centerX = camera.scrollX + previousWidth / 2;
		const centerY = camera.scrollY + previousHeight / 2;

		if (wasFitted || previousWidth < 1 || previousHeight < 1) {
			this.fitMap();
			return;
		}

		const zoom = this.clampZoom(camera.zoomX);
		camera.setZoom(zoom);
		camera.scrollX = centerX - camera.width / 2;
		camera.scrollY = centerY - camera.height / 2;
		this.clampScroll();
		this.publish();
	};

	private reframeRoom(): void {
		if (!this.roomBounds) {
			return;
		}

		this.anim = null;
		this.userAdjusted = false;
		const frame = this.composeRoomFrame();
		this.roomCeiling = frame.zoom;
		this.refreshMax();
		this.applyFrame(frame);
	}

	private startAnim(key: string, frame: CameraFrame): void {
		if (this.anim?.key === key) {
			this.anim.to = frame;
			return;
		}

		const duration = reducedMotion() ? 0 : WALK_TRANSITION_MS;
		this.anim = {
			key,
			from: this.currentFrame(),
			to: frame,
			started: performance.now(),
			duration,
		};

		if (duration === 0) {
			this.applyFrame(frame);
			this.anim = null;
			this.refreshMax();
		}
	}

	private currentFrame(): CameraFrame {
		const camera = this.scene.cameras.main;
		return {
			zoom: camera.zoomX,
			centerX: camera.scrollX + camera.width / 2,
			centerY: camera.scrollY + camera.height / 2,
		};
	}

	private composeOverviewFrame(): CameraFrame {
		const camera = this.scene.cameras.main;
		this.updateLimits(camera.width, camera.height);
		return {
			zoom: this.fitZoom,
			centerX: this.worldWidth / 2,
			centerY: this.overviewHeight / 2,
		};
	}

	/**
	 * The garden view, centred on the avatar: on a phone-sized screen the same zoom as a phone-sized room, on a
	 * larger one `GARDEN_VIEW_HEIGHT` of the world in the screen's height.
	 */
	private composeGardenFrame(): CameraFrame {
		const camera = this.scene.cameras.main;
		this.updateLimits(camera.width, camera.height);
		const target = this.target?.() ?? { x: this.worldWidth / 2, y: this.worldHeight / 2 };
		const zoom = Math.max(this.fitZoom, camera.height / (compactScreen() ? COMPACT_VIEW_HEIGHT : GARDEN_VIEW_HEIGHT));
		return { zoom, centerX: target.x, centerY: target.y - this.avatarDrop() };
	}

	/** In world pixels, how far above the avatar the view is centred: on a phone-sized screen, `COMPACT_AVATAR_DROP`. */
	private avatarDrop(): number {
		return compactScreen() ? COMPACT_AVATAR_DROP : 0;
	}

	/** A room's view: the garden view around the avatar (`composeGardenFrame`), so entering a room never zooms. */
	private composeRoomFrame(): CameraFrame {
		return this.roomBounds ? this.composeGardenFrame() : this.composeOverviewFrame();
	}

	private applyFrame(frame: CameraFrame): void {
		const camera = this.scene.cameras.main;
		camera.setZoom(this.clampZoom(frame.zoom));
		camera.scrollX = frame.centerX - camera.width / 2;
		camera.scrollY = frame.centerY - camera.height / 2;
		this.clampScroll();
		this.publish();
	}

	private consumeTap(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
		const eligible =
			(pointer.button ?? 0) === 0 &&
			this.gesture === 'drag' &&
			this.dragDistance < DRAG_THRESHOLD &&
			!this.multiTouch &&
			pointer.id === this.tapPointerId;
		this.tapPointerId = -1;

		if (!eligible) {
			return null;
		}

		return this.screenToWorld(pointer.x, pointer.y);
	}

	private settlePointers(): void {
		const pointers = this.downPointers();

		if (pointers.length >= 2) {
			this.beginPinch(pointers[0], pointers[1]);
			return;
		}

		if (pointers.length === 1) {
			this.gesture = 'drag';
			this.lastX = pointers[0].x;
			this.lastY = pointers[0].y;
			this.dragDistance = DRAG_THRESHOLD;
			this.tapPointerId = -1;
			return;
		}

		this.gesture = 'idle';
		this.multiTouch = false;
	}

	/** The touch becomes the joystick, centred where it first went down; it is no longer a tap. */
	private beginStick(pointer: Phaser.Input.Pointer): void {
		window.clearTimeout(this.holdTimer);
		const start = this.touchStart ?? { x: pointer.x, y: pointer.y };
		this.touchStart = start;
		this.gesture = 'stick';
		this.tapPointerId = -1;
		this.scene.game.canvas.style.cursor = '';
		this.moveStick(pointer);
	}

	private moveStick(pointer: Phaser.Input.Pointer): void {
		const start = this.touchStart;

		if (!start) {
			return;
		}

		const dx = pointer.x - start.x;
		const dy = pointer.y - start.y;
		const length = Math.hypot(dx, dy);
		const reach = Math.min(length, JOYSTICK_REACH);
		const knobX = length > 0 ? (dx / length) * reach : 0;
		const knobY = length > 0 ? (dy / length) * reach : 0;
		const direction = length >= JOYSTICK_DEAD_ZONE ? { x: dx / length, y: dy / length } : { x: 0, y: 0 };
		this.pointerHooks?.onStick({ x: start.x, y: start.y, knobX, knobY }, direction);
	}

	private endStick(): void {
		window.clearTimeout(this.holdTimer);
		this.touchStart = null;

		if (this.gesture === 'stick') {
			this.gesture = 'idle';
			this.pointerHooks?.onStick(null, { x: 0, y: 0 });
		}
	}

	private hover(pointer: Phaser.Input.Pointer): void {
		if (!this.pointerHooks) {
			return;
		}

		const world = this.screenToWorld(pointer.x, pointer.y);
		this.pointerHooks.onHover(world.x, world.y);
	}

	private screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
		const camera = this.scene.cameras.main;
		const zoom = camera.zoomX || 1;
		return {
			x: camera.scrollX + camera.width / 2 - camera.width / (2 * zoom) + screenX / zoom,
			y: camera.scrollY + camera.height / 2 - camera.height / (2 * zoom) + screenY / zoom,
		};
	}

	private noteAdjusted(): void {
		if (this.mode === 'room') {
			this.userAdjusted = true;
		}
	}

	private isFitted(zoom: number): boolean {
		return Math.abs(zoom - this.fitZoom) <= this.fitZoom * 0.01;
	}

	private suspendFollow(): void {
		this.followSuspended = true;
	}

	private beginPinch(first: Phaser.Input.Pointer, second: Phaser.Input.Pointer): void {
		this.anim = null;
		this.noteAdjusted();
		this.suspendFollow();
		this.gesture = 'pinch';
		this.pinchDistance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
	}

	private updatePinch(first: Phaser.Input.Pointer, second: Phaser.Input.Pointer): void {
		const distance = Math.hypot(first.x - second.x, first.y - second.y);
		const midX = (first.x + second.x) / 2;
		const midY = (first.y + second.y) / 2;

		if (distance < 1) {
			return;
		}

		// The pinch zooms toward the avatar, which stays where it is on the screen; the fingers do not pan the view.
		const anchor = this.zoomAnchor(midX, midY);
		this.zoomAround(this.scene.cameras.main.zoomX * (distance / this.pinchDistance), anchor.x, anchor.y);
		this.pinchDistance = distance;
	}

	private panBy(screenX: number, screenY: number): void {
		const camera = this.scene.cameras.main;
		camera.scrollX -= screenX / camera.zoomX;
		camera.scrollY -= screenY / camera.zoomY;
		this.clampScroll();
	}

	private zoomAround(nextZoom: number, screenX: number, screenY: number): void {
		const camera = this.scene.cameras.main;
		const previous = camera.zoomX;
		const zoom = this.clampZoom(nextZoom);

		if (camera.width < 1 || camera.height < 1 || Math.abs(zoom - previous) < 0.000001) {
			this.publish();
			return;
		}

		const worldX =
			camera.scrollX + camera.width / 2 - camera.width / (2 * previous) + screenX / previous;
		const worldY =
			camera.scrollY + camera.height / 2 - camera.height / (2 * previous) + screenY / previous;

		camera.setZoom(zoom);
		camera.scrollX = worldX - camera.width / 2 + camera.width / (2 * zoom) - screenX / zoom;
		camera.scrollY = worldY - camera.height / 2 + camera.height / (2 * zoom) - screenY / zoom;
		this.clampScroll();
		this.publish();
	}

	private center(): void {
		const camera = this.scene.cameras.main;
		camera.scrollX = this.worldWidth / 2 - camera.width / 2;
		camera.scrollY = this.overviewHeight / 2 - camera.height / 2;
	}

	private clampScroll(): void {
		const camera = this.scene.cameras.main;
		camera.scrollX = this.clampAxis(camera.scrollX, camera.width, this.worldWidth, camera.zoomX);
		camera.scrollY = this.clampAxis(camera.scrollY, camera.height, this.worldHeight, camera.zoomY);
	}

	private clampAxis(scroll: number, viewport: number, world: number, zoom: number): number {
		const display = viewport / zoom;
		const min = display / 2 - viewport / 2;
		const max = world - viewport / 2 - display / 2;

		if (min >= max) {
			return world / 2 - viewport / 2;
		}

		return Math.min(max, Math.max(min, scroll));
	}

	private clampZoom(value: number): number {
		const cap = Math.max(this.maxZoom, this.anim?.from.zoom ?? 0, this.anim?.to.zoom ?? 0);

		if (!Number.isFinite(value)) {
			return this.fitZoom;
		}

		return Math.min(cap, Math.max(this.fitZoom, value));
	}

	private updateLimits(width: number, height: number): void {
		if (width < 1 || height < 1 || this.worldWidth < 1 || this.worldHeight < 1) {
			this.fitZoom = 1;
			this.maxZoom = MAX_ZOOM_FACTOR;
			return;
		}

		this.fitZoom = Math.min(width / this.worldWidth, height / this.overviewHeight);
		this.refreshMax();
	}

	private refreshMax(): void {
		const overview = this.fitZoom * MAX_ZOOM_FACTOR;
		const roomCap = this.mode === 'room' ? this.roomCeiling * MAX_ZOOM_FACTOR : 0;
		this.maxZoom = Math.max(overview, roomCap);
	}

	private downPointers(): Phaser.Input.Pointer[] {
		return this.scene.input.manager.pointers.filter((pointer) => pointer.isDown);
	}

	private publish(): void {
		const camera = this.scene.cameras.main;
		const canZoomIn = camera.zoomX < this.maxZoom - this.fitZoom * 0.01;
		const canZoomOut = camera.zoomX > this.fitZoom + this.fitZoom * 0.01;

		if (canZoomIn === this.canZoomIn && canZoomOut === this.canZoomOut) {
			return;
		}

		this.canZoomIn = canZoomIn;
		this.canZoomOut = canZoomOut;
		this.onChange({ canZoomIn, canZoomOut });
	}
}

class MakerspaceScene extends Phaser.Scene {
	private failed = false;
	private cameraControl: MapCamera | undefined;
	/** What the last frame showed, to tell whether anything moved (`throttleWhenIdle`). */
	private lastView = { x: 0, y: 0, zoom: 0, avatarX: 0, avatarY: 0 };
	private stillSince = 0;
	private idle = false;
	/** Hidden images that make the renderer build its shaders at load (`warmShaders`), and the next count to show. */
	private warmers: Phaser.GameObjects.Image[] = [];
	private warmCount = 0;
	private avatar: AvatarPresence | undefined;
	private spatial: SpatialNavigator | undefined;
	/** The loaded map, its rooms and its parsed JSON, kept for the "mapa" window. */
	private tilemap: Phaser.Tilemaps.Tilemap | undefined;
	private catalog: RoomCatalog | undefined;
	private mapData: unknown;
	private miniMapView: MiniMapView | null = null;
	private coffee: CoffeeStation | undefined;
	private computer: Station | undefined;
	private tv: TvStation | undefined;
	private easel: EaselStation | undefined;
	/** The gallery's frames, then the rooms' corner paintings; their states combine into one `onPaintingChange` report. */
	private artworks: Artwork[] = [];
	/** The corner paintings' stations, which answer only where no furniture does. */
	private cornerPaintings: Station[] = [];
	private paintingStates = new Map<Station, StationState>();
	private paintingReport = '';
	private bench: Station | undefined;
	private cabinet: Station | undefined;
	private beats: Station | undefined;
	private sewing: Station | undefined;
	private printer: Station | undefined;
	/** The mannequin's top tile, and the knit top it wears, drawn by the game over the tile art. */
	private mannequin: StationRect | null = null;
	private garment: Phaser.GameObjects.Image | null = null;
	private garmentDepth = 0;
	private garmentTextures = 0;
	private sewingSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	/** The table and its stools as upright strips of one texture (`ROUND_TABLE_STRIPS`), each sorted on its own line. */
	private tableSort: { image: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | undefined; left: number; right: number; baseY: number }[] = [];
	private tableDepths = { front: 0, back: 0 };
	/** The round table: near it, the balance game opens. Its glow is cut into the table's strips, each sorted with its own. */
	private table: Station | undefined;
	/** The idea table in the Criatividade room, drawn as an image sorted against the avatar. */
	private ideas: Station | undefined;
	private ideasSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	/** The balance game's pieces on the tabletop, lightened while the table answers. */
	private tableShapes: Phaser.GameObjects.Image | undefined;
	private noticeBoard: Station | undefined;
	/** The marble run pegboard: near it, the marble run builder opens. */
	private pegboard: Station | undefined;
	/** The marble run kept in the browser, drawn over the pegboard, and where its holes start. */
	private pegboardRun: { graphics: Phaser.GameObjects.Graphics; x: number; y: number } | undefined;
	/** The pegboard's image, glow and the run drawn over it, sorted together against the avatar. */
	private pegboardSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; run: Phaser.GameObjects.Graphics; baseY: number; front: number; back: number } | undefined;
	/** The cork board's image, glow and the post-its drawn over it, sorted together against the avatar. */
	private boardSort:
		| { image: Phaser.GameObjects.Image; glow: StationHighlight; notes: Phaser.GameObjects.Graphics; cork: { x: number; y: number }; baseY: number; front: number; back: number }
		| undefined;
	private mannequinSort:
		| { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number }
		| undefined;
	/** The light table: a station that opens the light wall, sorted against the avatar, its panel showing the wall. */
	private lightTable: Station | undefined;
	private lightSort:
		| { image: Phaser.GameObjects.Image; glow: StationHighlight; panel: Phaser.GameObjects.Image; baseY: number; front: number; back: number }
		| undefined;
	/** The mannequin as a station: near it, the avatar puts on its knit top or gives it back. */
	private mannequinStation: Station | undefined;
	private mannequinState: StationState = { near: false, busy: false };
	/** The knit top dressed on the mannequin (a PNG data URL), whether it hangs there or the avatar wears it. */
	private mannequinGarment: string | null = null;
	/** The avatar wears the mannequin's knit top, so the mannequin stands bare. */
	private shirtWorn = false;
	private tutorial: Station | undefined;
	/** The totem drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private totemSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	private tree: TreeStation | undefined;
	/** The tree's lower part drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private treeSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	private birds: GardenBirds | undefined;
	private birdsGlow: StationHighlight | undefined;
	private fountain: GardenFountain | undefined;
	private flowers: GardenFlowers | undefined;
	private bubbles: GardenBubbles | undefined;
	private swing: GardenSwing | undefined;
	private kite: GardenKite | undefined;
	/** The kite's reel drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private kiteSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	private telescope: GardenTelescope | undefined;
	/** The Copa's fridge, whose top rises past the wall: drawn as one image, in front of the avatar or behind it. */
	private fridgeSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	private fridge: FridgeStation | undefined;
	/** The rooms' programmable lamps, each with its two looks sorted against the avatar by its foot. */
	private readonly lamps: ProgrammableLamp[] = [];
	private readonly lampSorts: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number }[] = [];
	/** Whether it was night last frame, so the lamp runs its program when day or night comes. */
	private wasNight = false;
	private night: NightTime | undefined;
	private daySwitch: DayNightSwitch | undefined;
	/** The telescope drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private telescopeSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	/** The swing set drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private swingSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	/** The bubble jar drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private bubblesSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	/** The fountain drawn as one image, in front of the avatar or behind it by where the avatar stands. */
	private fountainSort: { image: Phaser.GameObjects.Image; glow: StationHighlight; baseY: number; front: number; back: number } | undefined;
	private cat: HouseCat | undefined;
	private catGlow: StationHighlight | undefined;
	private dog: GardenDog | undefined;
	private dogGlow: StationHighlight | undefined;
	private laser: LaserCutter | null = null;
	private printer3d: Printer3d | null = null;
	private highlights: StationHighlight[] = [];
	private labels: Phaser.GameObjects.Text[] = [];
	private labelResolution = 1;

	constructor(
		private readonly manifest: MapManifest,
		private readonly participant: ParticipantAvatar,
		private readonly hooks: MapHooks,
		private readonly registerCamera: (camera: MapCamera) => void,
		private readonly registerAvatar: (avatar: AvatarPresence) => void,
		private readonly registerSpatial: (spatial: SpatialNavigator) => void,
		private readonly registerCoffee: (coffee: CoffeeStation) => void,
		private readonly registerComputer: (computer: Station) => void,
	) {
		super('makerspace');
	}

	preload(): void {
		this.load.tilemapTiledJSON('makerspace', this.manifest.mapUrl);

		for (const tileset of this.manifest.tilesets) {
			this.load.image(tileset.name, tileset.imageUrl);
		}

		this.load.on('loaderror', (file: { key: string }) => {
			this.fail(`Could not load map asset "${file.key}".`);
		});
	}

	create(): void {
		if (this.failed) {
			return;
		}

		try {
			const map = this.make.tilemap({ key: 'makerspace' });
			const worldWidth = map.width * map.tileWidth;
			const worldHeight = map.height * map.tileHeight;
			// The paper stops one tile inside the map's edge: at a fractional zoom a hairline can open between the map's
			// edge tiles and the grass around it, and there the grass below shows instead of a light line of paper.
			const paper = this.add.rectangle(
				worldWidth / 2,
				worldHeight / 2,
				Math.max(0, worldWidth - map.tileWidth * 2),
				Math.max(0, worldHeight - map.tileHeight * 2),
				hexColor(this.manifest.backgroundColor),
			);
			paper.setDepth(-10);

			const tilesets = this.manifest.tilesets.map((entry) => {
				const tileset = map.addTilesetImage(entry.name, entry.name);

				if (!tileset) {
					throw new Error(`Tileset "${entry.name}" did not match a loaded image.`);
				}

				return tileset;
			});

			let depth = 0;
			let avatarDepth = 0;
			let foregroundFound = false;

			for (const name of map.getTileLayerNames()) {
				const layer = map.getLayer(name);

				if (!layer || layer.visible === false) {
					continue;
				}

				const created = map.createLayer(name, tilesets);

				if (!created) {
					throw new Error(`Could not create tile layer "${name}".`);
				}

				created.setDepth(depth);

				if (name === 'Foreground') {
					avatarDepth = depth - 0.5;
					foregroundFound = true;
				}

				depth += 1;
			}

			if (!foregroundFound) {
				avatarDepth = depth;
			}

			this.drawSurroundings(map, worldWidth, worldHeight);

			const mapData = (this.cache.tilemap.get('makerspace') as { data?: unknown } | undefined)?.data;
			// The cut effects sit on the laser cutter's tiles, under the avatar.
			this.laser = LaserCutter.create(this, map, mapData, avatarDepth - 0.25);
			this.printer3d = Printer3d.create(this, mapData, avatarDepth - 0.25);
			this.drawSignage();
			const overviewRows = readOverviewRows(mapData);
			this.cameraControl = new MapCamera(
				this,
				worldWidth,
				worldHeight,
				this.hooks.onCameraChange,
				overviewRows ? Math.min(worldHeight, overviewRows * map.tileHeight) : worldHeight,
			);
			this.registerCamera(this.cameraControl);
			this.cameraControl.start();
			const collisions = readCollisions(mapData);
			const navigation = createNavigationGrid(collisions.rects, worldWidth, worldHeight);
			this.avatar = new AvatarPresence(
				this,
				this.participant,
				mapData,
				worldWidth,
				worldHeight,
				avatarDepth,
				this.cameraControl,
				navigation,
			);
			const presence = this.avatar;
			this.cameraControl.setTarget(() => presence.pose());
			this.avatar.setRouteStarted(() => {
				this.hooks.onDestination?.();
			});
			this.registerAvatar(this.avatar);
			const catalog = this.mountRooms(mapData, worldWidth, worldHeight);
			this.tilemap = map;
			this.catalog = catalog;
			this.mapData = mapData;
			const coffeeMachine = findCoffeeMachine(mapData);

			// Interactive items lighten and show a marker while the avatar is close enough to use them.
			const highlightDepth = avatarDepth - 0.3;
			this.highlights = [];

			if (coffeeMachine) {
				const glow = new StationHighlight(this, map, coffeeMachine, highlightDepth, 'coffee', COFFEE_MACHINE_REGION);
				this.highlights.push(glow);
				this.coffee = new CoffeeStation(
					this,
					coffeeMachine,
					this.avatar,
					(state) => {
						glow.setActive(state.near && !state.busy);
						this.hooks.onCoffeeChange?.(state);
					},
				);
				this.registerCoffee(this.coffee);
			}

			const laserComputer = findItemTile(mapData, LASER_COMPUTER_ITEM);

			if (laserComputer) {
				const avatar = this.avatar;
				// The whole desk, monitor and paper halves, is the station, and it stands free: any side reaches it.
				const desk = widenOverItems(mapData, laserComputer, [LASER_DESK_ITEM]);
				const deskGlow = new StationHighlight(this, map, desk, highlightDepth, 'laser-computer');
				this.highlights.push(deskGlow);
				// The page shows the computer's screen while the station is busy; the avatar waits until it closes.
				const computer: Station = new Station(
					avatar,
					desk,
					() => {
						computer.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						deskGlow.setActive(state.near && !state.busy);
						this.hooks.onComputerChange?.(state);
					},
					'around',
				);
				this.computer = computer;
				this.registerComputer(computer);
			}

			const printerComputer = findItemTile(mapData, PRINTER_COMPUTER_ITEM);

			if (printerComputer) {
				const avatar = this.avatar;
				// Like the laser computer: the whole desk is the station, reached from any side.
				const desk = widenOverItems(mapData, printerComputer, [LASER_DESK_ITEM]);
				const deskGlow = new StationHighlight(this, map, desk, highlightDepth, 'printer-computer');
				this.highlights.push(deskGlow);
				const printer: Station = new Station(
					avatar,
					desk,
					() => {
						printer.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						deskGlow.setActive(state.near && !state.busy);
						this.hooks.onPrinterChange?.(state);
					},
					'around',
				);
				this.printer = printer;
			}

			const sofa = findTvSofa(mapData);

			if (sofa) {
				// The TV lightens and shows the marker; the sofa is where the participant uses it.
				const screen = findTvScreen(mapData);
				const tvGlow = screen ? new StationHighlight(this, map, screen, highlightDepth, 'tv', TV_REGION) : null;

				if (tvGlow) {
					this.highlights.push(tvGlow);
				}

				// The seated avatar is drawn behind the sofa's backrest, which sits just above it.
				// The whole corner counts as being at the TV, behind it included.
				const area = screen ? tvCornerArea(screen, sofa) : sofa;
				this.tv = new TvStation(this, map, sofa, area, this.avatar, avatarDepth + 0.25, (state) => {
					tvGlow?.setActive(state.near && !state.busy);
					this.hooks.onTvChange?.(state);
				});
			}

			const easelArea = findEasel(mapData);

			if (easelArea) {
				// The easel lightens and shows the marker. Its white canvas, the painting and the frames sit above that
				// lightened copy, so a painting in progress stays visible, and still under the avatar.
				const easelGlow = new StationHighlight(this, map, easelArea, highlightDepth, 'easel', EASEL_REGION);
				this.highlights.push(easelGlow);
				const galleryWall = findGalleryWall(mapData);
				// A hung frame shows the marker above it, and its wood lightens. The lightened wall behind it stays hidden
				// under the frame, which sits above the highlights.
				const frameGlows = Array.from({ length: galleryWall ? WALL_SLOTS : 0 }, (_, slot) => {
					const glow = new StationHighlight(
						this,
						map,
						{ x: galleryWall!.x + slotCenter(slot) - FRAME.width / 2, y: galleryWall!.y + FRAME_TOP, width: FRAME.width, height: FRAME.height },
						highlightDepth,
						`painting-${slot}`,
					);
					this.highlights.push(glow);
					return glow;
				});
				this.easel = new EaselStation(
					this,
					easelArea,
					this.avatar,
					galleryWall,
					highlightDepth + 0.05,
					(state) => {
						easelGlow.setActive(state.near && !state.busy);
						this.hooks.onEaselChange?.(state);
					},
					(slot, state) => {
						const lit = state.near && !state.busy;
						frameGlows[slot]?.setActive(lit);
						this.easel?.setFrameLit(slot, lit);
						const viewer = this.easel?.viewers[slot];

						if (viewer) {
							this.paintingStates.set(viewer, state);
						}

						this.reportPainting();
					},
				);
				this.easel.viewers.forEach((station, slot) => {
					this.artworks.push({
						station,
						art: () => {
							const image = this.easel?.painting(slot) ?? null;
							return image ? { image, framed: false, name: `quadro-${slot + 1}` } : null;
						},
					});
				});
				// Paintings hung in earlier visits come back to their spots, and a painting left on the easel to it.
				loadWall().forEach((image, slot) => {
					if (image) {
						this.easel?.hang(slot, image);
					}
				});
				this.easel.setPainting(loadEasel());
			}

			// Each room's corner painting: in front of it, “apreciar arte” shows it large, cut whole from the map's drawing.
			for (const item of ROOM_PAINTINGS) {
				const area = findItemArea(mapData, item);
				const sheet = document.createElement('canvas');
				sheet.width = area?.width ?? 0;
				sheet.height = area?.height ?? 0;
				const context = sheet.getContext('2d');

				if (!area || !context || !drawItemTiles(map, area, context)) {
					continue;
				}

				const framed = document.createElement('canvas');
				framed.width = FRAME.width;
				framed.height = FRAME.height;
				framed.getContext('2d')?.drawImage(sheet, -CORNER_FRAME.x, -CORNER_FRAME.y);
				const art: PaintingArt = { image: framed.toDataURL('image/png'), framed: true, name: PAINTING_FILES[item] ?? 'quadro' };
				const frame = { x: area.x + CORNER_FRAME.x, y: area.y + CORNER_FRAME.y, width: FRAME.width, height: FRAME.height };
				const glow = new StationHighlight(this, map, area, highlightDepth, item, { x: CORNER_FRAME.x, y: CORNER_FRAME.y, width: FRAME.width, height: FRAME.height });
				this.highlights.push(glow);
				const avatar = this.avatar;
				// From the frame down to the wall's foot, so the feet below the wall reach it.
				const station: Station = new Station(
					avatar,
					{ ...frame, height: area.y + area.height - frame.y },
					() => {
						station.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						glow.setActive(state.near && !state.busy);
						this.paintingStates.set(station, state);
						this.reportPainting();
					},
				);
				this.cornerPaintings.push(station);
				this.artworks.push({ station, art: () => art });
			}

			const benchTile = findItemTile(mapData, ELECTRONICS_BENCH_ITEM);

			if (benchTile) {
				const avatar = this.avatar;
				// The bench is an island in the middle of the room: any side reaches it. The page shows the bench app
				// while the station is busy; the avatar waits until it closes.
				const area = {
					x: benchTile.x,
					y: benchTile.y,
					width: benchTile.width * ELECTRONICS_BENCH_TILES.columns,
					height: benchTile.height * ELECTRONICS_BENCH_TILES.rows,
				};
				const benchGlow = new StationHighlight(this, map, area, highlightDepth, 'electronics-bench');
				this.highlights.push(benchGlow);
				const bench: Station = new Station(
					avatar,
					area,
					() => {
						bench.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						benchGlow.setActive(state.near && !state.busy);
						this.hooks.onBenchChange?.(state);
					},
					'around',
				);
				this.bench = bench;
			}

			const cabinetTile = findItemTile(mapData, MODULE_CABINET_ITEM);

			if (cabinetTile) {
				const avatar = this.avatar;
				// The cabinet stands in the corner against the north wall; it opens from anywhere close to it: below, beside
				// or at a corner.
				const area = {
					x: cabinetTile.x,
					y: cabinetTile.y,
					width: cabinetTile.width * MODULE_CABINET_TILES.columns,
					height: cabinetTile.height * MODULE_CABINET_TILES.rows,
				};
				const cabinetGlow = new StationHighlight(this, map, area, highlightDepth, 'module-cabinet');
				this.highlights.push(cabinetGlow);
				const cabinet: Station = new Station(
					avatar,
					area,
					() => {
						cabinet.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						cabinetGlow.setActive(state.near && !state.busy);
						this.hooks.onCabinetChange?.(state);
					},
					'around',
				);
				this.cabinet = cabinet;
			}

			const synthTile = findItemTile(mapData, BEAT_SYNTH_ITEM);

			if (synthTile) {
				const avatar = this.avatar;
				// The synthesizer faces up, its keys and pads on the top edge, but it opens from anywhere close to it.
				const area = {
					x: synthTile.x,
					y: synthTile.y,
					width: synthTile.width * BEAT_SYNTH_TILES.columns,
					height: synthTile.height * BEAT_SYNTH_TILES.rows,
				};
				const synthGlow = new StationHighlight(this, map, area, highlightDepth, 'beat-synth');
				this.highlights.push(synthGlow);
				const beats: Station = new Station(
					avatar,
					area,
					() => {
						beats.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						synthGlow.setActive(state.near && !state.busy);
						this.hooks.onBeatsChange?.(state);
					},
					'around',
				);
				this.beats = beats;
			}

			const ideaTile = findItemTile(mapData, IDEA_TABLE_ITEM);

			if (ideaTile) {
				const avatar = this.avatar;
				// The table stands free in the middle of the room and opens from any side.
				const area = {
					x: ideaTile.x,
					y: ideaTile.y,
					width: ideaTile.width * IDEA_TABLE_TILES.columns,
					height: ideaTile.height * IDEA_TABLE_TILES.rows,
				};
				// The marker floats over the drawing, not over the tiles' empty top.
				const ideasGlow = new StationHighlight(this, map, area, highlightDepth, 'idea-table', {
					x: 0,
					y: IDEA_TABLE_BODY.y,
					width: area.width,
					height: area.height - IDEA_TABLE_BODY.y,
				});
				this.highlights.push(ideasGlow);
				// Like the sewing bench, the table leaves its tile layer for an image sorted against the avatar each
				// frame, so an avatar above it walks behind it.
				const ideasImage = this.itemImage(map, area, 'idea-table');

				if (ideasImage) {
					for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
						map.removeTileAtWorldXY(area.x + dx * ideaTile.width + 1, area.y + dy * ideaTile.height + 1, true, false, undefined, 'Furniture');
					}

					this.ideasSort = {
						image: ideasImage,
						glow: ideasGlow,
						baseY: area.y + IDEA_TABLE_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				const ideas: Station = new Station(
					avatar,
					{ x: area.x + IDEA_TABLE_BODY.x, y: area.y + IDEA_TABLE_BODY.y, width: IDEA_TABLE_BODY.width, height: IDEA_TABLE_BODY.height },
					() => {
						ideas.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						ideasGlow.setActive(state.near && !state.busy);
						this.hooks.onIdeasChange?.(state);
					},
					'around',
					IDEA_TABLE_REACH,
					IDEA_TABLE_REACH,
				);
				this.ideas = ideas;
			}

			const sewingTile = findItemTile(mapData, SEWING_BENCH_ITEM);

			if (sewingTile) {
				const avatar = this.avatar;
				// The bench stands against the east wall; it opens from above, beside or below it.
				const area = {
					x: sewingTile.x,
					y: sewingTile.y,
					width: sewingTile.width * SEWING_BENCH_TILES.columns,
					height: sewingTile.height * SEWING_BENCH_TILES.rows,
				};
				const sewingGlow = new StationHighlight(this, map, area, highlightDepth, 'sewing-bench');
				this.highlights.push(sewingGlow);
				// The avatar can stand above the bench to sew: like the totem, the bench leaves its tile layer for an
				// image sorted against the avatar each frame, so it hides the avatar behind it and not the one in front.
				const sewingImage = this.itemImage(map, area, 'sewing-bench');

				if (sewingImage) {
					map.removeTileAtWorldXY(area.x + 1, area.y + 1, true, false, undefined, 'Furniture');
					map.removeTileAtWorldXY(area.x + area.width / 2 + 1, area.y + 1, true, false, undefined, 'Furniture');
					this.sewingSort = {
						image: sewingImage,
						glow: sewingGlow,
						baseY: area.y + SEWING_BENCH_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}
				const sewing: Station = new Station(
					avatar,
					area,
					() => {
						sewing.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						sewingGlow.setActive(state.near && !state.busy);
						this.hooks.onEmbroideryChange?.(state);
					},
					'around',
					SEWING_BENCH_REACH,
				);
				this.sewing = sewing;
			}

			// The mannequin left of the sewing bench wears the knit top dressed from the embroidery, kept from earlier visits.
			// Like the totem, it leaves its tile layer for an image sorted against the avatar each frame, so the avatar
			// walking above it passes behind it; the knit top is drawn just over it.
			this.mannequin = findItemTile(mapData, MANNEQUIN_ITEM);
			this.garmentDepth = highlightDepth + 0.05;

			if (this.mannequin) {
				const spot = this.mannequin;
				const area = { x: spot.x, y: spot.y, width: spot.width, height: spot.height * 2 };
				const mannequinGlow = new StationHighlight(this, map, area, highlightDepth, 'mannequin');
				this.highlights.push(mannequinGlow);
				const mannequinImage = this.itemImage(map, area, 'mannequin');

				if (mannequinImage) {
					map.removeTileAtWorldXY(area.x + 1, area.y + 1, true, false, undefined, 'Furniture');
					map.removeTileAtWorldXY(area.x + 1, area.y + area.height / 2 + 1, true, false, undefined, 'Furniture');
					this.mannequinSort = {
						image: mannequinImage,
						glow: mannequinGlow,
						baseY: area.y + MANNEQUIN_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				// While it wears a knit top, the avatar can put it on there; while the avatar wears it, give it back.
				this.mannequinStation = new Station(
					this.avatar,
					area,
					() => {
						if (this.shirtWorn) {
							this.takeOffShirt();
						} else {
							this.wearShirt();
						}
					},
					(state) => {
						mannequinGlow.setActive(state.near);
						this.mannequinState = state;
						this.hooks.onMannequinChange?.(state, this.shirtWorn);
					},
					'around',
				);
			}
			const lightTile = findItemTile(mapData, LIGHT_TABLE_ITEM);

			if (lightTile) {
				const avatar = this.avatar;
				const area = {
					x: lightTile.x,
					y: lightTile.y,
					width: lightTile.width * LIGHT_TABLE_TILES.columns,
					height: lightTile.height * LIGHT_TABLE_TILES.rows,
				};
				const lightGlow = new StationHighlight(this, map, area, highlightDepth, 'light-table');
				this.highlights.push(lightGlow);
				// Like the sewing bench, the table leaves its tile layer for an image sorted against the avatar, so the
				// avatar standing above it is hidden by its panel. The panel shows the wall's light as it was left.
				const lightImage = this.itemImage(map, area, 'light-table');
				const panelCanvas = this.textures.exists('light-panel')
					? this.textures.get('light-panel')
					: this.textures.createCanvas('light-panel', LIGHT_PANEL.width, LIGHT_PANEL.height);

				if (lightImage && panelCanvas) {
					for (const [column, row] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
						map.removeTileAtWorldXY(area.x + column * lightTile.width + 1, area.y + row * lightTile.height + 1, true, false, undefined, 'Furniture');
					}

					const panel = this.add.image(area.x + LIGHT_PANEL.x, area.y + LIGHT_PANEL.y, 'light-panel').setOrigin(0, 0);
					this.lightSort = {
						image: lightImage,
						glow: lightGlow,
						panel,
						baseY: area.y + LIGHT_TABLE_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
					this.drawLightPanel();
				}

				const light: Station = new Station(
					avatar,
					area,
					() => {
						light.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						lightGlow.setActive(state.near && !state.busy);
						this.hooks.onLightChange?.(state);
					},
					'around',
				);
				this.lightTable = light;
			}

			const garment = loadMannequin();

			if (garment) {
				this.hangGarment(garment);

				if (isShirtWorn()) {
					this.wearShirt();
				}
			} else {
				setShirtWorn(false);
			}

			// The round table and its stools in the Sala / Cozinha: one image sorted against the avatar, like the totem.
			const tableTile = findItemTile(mapData, ROUND_TABLE_ITEM);

			if (tableTile) {
				const area = {
					x: tableTile.x - tableTile.width * ROUND_TABLE_TILES.firstColumn,
					y: tableTile.y,
					width: tableTile.width * ROUND_TABLE_TILES.columns,
					height: tableTile.height * ROUND_TABLE_TILES.rows,
				};
				const avatar = this.avatar;
				// Made before the table leaves its tile layer: the glow copies the tiles, the whole table and its stools; the
				// pieces lighten on their own.
				const tableGlow = new StationHighlight(this, map, area, highlightDepth, 'round-table');
				// The marker floats just above the back stool, not over the empty top of the tiles.
				tableGlow.placeMarker(area.x + area.width / 2, area.y + ROUND_TABLE_TOP);
				this.highlights.push(tableGlow);
				const table: Station = new Station(
					avatar,
					{
						x: area.x + ROUND_TABLE_BODY.x,
						y: area.y + ROUND_TABLE_BODY.y,
						width: ROUND_TABLE_BODY.width,
						height: ROUND_TABLE_BODY.height,
					},
					() => {
						table.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						const lit = state.near && !state.busy;
						tableGlow.setActive(lit);
						this.tableShapes?.setTexture(lit ? BALANCE_SHAPES_LIT_TEXTURE : BALANCE_SHAPES_TEXTURE);
						this.hooks.onBalanceChange?.(state);
					},
					'around',
					ROUND_TABLE_REACH,
				);
				this.table = table;

				for (const [key, lit] of [
					[BALANCE_SHAPES_TEXTURE, false],
					[BALANCE_SHAPES_LIT_TEXTURE, true],
				] as const) {
					if (!this.textures.exists(key)) {
						this.textures.addCanvas(key, drawBalanceShapes(lit));
					}
				}

				this.tableShapes = this.add.image(area.x + ROUND_TABLE_SHAPES.x, area.y + ROUND_TABLE_SHAPES.y, BALANCE_SHAPES_TEXTURE).setOrigin(0, 0);
				const tableImage = this.itemImage(map, area, 'round-table');

				if (tableImage) {
					for (let y = 0; y < area.height; y += tableTile.height) {
						for (let x = 0; x < area.width; x += tableTile.width) {
							map.removeTileAtWorldXY(area.x + x + 1, area.y + y + 1, true, false, undefined, 'Furniture');
						}
					}

					this.tableDepths = { front: avatarDepth + 0.2, back: highlightDepth - 0.01 };
					const glows = tableGlow.split(ROUND_TABLE_STRIPS);
					this.tableSort = ROUND_TABLE_STRIPS.map((strip, index) => {
						const image = index === 0 ? tableImage : this.add.image(area.x, area.y, tableImage.texture.key).setOrigin(0, 0);
						image.setCrop(strip.x, 0, strip.width, area.height);
						return { image, glow: glows[index], left: area.x + strip.x, right: area.x + strip.x + strip.width, baseY: area.y + strip.base };
					});
				}
			}

			// The cork board in the Sala / Cozinha: the notes left on it, kept from earlier visits, are drawn as small post-its.
			const boardTile = findItemTile(mapData, NOTICE_BOARD_ITEM);

			if (boardTile) {
				const avatar = this.avatar;
				const area = { x: boardTile.x, y: boardTile.y, width: boardTile.width * 3, height: boardTile.height * 3 };
				const boardGlow = new StationHighlight(this, map, area, highlightDepth, 'notice-board');
				this.highlights.push(boardGlow);
				const boardImage = this.itemImage(map, area, 'notice-board');

				if (boardImage) {
					for (let y = 0; y < area.height; y += boardTile.height) {
						for (let x = 0; x < area.width; x += boardTile.width) {
							map.removeTileAtWorldXY(area.x + x + 1, area.y + y + 1, true, false, undefined, 'Furniture');
						}
					}

					this.boardSort = {
						image: boardImage,
						glow: boardGlow,
						notes: this.add.graphics(),
						cork: { x: area.x + CORK_ON_BOARD.x, y: area.y + CORK_ON_BOARD.y },
						baseY: area.y + NOTICE_BOARD_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
					this.drawNotes();
				}

				const body = {
					x: area.x + NOTICE_BOARD_BODY.x,
					y: area.y + NOTICE_BOARD_BODY.y,
					width: NOTICE_BOARD_BODY.width,
					height: NOTICE_BOARD_BODY.height,
				};
				const noticeBoard: Station = new Station(
					avatar,
					body,
					() => {
						noticeBoard.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						boardGlow.setActive(state.near && !state.busy);
						this.hooks.onNoticeBoardChange?.(state);
					},
					'around',
				);
				this.noticeBoard = noticeBoard;
			}

			const pegboardTile = findItemTile(mapData, MARBLE_PEGBOARD_ITEM);

			if (pegboardTile) {
				const avatar = this.avatar;
				const area = { x: pegboardTile.x, y: pegboardTile.y, width: pegboardTile.width * 3, height: pegboardTile.height * 3 };
				const pegboardGlow = new StationHighlight(this, map, area, highlightDepth, 'marble-pegboard');
				this.highlights.push(pegboardGlow);
				const pegboard: Station = new Station(
					avatar,
					area,
					() => {
						pegboard.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						pegboardGlow.setActive(state.near && !state.busy);
						this.hooks.onMarbleChange?.(state);
					},
					'around',
				);
				this.pegboard = pegboard;
				// Over the board and its glow; sorted with them against the avatar.
				const graphics = this.add.graphics();
				graphics.setDepth(highlightDepth + 0.05);
				this.pegboardRun = { graphics, x: area.x + PEGBOARD_ORIGIN.x, y: area.y + PEGBOARD_ORIGIN.y };
				// The avatar walks behind the board's upper half: the board leaves its tile layer for an image of its own,
				// sorted against the avatar each frame, so it hides the avatar behind it and not the one in front.
				const pegboardImage = this.itemImage(map, area, 'marble-pegboard');

				if (pegboardImage) {
					for (let y = 0; y < area.height; y += pegboardTile.height) {
						for (let x = 0; x < area.width; x += pegboardTile.width) {
							map.removeTileAtWorldXY(area.x + x + 1, area.y + y + 1, true, false, undefined, 'Furniture');
						}
					}

					this.pegboardSort = {
						image: pegboardImage,
						glow: pegboardGlow,
						run: graphics,
						baseY: area.y + PEGBOARD_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}
				this.drawRun();
			}

			const totemTile = findItemTile(mapData, TUTORIAL_TOTEM_ITEM);

			if (totemTile) {
				const avatar = this.avatar;
				// The totem stands in the garden against the house's wall, left of the entrance; it opens from any side.
				const area = { x: totemTile.x, y: totemTile.y, width: totemTile.width, height: totemTile.height * 2 };
				const totemGlow = new StationHighlight(this, map, area, highlightDepth, 'tutorial-totem');
				this.highlights.push(totemGlow);
				// The avatar can walk between the totem and the wall: the totem leaves its tile layer for an image of its
				// own, sorted against the avatar each frame, so it hides the avatar behind it and not the one in front.
				const totemImage = this.itemImage(map, area, 'tutorial-totem');

				if (totemImage) {
					map.removeTileAtWorldXY(area.x + 1, area.y + 1, true, false, undefined, 'Furniture');
					map.removeTileAtWorldXY(area.x + 1, area.y + area.height / 2 + 1, true, false, undefined, 'Furniture');
					this.totemSort = {
						image: totemImage,
						glow: totemGlow,
						baseY: area.y + TUTORIAL_TOTEM_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				const tutorial: Station = new Station(
					avatar,
					area,
					() => {
						tutorial.setBusy(true);
						avatar.suspend();
					},
					(state) => {
						totemGlow.setActive(state.near && !state.busy);
						this.hooks.onTutorialChange?.(state);
					},
					'around',
				);
				this.tutorial = tutorial;
			}

			const treeArea = findGardenTree(mapData);

			if (treeArea) {
				// The canopy is on the Foreground layer, so the tree's glow and its apples are drawn above it. The glow
				// lightens the canopy only: the lower part is lifted out below.
				const treeGlow = new StationHighlight(this, map, treeArea, avatarDepth + 0.55, 'garden-tree', {
					x: 0,
					y: 0,
					width: treeArea.width,
					height: TREE_LOWER_TOP,
				});
				this.highlights.push(treeGlow);
				// The tree's lower part, the trunk with the canopy's lowest edge and the shadow, leaves the Foreground and
				// Furniture layers for one image sorted against the avatar by the trunk's foot, so the avatar can walk
				// right in front of the trunk, drawn over it, and behind it, under it.
				const lower = { x: treeArea.x, y: treeArea.y + TREE_LOWER_TOP, width: treeArea.width, height: treeArea.height - TREE_LOWER_TOP };
				// The lower part's own glow, copied before its tiles leave the layers, lights with the canopy's and is sorted with the trunk;
				// its marker sits on the canopy's, so one shows.
				const lowerGlow = new StationHighlight(this, map, lower, highlightDepth, 'garden-tree-lower');
				lowerGlow.placeMarker(treeArea.x + treeArea.width / 2, treeArea.y);
				this.highlights.push(lowerGlow);
				const lowerImage = this.itemImage(map, lower, 'garden-tree-lower');

				if (lowerImage) {
					for (let y = 0; y < lower.height; y += map.tileHeight) {
						for (let x = 0; x < lower.width; x += map.tileWidth) {
							for (const layer of ['Foreground', 'Furniture']) {
								map.removeTileAtWorldXY(lower.x + x + 1, lower.y + y + 1, true, false, undefined, layer);
							}
						}
					}

					this.treeSort = {
						image: lowerImage,
						glow: lowerGlow,
						baseY: treeArea.y + TREE_TRUNK_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				this.tree = new TreeStation(this, treeArea, this.avatar, avatarDepth + 0.2, avatarDepth + 0.6, (state) => {
					treeGlow.setActive(state.near && !state.busy);
					lowerGlow.setActive(state.near && !state.busy);
					this.hooks.onTreeChange?.(state);
				});
			}

			if (treeArea) {
				// Five birds hop on the grass left of the tree, from its canopy's middle row down to its foot. The flock
				// is a station: its marker follows the birds, since they move.
				const field = { x: treeArea.x - 150, y: treeArea.y + 80, width: 130, height: 76 };
				const birdsGlow = new StationHighlight(this, map, field, highlightDepth, 'garden-birds');
				this.highlights.push(birdsGlow);
				const birds = new GardenBirds(this, field, avatarDepth, this.avatar, (state) => {
					birdsGlow.setActive(state.near && !state.busy);
					birds.setLit(state.near && !state.busy);
					this.hooks.onBirdsChange?.(state);
				});
				this.birds = birds;
				this.birdsGlow = birdsGlow;
			}

			const fountainArea = findGardenFountain(mapData);

			if (fountainArea) {
				// The fountain stands right of the tree. Like the totem, its tiles leave the Furniture layer for one image sorted
				// against the avatar, so the avatar can walk behind the basin; the jet is drawn just above that image.
				const fountainGlow = new StationHighlight(this, map, fountainArea, highlightDepth, 'garden-fountain');
				this.highlights.push(fountainGlow);
				// The marker floats just above the jet, not above the tiles' empty top rows.
				fountainGlow.placeMarker(fountainArea.x + fountainArea.width / 2, fountainArea.y + FOUNTAIN_MARKER_TOP);
				const fountainImage = this.itemImage(map, fountainArea, 'garden-fountain');

				if (fountainImage) {
					for (let y = 0; y < fountainArea.height; y += map.tileHeight) {
						for (let x = 0; x < fountainArea.width; x += map.tileWidth) {
							map.removeTileAtWorldXY(fountainArea.x + x + 1, fountainArea.y + y + 1, true, false, undefined, 'Furniture');
						}
					}

					this.fountainSort = {
						image: fountainImage,
						glow: fountainGlow,
						baseY: fountainArea.y + FOUNTAIN_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				this.fountain = new GardenFountain(this, fountainArea, this.avatar, (state) => {
					fountainGlow.setActive(state.near && !state.busy);
					this.hooks.onFountainChange?.(state);
				});
			}

			const flowersArea = findGardenFlowers(mapData);

			if (flowersArea) {
				// The flower bed lies against the house's wall right of the entrance, so the avatar never walks behind it; its
				// butterflies fly over the avatar.
				const flowersGlow = new StationHighlight(this, map, flowersArea, highlightDepth, 'garden-flowers');
				this.highlights.push(flowersGlow);
				this.flowers = new GardenFlowers(this, flowersArea, this.avatar, avatarDepth + 0.3, (state) => {
					flowersGlow.setActive(state.near && !state.busy);
					this.hooks.onFlowersChange?.(state);
				});
			}

			const switchArea = findDayNightSwitch(mapData);

			if (switchArea) {
				// Night darkens everything on the map, below the items' markers; stars show over the garden only, and fireflies drift
				// around the tree and the flower bed.
				const avatar = this.avatar;
				this.night = new NightTime(
					this,
					900,
					() => avatar.pose(),
					{ width: worldWidth, height: worldHeight },
					(x, y) => indoorAt(catalog, x, y) !== null,
					[treeArea, flowersArea].filter((area) => area !== null),
					{ fountain: fountainArea, tree: treeArea },
				);
				this.daySwitch = new DayNightSwitch(this, map, switchArea, this.avatar, highlightDepth, this.night, (state, night) => {
					this.hooks.onSwitchChange?.(state, night);
				});
				this.highlights.push(...this.daySwitch.highlights);
			}

			const bubblesArea = findGardenBubbles(mapData);

			if (bubblesArea) {
				// The bubble jar on its stump stands on the open grass left of the tree. Like the totem, its tile leaves the
				// Furniture layer for an image sorted against the avatar, so the avatar can walk behind the stump.
				const bubblesGlow = new StationHighlight(this, map, bubblesArea, highlightDepth, 'garden-bubbles');
				this.highlights.push(bubblesGlow);
				bubblesGlow.placeMarker(bubblesArea.x + bubblesArea.width / 2, bubblesArea.y + BUBBLES_MARKER_TOP);
				const bubblesImage = this.itemImage(map, bubblesArea, 'garden-bubbles');

				if (bubblesImage) {
					map.removeTileAtWorldXY(bubblesArea.x + 1, bubblesArea.y + 1, true, false, undefined, 'Furniture');
					this.bubblesSort = {
						image: bubblesImage,
						glow: bubblesGlow,
						baseY: bubblesArea.y + BUBBLES_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				this.bubbles = new GardenBubbles(this, bubblesArea, this.avatar, avatarDepth + 0.3, (state) => {
					bubblesGlow.setActive(state.near && !state.busy);
					this.hooks.onBubblesChange?.(state);
				});
			}

			const kiteArea = findGardenKite(mapData);

			if (kiteArea) {
				// The kite's reel stands low on the grass right of the swing, below the opening view; like the bubble jar, its tile becomes an image
				// sorted against the avatar. The kite flies above everything, the Foreground included.
				const kiteGlow = new StationHighlight(this, map, kiteArea, highlightDepth, 'garden-kite');
				this.highlights.push(kiteGlow);
				kiteGlow.placeMarker(kiteArea.x + kiteArea.width / 2, kiteArea.y + KITE_MARKER_TOP);
				const kiteImage = this.itemImage(map, kiteArea, 'garden-kite');

				if (kiteImage) {
					map.removeTileAtWorldXY(kiteArea.x + 1, kiteArea.y + 1, true, false, undefined, 'Furniture');
					this.kiteSort = {
						image: kiteImage,
						glow: kiteGlow,
						baseY: kiteArea.y + KITE_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				this.kite = new GardenKite(this, kiteArea, this.avatar, avatarDepth + 0.6, (state) => {
					kiteGlow.setActive(state.near && !state.busy);
					this.hooks.onKiteChange?.(state);
				});
			}

			const fridgeArea = findItemArea(mapData, FRIDGE_ITEM);

			if (fridgeArea) {
				// The fridge stands at the end of the Copa's counter, its base on the counter's line and its top past the wall line into the
				// laser room's view: its tiles become one image sorted against the avatar, so an avatar in the laser room passes behind it.
				const fridgeGlow = new StationHighlight(this, map, fridgeArea, highlightDepth, 'fridge');
				this.highlights.push(fridgeGlow);
				fridgeGlow.placeMarker(fridgeArea.x + fridgeArea.width / 2, fridgeArea.y + FRIDGE_MARKER_TOP);
				const fridgeImage = this.itemImage(map, fridgeArea, 'fridge');

				if (fridgeImage) {
					for (let y = fridgeArea.y; y < fridgeArea.y + fridgeArea.height; y += map.tileHeight) {
						map.removeTileAtWorldXY(fridgeArea.x + 1, y + 1, true, false, undefined, 'Furniture');
					}

					this.fridgeSort = {
						image: fridgeImage,
						glow: fridgeGlow,
						baseY: fridgeArea.y + FRIDGE_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				this.fridge = new FridgeStation(this, this.avatar, fridgeArea, (state) => {
					fridgeGlow.setActive(state.near && !state.busy);
					this.hooks.onFridgeChange?.(state);
				});
			}

			const furnitureGid = map.getTileset('furniture')?.firstgid;

			if (furnitureGid !== undefined) {
				// A floor lamp stands in each finished room. Each of a lamp's looks (on, then off) is lifted from its tiles into an image with its
				// lightened copy; the tiles then leave the Furniture layer and the lamp shows one look. A lamp is named after its room, whose
				// walls also cut its light.
				for (const lampArea of findProgrammableLamps(mapData)) {
					const column = Math.floor(lampArea.x / map.tileWidth);
					const row = Math.floor(lampArea.y / map.tileHeight);
					const room = indoorAt(catalog, lampArea.x + lampArea.width / 2, lampArea.y + lampArea.height - 4);
					const id = room?.room ?? `${column}-${row}`;
					const lookFor = (top: number, key: string) => {
						map.putTileAt(furnitureGid + top, column, row, true, 'Furniture');
						map.putTileAt(furnitureGid + top + 1, column, row + 1, true, 'Furniture');
						const glow = new StationHighlight(this, map, lampArea, highlightDepth, `${key}-${id}`);
						glow.placeMarker(lampArea.x + lampArea.width / 2, lampArea.y + LAMP_MARKER_TOP);
						this.highlights.push(glow);
						const image = this.itemImage(map, lampArea, key);
						return image ? { image, glow } : null;
					};
					const on = lookFor(LAMP_ON_TILE, 'lamp-on');
					const off = lookFor(LAMP_OFF_TILE, 'lamp-off');
					map.removeTileAt(column, row, true, false, 'Furniture');
					map.removeTileAt(column, row + 1, true, false, 'Furniture');

					if (on && off) {
						this.lampSorts.push({ image: off.image, glow: off.glow, baseY: lampArea.y + LAMP_BASE, front: avatarDepth + 0.2, back: highlightDepth - 0.01 });
						this.lamps.push(
							new ProgrammableLamp(
								this,
								id,
								lampArea,
								this.avatar,
								{ off, on },
								902,
								room?.bounds ?? null,
								() => ({ isNight: this.night?.isNight ?? false, darkness: this.night?.darkness ?? 0 }),
								(state) => this.hooks.onLampChange?.(state, id),
							),
						);
					}
				}
			}

			const telescopeArea = findGardenTelescope(mapData);

			if (telescopeArea) {
				// The telescope stands on the grass beside the laser room. Like the kite's reel, its two tiles become one image sorted against the
				// avatar, so the avatar can walk behind its tripod.
				const telescopeGlow = new StationHighlight(this, map, telescopeArea, highlightDepth, 'garden-telescope');
				this.highlights.push(telescopeGlow);
				telescopeGlow.placeMarker(telescopeArea.x + telescopeArea.width / 2, telescopeArea.y + TELESCOPE_MARKER_TOP);
				const telescopeImage = this.itemImage(map, telescopeArea, 'garden-telescope');

				if (telescopeImage) {
					for (let y = telescopeArea.y; y < telescopeArea.y + telescopeArea.height; y += map.tileHeight) {
						map.removeTileAtWorldXY(telescopeArea.x + 1, y + 1, true, false, undefined, 'Furniture');
					}

					this.telescopeSort = {
						image: telescopeImage,
						glow: telescopeGlow,
						baseY: telescopeArea.y + TELESCOPE_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				this.telescope = new GardenTelescope(this.avatar, telescopeArea, (state) => {
					telescopeGlow.setActive(state.near && !state.busy);
					this.hooks.onTelescopeChange?.(state);
				});
			}

			const swingArea = findGardenSwing(mapData);

			if (swingArea) {
				// The swing set stands below the fountain. Like the totem, its tiles leave the Furniture layer for one image
				// sorted against the avatar, so the avatar can walk behind it; the ropes, the seat and a rider are drawn above.
				const swingGlow = new StationHighlight(this, map, swingArea, highlightDepth, 'garden-swing');
				this.highlights.push(swingGlow);
				swingGlow.placeMarker(swingArea.x + swingArea.width / 2, swingArea.y + SWING_MARKER_TOP);
				const swingImage = this.itemImage(map, swingArea, 'garden-swing');

				if (swingImage) {
					for (let y = 0; y < swingArea.height; y += map.tileHeight) {
						for (let x = 0; x < swingArea.width; x += map.tileWidth) {
							map.removeTileAtWorldXY(swingArea.x + x + 1, swingArea.y + y + 1, true, false, undefined, 'Furniture');
						}
					}

					this.swingSort = {
						image: swingImage,
						glow: swingGlow,
						baseY: swingArea.y + SWING_BASE,
						front: avatarDepth + 0.2,
						back: highlightDepth - 0.01,
					};
				}

				// The rider sits in profile, facing right: the sheets' swing frames, or standing still where a sheet has none.
				const right = this.participant?.manifest.animations.frames.right;
				const sit = right?.sit;
				const sitFrames: [number, number] = sit && sit.length >= 2 ? [sit[0], sit[1]] : [right?.idle ?? 0, right?.idle ?? 0];
				this.swing = new GardenSwing(this, swingArea, this.avatar, { texture: 'participant-avatar', frames: sitFrames }, (state) => {
					swingGlow.setActive(state.near && !state.busy);
					this.hooks.onSwingChange?.(state);
				});
				this.swing.onLoop = () => this.hooks.onSwingLoop?.();
			}

			const gardenZones = catalog.outdoor.flatMap(({ zone }) => (zone.kind === 'rect' ? [zone] : []));

			if (gardenZones.length > 0) {
				// The caramel dog lives in the garden and follows the avatar there; it starts beside the avatar's spawn.
				const dogGlow = new StationHighlight(this, map, DOG_HIGHLIGHT_RECT, highlightDepth, 'garden-dog');
				this.highlights.push(dogGlow);
				const spawn = this.avatar.pose();
				const inGarden = (x: number, y: number): boolean =>
					indoorAt(catalog, x, y) === null &&
					gardenZones.some((zone) => x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height);
				const start =
					[
						{ x: spawn.x + 40, y: spawn.y },
						{ x: spawn.x - 40, y: spawn.y },
						{ x: spawn.x, y: spawn.y + 32 },
					].find((point) => inGarden(point.x, point.y) && !navigation.blocked(point.x, point.y)) ?? {
						x: gardenZones[0].x + gardenZones[0].width / 2,
						y: gardenZones[0].y + gardenZones[0].height / 2,
					};
				const dog = new GardenDog(
					this,
					gardenZones,
					(x, y) => indoorAt(catalog, x, y) !== null,
					navigation,
					avatarDepth,
					this.avatar,
					(state) => {
						dogGlow.setActive(state.near && !state.busy);
						dog.setLit(state.near && !state.busy);
						this.hooks.onDogChange?.(state);
					},
					start,
				);
				this.dog = dog;
				this.dogGlow = dogGlow;
			}

			if (catalog.indoor.length > 0) {
				// The calico cat goes about the whole house on its own; petting it is a station that moves with it.
				const catGlow = new StationHighlight(this, map, CAT_HIGHLIGHT_RECT, highlightDepth, 'house-cat');
				this.highlights.push(catGlow);
				// While the avatar is in the box's room, the cat sits in the cardboard box.
				const boxTile = findItemTile(mapData, CAT_BOX_ITEM);
				const boxRoom = boxTile
					? catalog.indoor.find(({ bounds }) => {
							const x = boxTile.x + boxTile.width / 2;
							const y = boxTile.y + boxTile.height / 2;
							return x >= bounds.x && x <= bounds.x + bounds.width && y >= bounds.y && y <= bounds.y + bounds.height;
						})
					: undefined;
				const box = boxTile && boxRoom ? { tile: boxTile, room: boxRoom } : null;
				const cat = new HouseCat(
					this,
					catalog.indoor,
					navigation,
					avatarDepth,
					this.avatar,
					(state) => {
						catGlow.setActive(state.near && !state.busy);
						cat.setLit(state.near && !state.busy);
						this.hooks.onCatChange?.(state);
					},
					box,
				);
				this.cat = cat;
				this.catGlow = catGlow;
			}

			// The animals come first: a tap on the cat where it lies beside furniture goes to the cat, and so for the dog.
			const stations = (): Station[] =>
				[this.cat?.station, this.dog?.station, ...this.furnitureStations(), ...this.cornerPaintings].filter((station) => station !== undefined);

			this.cameraControl.setPointerHooks({
				onSelect: (x, y) => {
					const avatar = this.avatar;
					const spatial = this.spatial;

					// On the swing a press on the map pushes it (`GardenSwing`): it neither walks nor picks anything.
					if (!avatar || !spatial || this.swing?.riding) {
						return;
					}

					if (avatar.hasDestination() && avatar.hits(x, y)) {
						avatar.cancelDestination();
						return;
					}

					if (spatial.presentation() === 'overview') {
						const room = roomAtPointer(catalog, x, y);

						if (room) {
							avatar.cancelDestination();
							spatial.select(room);
							return;
						}
					}

					const station = stations().find((candidate) => candidate.hits(x, y));

					if (station) {
						station.request();
						return;
					}

					avatar.setDestination(x, y);
				},
				onHover: (x, y) => {
					const canvas = this.game.canvas;
					const overview = this.spatial?.presentation() === 'overview';

					if (
						this.avatar?.hits(x, y) ||
						(overview && roomAtPointer(catalog, x, y)) ||
						(!overview && stations().some((station) => station.hits(x, y)))
					) {
						canvas.style.cursor = 'pointer';
						return;
					}

					canvas.style.cursor = navigation.blocked(x, y) ? '' : 'crosshair';
				},
				onStick: (view, direction) => {
					this.avatar?.setStick(direction.x, direction.y);
					this.hooks.onJoystick?.(view);
				},
			});
			this.events.once('shutdown', () => {
				this.cameraControl?.stop();
				this.spatial?.destroy();
				this.coffee?.destroy();
				this.computer?.destroy();
				this.bench?.destroy();
				this.cabinet?.destroy();
				this.beats?.destroy();
				this.sewing?.destroy();
				this.mannequinStation?.destroy();
				this.lightTable?.destroy();
				this.cornerPaintings.forEach((station) => station.destroy());
				this.ideas?.destroy();
				this.printer?.destroy();
				this.noticeBoard?.destroy();
				this.pegboard?.destroy();
				this.table?.destroy();
				this.tutorial?.destroy();
				this.tree?.destroy();
				this.birds?.destroy();
				this.fountain?.destroy();
				this.flowers?.destroy();
				this.bubbles?.destroy();
				this.swing?.destroy();
				this.kite?.destroy();
				this.telescope?.destroy();
				this.fridge?.destroy();
				this.lamps.forEach((lamp) => lamp.destroy());
				this.daySwitch?.destroy();
				this.cat?.destroy();
				this.dog?.destroy();
				this.avatar?.destroy();
			});
			this.warmShaders();
			this.hooks.onReady();
		} catch (error) {
			const detail = error instanceof Error ? error.message : 'Could not create the map.';
			this.fail(detail);
		}
	}

	update(time: number, delta: number): void {
		this.avatar?.update(delta);
		// The fridge stands right of the coffee machine: where both reach the avatar, only the closer one answers.
		const copa = [this.coffee?.station, this.fridge?.station].filter((station) => station !== undefined);
		this.coffee?.update(copa);
		this.fridge?.update(copa);
		this.computer?.update();
		this.printer?.update();
		// The easel, the sewing bench and the mannequin stand close: where two reach the avatar, only the closer one answers.
		const criatividade = [this.easel?.station, ...(this.easel?.hungViewers() ?? []), this.sewing, this.mannequinStation, this.lightTable, this.ideas].filter(
			(station) => station !== undefined,
		);
		this.easel?.update(criatividade);
		this.mannequinStation?.update(criatividade, this.mannequinGarment !== null);
		this.lightTable?.update(criatividade);
		// The cabinet stands close to the bench, so their reaches overlap: only the closer one answers.
		// The Eletrônica's lamp stands right of the bench and the Sala's left of the TV: the bench, the cabinet, the TV and the
		// lamps give way to the closest.
		const lampStations = this.lamps.map((lamp) => lamp.station);
		const neighbours = [this.bench, this.cabinet, this.tv?.station, ...lampStations].filter((station) => station !== undefined);
		this.tv?.update(neighbours);
		this.bench?.update(neighbours);
		this.cabinet?.update(neighbours);
		// Elsewhere a lamp gives way to any other furniture, or pet, within reach, so one place never answers twice.
		const others = [this.cat?.station, this.dog?.station, ...this.furnitureStations()].filter(
			(station): station is Station => station !== undefined && !neighbours.includes(station),
		);
		const lampsFree = !others.some((station) => station.reaches());
		this.lamps.forEach((lamp) => lamp.update(neighbours, lampsFree));
		const night = this.night?.isNight ?? false;

		if (night !== this.wasNight) {
			this.wasNight = night;
			this.lamps.forEach((lamp) => lamp.run(night ? 'night' : 'day'));
		}
		// A corner painting gives way to any furniture, or pet, within reach, so one place never answers twice.
		const furniture = [this.cat?.station, this.dog?.station, ...this.furnitureStations()].filter((station) => station !== undefined);
		const free = !furniture.some((station) => station.reaches());
		this.cornerPaintings.forEach((station) => station.update(this.cornerPaintings, free));
		this.beats?.update();
		this.sewing?.update(criatividade);
		this.ideas?.update(criatividade);
		// The cork board stands over the marble pegboard in the Sala / Cozinha, near the round table: where two reach the
		// avatar, only the closer one answers.
		const sala = [this.noticeBoard, this.pegboard, this.table].filter((station) => station !== undefined);
		this.noticeBoard?.update(sala);
		this.pegboard?.update(sala);
		this.table?.update(sala);
		this.tutorial?.update();

		if (this.totemSort && this.avatar) {
			const sort = this.totemSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.005);
		}

		if (this.ideasSort && this.avatar) {
			const sort = this.ideasSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.005);
		}

		if (this.sewingSort && this.avatar) {
			const sort = this.sewingSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.005);
		}

		if (this.avatar) {
			const feet = this.avatar.pose().y;

			for (const part of this.tableSort) {
				const depth = feet < part.baseY ? this.tableDepths.front : this.tableDepths.back;
				part.image.setDepth(depth);
				part.glow?.setDepth(depth + 0.004);
			}

			const middle = this.tableSort[ROUND_TABLE_MIDDLE_STRIP];

			if (middle) {
				// The pieces stand on the table, over its glow.
				this.tableShapes?.setDepth(middle.image.depth + 0.005);
			}
		}

		if (this.boardSort && this.avatar) {
			const sort = this.boardSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.notes.setDepth(depth + 0.006);
			sort.glow.setDepth(depth + 0.005);
		}

		if (this.pegboardSort && this.avatar) {
			const sort = this.pegboardSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.005);
			sort.run.setDepth(depth + 0.006);
		}

		if (this.lightSort && this.avatar) {
			const sort = this.lightSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
			sort.panel.setDepth(depth + 0.005);
		}

		if (this.mannequinSort && this.avatar) {
			const sort = this.mannequinSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
			this.garmentDepth = depth + 0.005;
			this.garment?.setDepth(this.garmentDepth);
		}
		// The flock wanders close to the tree: where both reach the avatar, only the closer one answers.
		const garden = [this.tree?.station, this.birds?.station, this.fountain?.station, this.flowers?.station, this.bubbles?.station, this.swing?.station, this.kite?.station, this.telescope?.station, this.daySwitch?.station].filter((station) => station !== undefined);
		this.tree?.update(garden);
		this.birds?.update(garden, !(this.night?.isNight ?? false));
		this.birds?.setAwake(1 - (this.night?.darkness ?? 0));

		if (this.fountainSort && this.avatar) {
			const sort = this.fountainSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
			this.fountain?.setDepth(depth);
		}

		this.fountain?.update(delta, garden);
		this.flowers?.update(delta, garden);

		if (this.bubblesSort && this.avatar) {
			const sort = this.bubblesSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
		}

		this.bubbles?.update(delta, garden);

		if (this.kiteSort && this.avatar) {
			const sort = this.kiteSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
		}

		this.kite?.update(delta, garden);

		if (this.fridgeSort && this.avatar) {
			const sort = this.fridgeSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
			this.fridge?.setDepth(depth);
		}

		if (this.avatar) {
			const feet = this.avatar.pose().y;
			this.lampSorts.forEach((sort, index) => this.lamps[index]?.setDepth(feet < sort.baseY ? sort.front : sort.back));
		}

		if (this.telescopeSort && this.avatar) {
			const sort = this.telescopeSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
		}

		this.telescope?.update(garden, this.night?.isNight ?? true);
		this.daySwitch?.update(garden);
		this.night?.update(delta);

		if (this.treeSort && this.avatar) {
			const sort = this.treeSort;
			const depth = this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
		}

		if (this.swingSort && this.avatar) {
			const sort = this.swingSort;
			// While the avatar rides, its hidden sprite waits under the seat; the frame takes the front depth, and the
			// swing puts the rope, the seat and the rider just above it.
			const depth = this.swing?.riding || this.avatar.pose().y < sort.baseY ? sort.front : sort.back;
			sort.image.setDepth(depth);
			sort.glow.setDepth(depth + 0.002);
			this.swing?.setDepth(depth);
		}

		this.swing?.update(delta, garden);

		if (this.birds && this.birdsGlow) {
			const spot = this.birds.markerSpot();
			this.birdsGlow.placeMarker(spot.x, spot.top);
		}

		if (this.dog && this.dogGlow) {
			this.dog.update(delta, garden, this.sortedItems());
			const spot = this.dog.markerSpot();
			this.dogGlow.placeMarker(spot.x, spot.top);
		}

		if (this.cat && this.catGlow) {
			this.cat.update(delta, this.furnitureStations(), this.sortedItems());
			const spot = this.cat.markerSpot();
			this.catGlow.placeMarker(spot.x, spot.top);
		}
		this.laser?.update(time);
		this.printer3d?.update(time);

		for (const highlight of this.highlights) {
			highlight.update(time);
		}
		const pose = this.avatar?.pose();

		if (pose) {
			this.spatial?.update(pose.x, pose.y, time);
		}

		this.cameraControl?.updateFrame();
		this.syncLabelResolution();
		this.stepWarmers();
		this.throttleWhenIdle(time);
	}

	/**
	 * Phaser builds one shader for each number of textures a batch draws from (1 up to the GPU's texture units), the
	 * first time a batch needs it, and building one takes tens of milliseconds: a hitch in the avatar's first steps as
	 * new pictures came into view. Here one hidden image per texture unit, each with its own 1 × 1 texture, is drawn
	 * under the grass at load, one more each frame, so every shader is built before the participant walks.
	 */
	private warmShaders(): void {
		const renderer = this.renderer;

		if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
			return;
		}

		for (let index = 0; index < renderer.maxTextures; index++) {
			const key = `shader-warmer-${index}`;

			if (!this.textures.exists(key)) {
				this.textures.createCanvas(key, 1, 1)?.refresh();
			}

			// Under the grass (-11) and the paper (-10), so it never shows.
			const image = this.add.image(0, 0, key).setDepth(-100).setAlpha(0.01).setVisible(false);
			this.warmers.push(image);
		}
	}

	private stepWarmers(): void {
		if (this.warmers.length === 0) {
			return;
		}

		if (this.warmCount >= this.warmers.length) {
			for (const image of this.warmers) {
				const key = image.texture.key;
				image.destroy();
				this.textures.remove(key);
			}

			this.warmers = [];
			return;
		}

		this.warmCount += 1;
		const centre = this.cameras.main.midPoint;

		this.warmers.forEach((image, index) => {
			image.setPosition(centre.x, centre.y).setVisible(index < this.warmCount);
		});
	}

	/** Drops the frame rate to `IDLE_FPS` while nothing has moved for `IDLE_AFTER_MS`, and restores it on any move. */
	private throttleWhenIdle(time: number): void {
		const camera = this.cameras.main;
		const pose = this.avatar?.pose();
		const view = {
			x: camera.scrollX,
			y: camera.scrollY,
			zoom: camera.zoomX,
			avatarX: pose?.x ?? 0,
			avatarY: pose?.y ?? 0,
		};
		const last = this.lastView;
		const moved =
			Math.abs(view.x - last.x) > 0.01 ||
			Math.abs(view.y - last.y) > 0.01 ||
			Math.abs(view.zoom - last.zoom) > 0.0001 ||
			view.avatarX !== last.avatarX ||
			view.avatarY !== last.avatarY ||
			pose?.moving === true ||
			this.laser?.playing === true ||
			this.printer3d?.playing === true ||
			this.warmers.length > 0;
		this.lastView = view;

		if (moved) {
			this.stillSince = time;
		}

		const idle = !moved && time - this.stillSince >= IDLE_AFTER_MS;

		if (idle !== this.idle) {
			this.idle = idle;
			this.game.loop.setFPSLimit(idle ? IDLE_FPS : 0);
		}
	}

	/**
	 * Draws label text at the camera zoom, one texture pixel per screen pixel. The game uses nearest-pixel
	 * filtering, so text drawn once at 1× would show enlarged, jagged pixels whenever the camera moves closer.
	 */
	private syncLabelResolution(): void {
		const zoom = this.cameras.main.zoomX;

		if (zoom <= 0 || Math.abs(zoom - this.labelResolution) <= this.labelResolution * LABEL_REDRAW_DRIFT) {
			return;
		}

		this.labelResolution = zoom;

		for (const label of this.labels) {
			label.setResolution(zoom);
		}
	}

	useEasel(): void {
		this.easel?.station.start();
	}

	useBench(): void {
		this.bench?.start();
	}

	/** Ends a bench session: the avatar can walk again. */
	closeBench(): void {
		if (!this.bench?.isBusy) {
			return;
		}

		this.bench.setBusy(false);
		this.avatar?.resume();
	}

	goToBench(): void {
		this.bench?.request();
	}

	useCabinet(): void {
		this.cabinet?.start();
	}

	useBeats(): void {
		this.beats?.start();
	}

	/** Ends a beat maker session: the avatar can walk again. */
	closeBeats(): void {
		if (!this.beats?.isBusy) {
			return;
		}

		this.beats.setBusy(false);
		this.avatar?.resume();
	}

	useEmbroidery(): void {
		this.sewing?.start();
	}

	usePrinter(): void {
		this.printer?.start();
	}

	/** Ends a 3D printer session: the avatar can walk again. */
	closePrinter(): void {
		if (!this.printer?.isBusy) {
			return;
		}

		this.printer.setBusy(false);
		this.avatar?.resume();
	}

	/** Ends an embroidery session: the avatar can walk again. */
	closeEmbroidery(): void {
		if (!this.sewing?.isBusy) {
			return;
		}

		this.sewing.setBusy(false);
		this.avatar?.resume();
	}

	useTree(): void {
		this.tree?.station.start();
	}

	useMarble(): void {
		this.pegboard?.start();
	}

	/** Ends a marble run session: the board shows the run as built, and the avatar can walk again. */
	closeMarble(): void {
		this.drawRun();

		if (!this.pegboard?.isBusy) {
			return;
		}

		this.pegboard.setBusy(false);
		this.avatar?.resume();
	}

	/** Draws the "mapa" window's picture and symbols the first time it opens, and keeps them. */
	miniMap(): MiniMapView | null {
		if (this.miniMapView) {
			return this.miniMapView;
		}

		const map = this.tilemap;
		const catalog = this.catalog;

		if (!map || !catalog) {
			return null;
		}

		// The symbols are cut from the whole drawing; the window shows the map without any object.
		const whole = drawMiniMap(map, this.manifest.backgroundColor);
		const image = drawMiniMap(map, this.manifest.backgroundColor, OBJECT_LAYERS);
		const paintings = ROOM_PAINTINGS.flatMap((item) => {
			const tile = findItemTile(this.mapData, item);
			return tile ? [tile] : [];
		});
		const places: MiniMapPlace[] = catalog.indoor.map((entry) => {
			const { x, y, width, height } = entry.bounds;
			const painting = paintings.find((tile) => tile.x >= x && tile.x < x + width && tile.y >= y && tile.y < y + height);
			const icon = painting ? cutPaintingIcon(whole, painting) : entry.room === PALETTE_ROOM ? drawPaletteIcon() : null;
			return { room: entry.room, title: entry.title, bounds: entry.bounds, icon };
		});
		// The garden's widest stretch (south of the house) carries its tree.
		const garden = catalog.outdoor
			.flatMap(({ zone }) => (zone.kind === 'rect' ? [zone] : []))
			.sort((a, b) => b.width * b.height - a.width * a.height)[0];

		if (garden) {
			places.push({
				room: null,
				title: 'Jardim',
				bounds: { x: garden.x, y: garden.y, width: garden.width, height: garden.height },
				icon: drawTreeIcon(),
			});
		}

		this.miniMapView = { image, places };
		return this.miniMapView;
	}

	useBalance(): void {
		this.table?.start();
	}

	useIdeas(): void {
		this.ideas?.start();
	}

	/** Ends an idea generator session: the avatar can walk again. */
	closeIdeas(): void {
		if (!this.ideas?.isBusy) {
			return;
		}

		this.ideas.setBusy(false);
		this.avatar?.resume();
	}

	/** The furniture sorted against the avatar, as it stands this frame, for the cat to be sorted against it too. */
	private sortedItems(): SortedItem[] {
		const items: SortedItem[] = [];
		const add = (image: Phaser.GameObjects.Image, baseY: number, left = image.x, right = image.x + image.width): void => {
			items.push({ left, right, top: image.y, baseY, depth: image.depth });
		};

		for (const sort of [this.treeSort, this.totemSort, this.fountainSort, this.bubblesSort, this.kiteSort, this.telescopeSort, this.fridgeSort, ...this.lampSorts, this.swingSort, this.ideasSort, this.sewingSort, this.boardSort, this.pegboardSort, this.mannequinSort, this.lightSort]) {
			if (sort) {
				add(sort.image, sort.baseY);
			}
		}

		for (const part of this.tableSort) {
			add(part.image, part.baseY, part.left, part.right);
		}

		return items;
	}

	/** Ends a balance game session: the avatar can walk again. */
	closeBalance(): void {
		if (!this.table?.isBusy) {
			return;
		}

		this.table.setBusy(false);
		this.avatar?.resume();
	}

	/**
	 * Draws the marble run kept in the browser on the map's pegboard, small: the rails as bars in their colours, and each piece
	 * as a few coloured pixels in its shape, turned as built.
	 */
	private drawRun(): void {
		const target = this.pegboardRun;

		if (!target) {
			return;
		}

		const run = readRun() ?? sampleRun();
		const graphics = target.graphics;
		const at = (x: number, y: number): Phaser.Math.Vector2 => new Phaser.Math.Vector2(target.x + x * PEGBOARD_SPACING, target.y + y * PEGBOARD_SPACING);
		graphics.clear();

		for (const rail of run.rails) {
			const from = at(rail.from.column + 1, rail.from.row + 1);
			const to = at(rail.to.column + 1, rail.to.row + 1);
			graphics.lineStyle(4, 0x0d0e12, 1);
			graphics.lineBetween(from.x, from.y, to.x, to.y);
			graphics.lineStyle(2, railColor(rail.color).map, 1);
			graphics.lineBetween(from.x, from.y, to.x, to.y);
		}

		for (const piece of run.pieces) {
			const angle = (piece.turn * Math.PI) / 4;
			const cos = Math.cos(angle);
			const sin = Math.sin(angle);
			const place = (x: number, y: number): Phaser.Math.Vector2 => at(piece.column + 1 + x * cos - y * sin, piece.row + 1 + x * sin + y * cos);
			const shape = (color: number, points: [number, number][]): void => {
				graphics.fillStyle(color, 1);
				graphics.fillPoints(points.map(([x, y]) => place(x, y)), true);
			};
			const dot = (color: number, x: number, y: number, radius: number): void => {
				const centre = place(x, y);
				graphics.fillStyle(0x0d0e12, 1);
				graphics.fillCircle(centre.x, centre.y, radius * PEGBOARD_SPACING + 0.6);
				graphics.fillStyle(color, 1);
				graphics.fillCircle(centre.x, centre.y, radius * PEGBOARD_SPACING);
			};

			if (piece.kind === 'funil') {
				shape(0xe2363a, [[-1.2, -0.9], [1.2, -0.9], [0.32, 0.15], [0.32, 0.9], [-0.32, 0.9], [-0.32, 0.15]]);
			} else if (piece.kind === 'copinho') {
				shape(0x0254ff, [[-0.75, -0.6], [0.75, -0.6], [0.55, 0.7], [-0.55, 0.7]]);
			} else if (piece.kind === 'sino') {
				dot(bellNote(piece.note).map, 0, 0, 0.6);
			} else if (piece.kind === 'xilofone') {
				[0xe2363a, 0xfad01d, 0x2a9d4b, 0x0254ff].forEach((color, bar) => {
					const left = -1.15 + bar * 0.6;
					const top = -0.68 + bar * 0.15;
					shape(color, [[left, top], [left + 0.5, top], [left + 0.5, 0.68], [left, 0.68]]);
				});
			} else {
				const from = place(-1.5, 0);
				const to = place(1.5, 0);
				graphics.lineStyle(1, 0xe2363a, 1);
				graphics.lineBetween(from.x, from.y, to.x, to.y);
				dot(0xdda56a, -1.5, 0, 0.26);
				dot(0xdda56a, 1.5, 0, 0.26);
			}
		}
	}

	useNoticeBoard(): void {
		this.noticeBoard?.start();
	}

	/** Ends a notes session: the board shows the notes as left, and the avatar can walk again. */
	closeNoticeBoard(): void {
		this.drawNotes();

		if (!this.noticeBoard?.isBusy) {
			return;
		}

		this.noticeBoard.setBusy(false);
		this.avatar?.resume();
	}

	/** Draws a small post-it on the board, where it was left, for each note kept in the browser: its colour and side, its lines of text and a pin. */
	private drawNotes(): void {
		const sort = this.boardSort;

		if (!sort) {
			return;
		}

		const notes = readNotes() ?? sampleNotes();
		const graphics = sort.notes;
		graphics.clear();
		// In the kept order, so the last note is on top, as on the editor's board.
		for (const note of notes) {
			const x = sort.cork.x + note.x;
			const y = sort.cork.y + note.y;
			graphics.fillStyle(0x0d0e12, 1);
			const size = note.size;
			graphics.fillRect(x, y, size, size);
			graphics.fillStyle(Phaser.Display.Color.HexStringToColor(NOTE_COLORS[note.color].color).color, 1);
			graphics.fillRect(x + 1, y + 1, size - 2, size - 2);
			// A gray line of text every other pixel, as many as the post-it holds, every other one shorter.
			graphics.fillStyle(0x5a5862, 1);

			for (let line = 3, count = 0; line < size - 2; line += 2, count += 1) {
				graphics.fillRect(x + 2, y + line, size - 4 - (count % 2), 1);
			}

			graphics.fillStyle(0x6d18ff, 1);
			graphics.fillRect(x + Math.floor(size / 2), y, 1, 1);
		}
	}

	/** An item's tiles as one image at the item's place, for an item sorted against the avatar; null if none drew. */
	private itemImage(map: Phaser.Tilemaps.Tilemap, rect: StationRect, key: string): Phaser.GameObjects.Image | null {
		const textureKey = `item-${key}`;

		if (!this.textures.exists(textureKey)) {
			const canvas = document.createElement('canvas');
			canvas.width = rect.width;
			canvas.height = rect.height;
			const context = canvas.getContext('2d');

			if (!context || !drawItemTiles(map, rect, context)) {
				return null;
			}

			this.textures.addCanvas(textureKey, canvas);
		}

		const image = this.add.image(rect.x, rect.y, textureKey);
		image.setOrigin(0, 0);
		return image;
	}

	useTutorial(): void {
		this.tutorial?.start();
	}

	/** Ends the tutorial: the avatar can walk again. */
	closeTutorial(): void {
		if (!this.tutorial?.isBusy) {
			return;
		}

		this.tutorial.setBusy(false);
		this.avatar?.resume();
	}

	feedBirds(): void {
		this.birds?.station.start();
	}

	tossCoin(): void {
		this.fountain?.station.start();
	}

	smellFlowers(): void {
		this.flowers?.station.start();
	}

	useBubbles(): void {
		this.bubbles?.station.start();
	}

	useSwing(): void {
		if (this.swing?.riding) {
			this.swing.leave();
		} else {
			this.swing?.station.start();
		}
	}

	/** Ends a bubble archery session: the avatar can walk again. */
	closeBubbles(): void {
		this.bubbles?.close();
	}

	useKite(): void {
		this.kite?.station.start();
	}

	/** Ends a kite game session: the avatar can walk again. */
	closeKite(): void {
		this.kite?.close();
	}

	useTelescope(): void {
		this.telescope?.station.start();
	}

	/** Ends a constellation game session: the avatar can walk again. */
	closeTelescope(): void {
		this.telescope?.close();
	}

	useSwitch(): void {
		this.daySwitch?.station.start();
	}

	useFridge(): void {
		this.fridge?.station.start();
	}

	/** Closes the fridge's door: the avatar can walk again. */
	closeFridge(): void {
		this.fridge?.close();
	}

	/** Opens the block editor of the lamp the avatar stands by (only a near lamp starts). */
	useLamp(): void {
		this.lamps.forEach((lamp) => lamp.station.start());
	}

	/** Closes the lamp's block editor: the avatar can walk again and the lamp runs its program. */
	closeLamp(): void {
		this.lamps.forEach((lamp) => lamp.close());
	}

	lampsProgrammed(): boolean {
		return this.lamps.length > 0 && this.lamps.every((lamp) => lamp.programmed);
	}

	petCat(): void {
		this.cat?.station.start();
	}

	throwBall(): void {
		this.dog?.station.start();
	}

	/** Every station on a piece of furniture or in the garden; the cat is not one of them. */
	private furnitureStations(): Station[] {
		return [
			this.coffee?.station,
			this.computer,
			this.printer,
			this.tv?.station,
			this.easel?.station,
			...(this.easel?.hungViewers() ?? []),
			this.bench,
			this.cabinet,
			this.beats,
			this.sewing,
			this.mannequinGarment ? this.mannequinStation : undefined,
			this.lightTable,
			this.noticeBoard,
			this.pegboard,
			this.table,
			this.tutorial,
			this.tree?.station,
			this.birds?.station,
			this.fountain?.station,
			this.flowers?.station,
			this.bubbles?.station,
			this.swing?.station,
			this.kite?.station,
			this.telescope?.station,
			this.fridge?.station,
			...this.lamps.map((lamp) => lamp.station),
			this.daySwitch?.station,
		].filter((station) => station !== undefined);
	}

	/** Ends a module cards session: the avatar can walk again. */
	closeCabinet(): void {
		if (!this.cabinet?.isBusy) {
			return;
		}

		this.cabinet.setBusy(false);
		this.avatar?.resume();
	}

	closeEasel(): void {
		this.easel?.close();
	}

	paintEasel(image: string | null): void {
		saveEasel(image);
		this.easel?.setPainting(image);
	}

	hangPainting(slot: number, image: string): void {
		saveWallPainting(slot, image);
		this.easel?.hang(slot, image);
		this.reportPainting();
	}

	viewPainting(): void {
		// Only the painting the avatar stands in front of is near; the others ignore the start.
		this.easel?.hungViewers().forEach((viewer) => viewer.start());
		this.cornerPaintings.forEach((station) => station.start());
	}

	closePainting(): void {
		this.easel?.closeView();
		const shown = this.cornerPaintings.find((station) => station.isBusy);

		if (shown) {
			shown.setBusy(false);
			this.avatar?.resume();
		}
	}

	/** Reports the painting shown large, or else the one the avatar stands in front of; changes only. */
	private reportPainting(): void {
		const busy = this.artworks.find(({ station }) => this.paintingStates.get(station)?.busy);
		const near = this.artworks.find(({ station }) => this.paintingStates.get(station)?.near);
		const art = (busy ?? near)?.art() ?? null;
		const state = { near: near !== undefined, busy: busy !== undefined };
		// The image too: a painting hung again at the same spot replaces the one reported.
		const report = `${state.near}:${state.busy}:${art?.name}:${art?.image}`;

		if (report === this.paintingReport) {
			return;
		}

		this.paintingReport = report;
		this.hooks.onPaintingChange?.(state, art);
	}

	/**
	 * Puts a knit top on the mannequin, replacing the one it wore. The editor has already kept it in the browser. A
	 * top the avatar wore from the mannequin goes back with it: the avatar wears its own clothes again.
	 */
	dressMannequin(image: string): void {
		if (this.shirtWorn) {
			this.takeOffShirt();
		}

		this.hangGarment(image);
	}

	useLight(): void {
		this.lightTable?.start();
	}

	/** Ends a light table session: the avatar can walk again, and the panel shows the wall as it was left. */
	closeLight(): void {
		if (!this.lightTable?.isBusy) {
			return;
		}

		this.lightTable.setBusy(false);
		this.avatar?.resume();
		this.drawLightPanel();
	}

	/** Draws the light wall kept in the browser (or the first visit's three circles) onto the table's panel. */
	private drawLightPanel(): void {
		const texture = this.textures.get('light-panel') as Phaser.Textures.CanvasTexture;

		if (!texture || !('getContext' in texture)) {
			return;
		}

		drawLightPixels(texture.getContext(), LIGHT_PANEL.width, LIGHT_PANEL.height, readLight() ?? sampleShapes());
		texture.refresh();
	}

	useMannequin(): void {
		this.mannequinStation?.start();
	}

	/** The avatar puts on the mannequin's knit top, and the mannequin stands bare. Kept between visits. */
	private wearShirt(): void {
		const garment = this.mannequinGarment;
		const avatar = this.avatar;

		if (!garment || !avatar) {
			return;
		}

		this.shirtWorn = true;
		setShirtWorn(true);
		this.garment?.setVisible(false);
		this.hooks.onMannequinChange?.(this.mannequinState, true);
		const { manifest, palette, config, assetUrl } = this.participant;
		composeWithShirt(manifest, palette, config, assetUrl, garment)
			.then((sheet) => {
				// Given back, or another top dressed, while it was being drawn: leave the avatar as it is now.
				if (this.sys.isActive() && this.shirtWorn && this.mannequinGarment === garment) {
					avatar.setSheet(sheet);
				}
			})
			.catch((error: unknown) => {
				console.error('Could not dress the avatar in the knit top.', error);
			});
	}

	/** The avatar gives the knit top back to the mannequin and wears its own clothes again. */
	private takeOffShirt(): void {
		this.shirtWorn = false;
		setShirtWorn(false);
		this.garment?.setVisible(true);
		this.avatar?.setSheet(null);
		this.hooks.onMannequinChange?.(this.mannequinState, false);
	}

	/** Shows a knit top on the mannequin (hidden while the avatar wears it). */
	private hangGarment(image: string): void {
		const spot = this.mannequin;

		if (!spot) {
			return;
		}

		this.mannequinGarment = image;

		this.garmentTextures += 1;
		const key = `mannequin-garment-${this.garmentTextures}`;
		this.textures.once(`addtexture-${key}`, () => {
			if (!this.sys.isActive()) {
				return;
			}

			const old = this.garment?.texture.key;

			if (!this.garment) {
				this.garment = this.add.image(spot.x + GARMENT_ON_MANNEQUIN.x, spot.y + GARMENT_ON_MANNEQUIN.y, key);
				this.garment.setOrigin(0, 0);
				this.garment.setDepth(this.garmentDepth);
			} else {
				this.garment.setTexture(key);
			}

			this.garment.setDisplaySize(GARMENT.width, GARMENT.height);
			this.garment.setVisible(!this.shirtWorn);

			if (old && old !== key && this.textures.exists(old)) {
				this.textures.remove(old);
			}
		});
		this.textures.addBase64(key, image);
	}

	useTv(): void {
		this.tv?.station.start();
	}

	closeTv(): void {
		this.tv?.standUp();
	}

	cutLaser(cut: LaserCut): void {
		this.laser?.cut(cut);
	}

	print3d(job: PrintJob): void {
		this.printer3d?.print(job);
	}

	private mountRooms(mapData: unknown, worldWidth: number, worldHeight: number): RoomCatalog {
		const catalog = readRoomCatalog(mapData, this.participant.manifest.directionOrder);

		for (const issue of catalog.unsupported) {
			console.warn(`Unsupported room object ${issue.name} (${issue.id}): ${issue.reason}`);
		}

		for (const warning of catalog.warnings) {
			console.warn(warning);
		}

		const camera = this.cameraControl;
		const avatar = this.avatar;

		if (!camera || !avatar) {
			throw new Error('The makerspace camera is not ready.');
		}

		this.spatial = new SpatialNavigator(
			catalog,
			readCollisions(mapData).rects,
			worldWidth,
			worldHeight,
			camera,
			avatar,
			this.hooks.onCover,
			(view) => {
				if (view.mode === 'room') {
					this.game.canvas.style.cursor = '';
				}

				const rooms = catalog.indoor.map((room) => room.title);

				if (rooms.includes(view.place)) {
					this.hooks.onRoomVisit?.(view.place, rooms);
				}

				this.hooks.onSpatialChange(view);
			},
			avatar.spawn,
		);
		const pose = avatar.pose();
		this.spatial.seed(pose.x, pose.y, this.time.now);
		this.registerSpatial(this.spatial);
		return catalog;
	}

	private fail(detail: string): void {
		if (this.failed) {
			return;
		}

		this.failed = true;
		this.hooks.onError(detail);
	}

	/**
	 * Repeats the ground tile at the map's top-left corner far beyond the map on every side, under all layers,
	 * so wherever the screen is wider or taller than the map it shows grass instead of the camera background.
	 * The repeat starts on the map's own grid, so the edge has no seam.
	 */
	private drawSurroundings(map: Phaser.Tilemaps.Tilemap, worldWidth: number, worldHeight: number): void {
		const groundLayer = map.getTileLayerNames()[0];
		const tile = groundLayer ? map.getTileAt(0, 0, false, groundLayer) : null;
		const tileset = tile?.tileset;

		if (!tile || !tileset) {
			return;
		}

		const coordinates = tileset.getTileTextureCoordinates(tile.index) as { x: number; y: number } | null;
		const source = tileset.image?.getSourceImage() as CanvasImageSource | undefined;

		if (!coordinates || !source) {
			return;
		}

		const key = 'map-surroundings';

		if (!this.textures.exists(key)) {
			const texture = this.textures.createCanvas(key, tileset.tileWidth, tileset.tileHeight);

			if (!texture) {
				return;
			}

			texture.getContext().drawImage(source, coordinates.x, coordinates.y, tileset.tileWidth, tileset.tileHeight, 0, 0, tileset.tileWidth, tileset.tileHeight);
			texture.refresh();
		}

		// Several map sizes on every side cover any screen shape at the fitted zoom.
		const margin = Math.ceil((Math.max(worldWidth, worldHeight) * 4) / tileset.tileWidth) * tileset.tileWidth;
		const grass = this.add.tileSprite(-margin, -margin, worldWidth + margin * 2, worldHeight + margin * 2, key);
		grass.setOrigin(0, 0);
		grass.setDepth(-11);
	}

	private drawSignage(): void {
		const cached = this.cache.tilemap.get('makerspace') as { data?: TiledMap } | undefined;
		const layers = cached?.data?.layers ?? [];
		const graphics = this.add.graphics();
		graphics.setDepth(1000);
		this.labels = [];
		this.labelResolution = 1;

		for (const layer of layers) {
			if (layer.type !== 'objectgroup' || layer.visible === false || !layer.objects) {
				continue;
			}

			for (const object of layer.objects) {
				if (object.visible === false || !object.text?.text) {
					continue;
				}

				this.drawLabel(graphics, object, layer.color);
			}
		}
	}

	private drawLabel(graphics: Phaser.GameObjects.Graphics, object: TiledObject, layerColor: string | undefined): void {
		const text = object.text;
		const content = text?.text;

		if (!text || !content) {
			return;
		}

		const x = Math.round(object.x);
		const y = Math.round(object.y);
		const width = Math.round(object.width);
		const height = Math.round(object.height);
		const ink = hexColor(text.color ?? '#0D0E12');
		const left = x - LABEL_STROKE;
		const top = y - LABEL_STROKE;
		const outerWidth = width + LABEL_STROKE * 2;
		const outerHeight = height + LABEL_STROKE * 2;

		graphics.fillStyle(ink, 1);
		graphics.fillRect(left + LABEL_SHADOW, top + LABEL_SHADOW, outerWidth, outerHeight);
		graphics.fillRect(left, top, outerWidth, outerHeight);

		if (layerColor) {
			graphics.fillStyle(hexColor(layerColor), 1);
			graphics.fillRect(x, y, width, height);
		}

		const originX = origin(text.halign, 'center');
		const originY = origin(text.valign, 'center');
		const label = this.add.text(x + width * originX, y + height * originY, content, {
			fontFamily: text.fontfamily ?? 'sans-serif',
			fontSize: `${text.pixelsize ?? 16}px`,
			fontStyle: text.bold ? 'bold' : 'normal',
			color: text.color ?? '#0D0E12',
			align: text.halign ?? 'left',
			resolution: 1,
			wordWrap: text.wrap ? { width } : undefined,
		});

		label.setOrigin(originX, originY);
		label.setDepth(1001);
		this.labels.push(label);

		if (object.rotation) {
			label.setAngle(object.rotation);
		}
	}
}

function readTokenColor(element: HTMLElement, token: string): number | undefined {
	const raw = getComputedStyle(element).getPropertyValue(token).trim();

	if (!raw.startsWith('#')) {
		return undefined;
	}

	const value = Number.parseInt(raw.slice(1), 16);
	return Number.isFinite(value) ? value : undefined;
}

export function createMakerspaceGame(
	parent: HTMLElement,
	manifest: MapManifest,
	participant: ParticipantAvatar,
	hooks: MapHooks,
): MakerspaceSession {
	let camera: MapCamera | undefined;
	let avatar: AvatarPresence | undefined;
	let spatial: SpatialNavigator | undefined;
	let coffee: CoffeeStation | undefined;
	let computer: Station | undefined;
	const scene = new MakerspaceScene(
		manifest,
		participant,
		hooks,
		(created) => {
			camera = created;
		},
		(created) => {
			avatar = created;
		},
		(created) => {
			spatial = created;
		},
		(created) => {
			coffee = created;
		},
		(created) => {
			computer = created;
		},
	);
	const background = readTokenColor(parent, '--color-purple');
	const game = new Phaser.Game({
		type: Phaser.AUTO,
		parent,
		width: Math.max(1, parent.clientWidth),
		height: Math.max(1, parent.clientHeight),
		backgroundColor: background,
		pixelArt: true,
		banner: false,
		audio: { noAudio: true },
		input: {
			// Phaser enables touch only after a device probe. Force it so pinch and drag work on touch screens.
			touch: true,
			activePointers: 2,
			mouse: {
				preventDefaultWheel: true,
			},
		},
		scale: {
			mode: Phaser.Scale.RESIZE,
			autoCenter: Phaser.Scale.NO_CENTER,
		},
		scene,
	});

	let covered = false;
	// Phaser sleeps while the browser tab is hidden and wakes when it shows again; under a dialog it goes back to sleep.
	const onVisible = (): void => {
		if (covered) {
			game.loop.sleep();
		}
	};
	game.events.on(Phaser.Core.Events.VISIBLE, onVisible);

	return {
		zoomIn: () => camera?.zoomIn(),
		zoomOut: () => camera?.zoomOut(),
		fitMap: () => spatial?.showOverview(),
		listRooms: () => spatial?.roomList() ?? [],
		goToRoom: (room) => spatial?.goToRoom(room),
		goToGarden: () => spatial?.goToGarden(),
		miniMap: () => scene.miniMap(),
		getAvatarPose: () => avatar?.pose() ?? null,
		drinkCoffee: () => coffee?.station.start(),
		cutLaser: (cut) => scene.cutLaser(cut),
		print3d: (job) => scene.print3d(job),
		useTv: () => scene.useTv(),
		useEasel: () => scene.useEasel(),
		closeEasel: () => scene.closeEasel(),
		useBench: () => scene.useBench(),
		closeBench: () => scene.closeBench(),
		goToBench: () => scene.goToBench(),
		useCabinet: () => scene.useCabinet(),
		closeCabinet: () => scene.closeCabinet(),
		useBeats: () => scene.useBeats(),
		closeBeats: () => scene.closeBeats(),
		useEmbroidery: () => scene.useEmbroidery(),
		useLight: () => scene.useLight(),
		closeLight: () => scene.closeLight(),
		closeEmbroidery: () => scene.closeEmbroidery(),
		usePrinter: () => scene.usePrinter(),
		closePrinter: () => scene.closePrinter(),
		useNoticeBoard: () => scene.useNoticeBoard(),
		closeNoticeBoard: () => scene.closeNoticeBoard(),
		useMarble: () => scene.useMarble(),
		closeMarble: () => scene.closeMarble(),
		useBalance: () => scene.useBalance(),
		useIdeas: () => scene.useIdeas(),
		closeIdeas: () => scene.closeIdeas(),
		closeBalance: () => scene.closeBalance(),
		useTutorial: () => scene.useTutorial(),
		closeTutorial: () => scene.closeTutorial(),
		useTree: () => scene.useTree(),
		feedBirds: () => scene.feedBirds(),
		tossCoin: () => scene.tossCoin(),
		smellFlowers: () => scene.smellFlowers(),
		useBubbles: () => scene.useBubbles(),
		closeBubbles: () => scene.closeBubbles(),
		useSwing: () => scene.useSwing(),
		useKite: () => scene.useKite(),
		closeKite: () => scene.closeKite(),
		useTelescope: () => scene.useTelescope(),
		closeTelescope: () => scene.closeTelescope(),
		useSwitch: () => scene.useSwitch(),
		useFridge: () => scene.useFridge(),
		closeFridge: () => scene.closeFridge(),
		useLamp: () => scene.useLamp(),
		closeLamp: () => scene.closeLamp(),
		lampsProgrammed: () => scene.lampsProgrammed(),
		petCat: () => scene.petCat(),
		throwBall: () => scene.throwBall(),
		paintEasel: (image) => scene.paintEasel(image),
		hangPainting: (slot, image) => scene.hangPainting(slot, image),
		dressMannequin: (image) => scene.dressMannequin(image),
		useMannequin: () => scene.useMannequin(),
		viewPainting: () => scene.viewPainting(),
		closePainting: () => scene.closePainting(),
		closeTv: () => scene.closeTv(),
		useComputer: () => computer?.start(),
		closeComputer: () => {
			if (!computer?.isBusy) {
				return;
			}

			computer.setBusy(false);
			avatar?.resume();
		},
		setCovered: (value) => {
			if (value === covered) {
				return;
			}

			covered = value;

			if (covered) {
				game.loop.sleep();
			} else if (!document.hidden) {
				// Seamless: the scene's clock skips the time asleep, so a move in progress goes on where it was.
				game.loop.wake(true);
			}
		},
		destroy: () => {
			game.events.off(Phaser.Core.Events.VISIBLE, onVisible);
			camera?.stop();
			spatial?.destroy();
			coffee?.destroy();
			computer?.destroy();
			avatar?.destroy();
			game.destroy(true);
		},
	};
}
