/**
 * The beta kit modules offered on the electronics bench, from `design/eletronica/catalogo-modulos.md`.
 *
 * Every length is in millimetres, in the part's own frame: (0, 0) is the middle of the board and y grows down.
 * The boards are drawn from the KiCad outline (`beta_kit_unplugged_all`): a 42.8 × 49.6 mm body with an ear on
 * each side. The P2 jacks sit left of the middle, as on the boards.
 */

export type Family = 'energia' | 'entradas' | 'saidas' | 'acessorios';

/** Which way a jack's mouth faces, before the part is turned. */
export type Facing = 'up' | 'down';

export type JackDef = {
	id: string;
	/** The mouth of the jack, on the board's edge, where a plug goes in. */
	x: number;
	y: number;
	facing: Facing;
	/** A benjamim's plug goes into a jack; it is not one a cable can use. */
	plug?: boolean;
};

export type Art =
	| 'power'
	| 'push'
	| 'switch'
	| 'tilt'
	| 'contato'
	| 'pot'
	| 'ldr'
	| 'led'
	| 'buzzer'
	| 'motor'
	| 'vibracao'
	| 'fada'
	| 'benjamim';

export type ModuleDef = {
	id: string;
	name: string;
	family: Family;
	art: Art;
	/** The big LED's colour, for the LED modules. */
	led?: string;
	jacks: JackDef[];
	/** Half the width and half the height of the drawing, for framing and drop placement. */
	halfWidth: number;
	halfHeight: number;
};

export const FAMILIES: { id: Family; title: string }[] = [
	{ id: 'energia', title: 'Energia' },
	{ id: 'entradas', title: 'Entradas' },
	{ id: 'saidas', title: 'Saídas' },
	{ id: 'acessorios', title: 'Acessórios' },
];

/** The board body: 42.8 × 49.6 mm. */
export const BODY = { width: 42.8, height: 49.6 };
/** The ears reach 13.2 mm past each side of the body. */
export const EAR = 13.2;
/** The jacks stand 8.9 mm left of the middle, and their mouth 2.2 mm past the board edge. */
const JACK_X = -8.9;
const JACK_Y = BODY.height / 2 + 2.2;

const BOARD = { halfWidth: BODY.width / 2 + EAR, halfHeight: JACK_Y };

/** Inputs take the signal in through the bottom jack and pass it on through the top one. */
const INPUT_JACKS: JackDef[] = [
	{ id: 'in', x: JACK_X, y: JACK_Y, facing: 'down' },
	{ id: 'out', x: JACK_X, y: -JACK_Y, facing: 'up' },
];
/** Outputs have one jack, at the bottom. */
const OUTPUT_JACKS: JackDef[] = [{ id: 'in', x: JACK_X, y: JACK_Y, facing: 'down' }];

/** The Energia board (KiCad): a narrow body that carries two AA cells, with short ears. */
export const POWER_BODY = { width: 32, height: 70.3 };
/** The Energia's ears reach 8.8 mm past each side. */
export const POWER_EAR = 8.8;
/** The benjamim: a plug below and two sockets on top. */
export const BENJAMIM_BODY = { width: 16, height: 14 };

function input(id: string, name: string, art: Art): ModuleDef {
	return { id, name, family: 'entradas', art, jacks: INPUT_JACKS, ...BOARD };
}

function output(id: string, name: string, art: Art, led?: string): ModuleDef {
	return { id, name, family: 'saidas', art, led, jacks: OUTPUT_JACKS, ...BOARD };
}

export const MODULES: ModuleDef[] = [
	{
		id: 'power',
		name: 'Energia',
		family: 'energia',
		art: 'power',
		jacks: [{ id: 'out', x: -7, y: -(POWER_BODY.height / 2 + 2.2), facing: 'up' }],
		halfWidth: POWER_BODY.width / 2 + POWER_EAR,
		halfHeight: POWER_BODY.height / 2 + 2.2,
	},
	input('push', 'Push', 'push'),
	input('switch', 'Switch', 'switch'),
	input('inclinacao', 'Sensor de Inclinação', 'tilt'),
	input('contato', 'Sensor Contato', 'contato'),
	input('potenciometro', 'Potenciômetro', 'pot'),
	input('ldr', 'LDR', 'ldr'),
	output('led-branco', 'LED Branco', 'led', '#FFFFFF'),
	output('led-vermelho', 'LED Vermelho', 'led', '#E2363A'),
	output('led-verde', 'LED Verde', 'led', '#2A9D4B'),
	output('led-azul', 'LED Azul', 'led', '#0254FF'),
	output('led-amarelo', 'LED Amarelo', 'led', '#FAD01D'),
	output('buzzer', 'Buzzer', 'buzzer'),
	output('motor-dc', 'Motor DC', 'motor'),
	output('motor-vibracao', 'Motor de Vibração', 'vibracao'),
	output('fio-de-fada', 'Fio de Fada', 'fada'),
	{
		id: 'benjamim',
		name: 'Benjamim',
		family: 'acessorios',
		art: 'benjamim',
		jacks: [
			{ id: 'plug', x: 0, y: BENJAMIM_BODY.height / 2 + 8, facing: 'down', plug: true },
			{ id: 'a', x: -4, y: -BENJAMIM_BODY.height / 2, facing: 'up' },
			{ id: 'b', x: 4, y: -BENJAMIM_BODY.height / 2, facing: 'up' },
		],
		halfWidth: BENJAMIM_BODY.width / 2,
		halfHeight: BENJAMIM_BODY.height / 2 + 8,
	},
];

const BY_ID = new Map(MODULES.map((module) => [module.id, module]));

export function moduleDef(id: string): ModuleDef | undefined {
	return BY_ID.get(id);
}
