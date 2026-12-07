import type { Art } from './catalog';

/**
 * Where the module cards' callout arrows point, per drawing (`ModuleArt`), in the drawing's millimetres from the
 * board's middle, and whether the label sits in the row above the drawing or below it. The cards' Markdown names a
 * spot by its id in its “Partes” list; a name missing here is left out.
 */
export type Spot = { x: number; y: number; row: 'top' | 'bottom' };

const IN_JACK: Spot = { x: -8.9, y: 21, row: 'bottom' };
const OUT_JACK: Spot = { x: -8.9, y: -21, row: 'top' };
const BLUE_LED: Spot = { x: -2.9, y: 20.3, row: 'bottom' };
const YELLOW_LED: Spot = { x: -2.9, y: -20.3, row: 'top' };

const INPUT = { 'entrada-p2': IN_JACK, 'saida-p2': OUT_JACK, 'led-azul': BLUE_LED, 'led-amarelo': YELLOW_LED };
const OUTPUT = { 'entrada-p2': IN_JACK, 'led-azul': BLUE_LED };

export const SPOTS: Record<Art, Record<string, Spot>> = {
	power: {
		'saida-p2': { x: -7, y: -33, row: 'top' },
		'led-azul': { x: -1.5, y: -32.4, row: 'top' },
		chave: { x: 8, y: -24.2, row: 'top' },
		pilhas: { x: -7, y: 8, row: 'bottom' },
	},
	push: { ...INPUT, botao: { x: 4, y: -4.2, row: 'top' } },
	switch: { ...INPUT, chave: { x: 4, y: -2.2, row: 'top' } },
	shake: { ...INPUT, botao: { x: 7, y: -2.6, row: 'top' } },
	contato: { ...INPUT, pads: { x: 28.3, y: -6.3, row: 'top' } },
	pot: { ...INPUT, giro: { x: 4, y: -6.2, row: 'top' } },
	ldr: { ...INPUT, sensor: { x: 3.8, y: -6.8, row: 'top' } },
	led: { ...OUTPUT, led: { x: 4, y: -10.8, row: 'top' } },
	buzzer: { ...OUTPUT, buzzer: { x: 4.6, y: -9, row: 'top' } },
	motor: {
		...OUTPUT,
		eixo: { x: 1, y: -33, row: 'top' },
		trava: { x: 9.6, y: 16.2, row: 'bottom' },
	},
	vibracao: { ...OUTPUT, motor: { x: 4.2, y: -8.6, row: 'top' } },
	fada: {
		...OUTPUT,
		cordao: { x: 13, y: -32, row: 'top' },
		pads: { x: 8, y: -12, row: 'top' },
	},
	benjamim: {
		saidas: { x: -4, y: -4.4, row: 'top' },
		plugue: { x: 1.4, y: 12, row: 'bottom' },
	},
};

/** How far each drawing reaches above and below the board's middle, in millimetres: the label rows sit past it. */
const BOARD_EXTENT = { top: -27, bottom: 27 };

export const EXTENTS: Record<Art, { top: number; bottom: number }> = {
	power: { top: -37.4, bottom: 36.6 },
	push: BOARD_EXTENT,
	switch: BOARD_EXTENT,
	shake: BOARD_EXTENT,
	contato: BOARD_EXTENT,
	pot: BOARD_EXTENT,
	ldr: BOARD_EXTENT,
	led: BOARD_EXTENT,
	buzzer: BOARD_EXTENT,
	motor: { top: -43.4, bottom: 27 },
	vibracao: BOARD_EXTENT,
	fada: { top: -38.4, bottom: 27 },
	benjamim: { top: -7, bottom: 16 },
};
