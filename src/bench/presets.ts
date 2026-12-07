import { moduleDef } from './catalog';
import type { Bench } from './geometry';

/**
 * Ready-made circuits for the bench, already wired. Three are a battery and one output (light, sound, movement);
 * the others add inputs: a push button, a light sensor, a potentiometer, a switch with a benjamim. They open with
 * the Energia switched off, for the participant to switch on. Positions are in millimetres, around the middle of the
 * bench.
 */
export type Preset = { id: string; name: string; description: string; bench: Bench };

const cable = (uid: string, a: [string, string], b: [string, string]) => ({
	uid,
	a: { part: a[0], jack: a[1] },
	b: { part: b[0], jack: b[1] },
});

export const PRESETS: Preset[] = [
	{
		id: 'luz',
		name: 'Luz',
		description: 'Energia → LED Branco',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -45, y: 10, rot: 0 },
				{ uid: 'led', type: 'led-branco', x: 35, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['led', 'in'])],
		},
	},
	{
		id: 'som',
		name: 'Som',
		description: 'Energia → Buzzer',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -45, y: 10, rot: 0 },
				{ uid: 'buzzer', type: 'buzzer', x: 35, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['buzzer', 'in'])],
		},
	},
	{
		id: 'movimento',
		name: 'Movimento',
		description: 'Energia → Motor DC',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -45, y: 10, rot: 0 },
				{ uid: 'motor', type: 'motor-dc', x: 35, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['motor', 'in'])],
		},
	},
	{
		id: 'botao-de-luz',
		name: 'Botão e LED',
		description: 'Energia → Push → LED Vermelho: acende enquanto aperta',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -90, y: 10, rot: 0 },
				{ uid: 'push', type: 'push', x: -10, y: 0, rot: 0 },
				{ uid: 'led', type: 'led-vermelho', x: 80, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['push', 'in']), cable('c2', ['push', 'out'], ['led', 'in'])],
		},
	},
	{
		id: 'luz-noturna',
		name: 'Sensor de luz e LED',
		description: 'Energia → LDR → LED Azul: acende no escuro',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -90, y: 10, rot: 0 },
				{ uid: 'ldr', type: 'ldr', x: -10, y: 0, rot: 0 },
				{ uid: 'led', type: 'led-azul', x: 80, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['ldr', 'in']), cable('c2', ['ldr', 'out'], ['led', 'in'])],
		},
	},
	{
		id: 'luz-regulavel',
		name: 'Luz regulável',
		description: 'Energia → Potenciômetro → LED Amarelo: o giro muda o brilho',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -90, y: 10, rot: 0 },
				{ uid: 'pot', type: 'potenciometro', x: -10, y: 0, rot: 0 },
				{ uid: 'led', type: 'led-amarelo', x: 80, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['pot', 'in']), cable('c2', ['pot', 'out'], ['led', 'in'])],
		},
	},
	{
		id: 'chave-de-luz-e-som',
		name: 'Chave de luz e som',
		description: 'Energia → Switch → benjamim → LED Vermelho e Buzzer',
		bench: {
			parts: [
				// The switch below with the benjamim on it; the LED and the buzzer above, one on each side.
				{ uid: 'energia', type: 'power', x: -70, y: 60, rot: 0 },
				{ uid: 'switch', type: 'switch', x: 10, y: 60, rot: 0 },
				{ uid: 'benjamim', type: 'benjamim', x: 0, y: 0, rot: 0, attach: { part: 'switch', jack: 'out' } },
				{ uid: 'led', type: 'led-vermelho', x: -40, y: -75, rot: 0 },
				{ uid: 'buzzer', type: 'buzzer', x: 73, y: -75, rot: 0 },
			],
			cables: [
				cable('c1', ['energia', 'out'], ['switch', 'in']),
				cable('c2', ['benjamim', 'a'], ['led', 'in']),
				cable('c3', ['benjamim', 'b'], ['buzzer', 'in']),
			],
		},
	},
];

/**
 * The circuit the module cards' “testar na bancada” opens for one module: Energia → the module for an output;
 * Energia → the input → LED Vermelho for an input; for the benjamim, Energia with a benjamim feeding a LED Vermelho
 * and a Buzzer; for Energia itself, Energia → LED Vermelho. Null for an unknown id.
 */
export function testPreset(moduleId: string): Preset | null {
	const def = moduleDef(moduleId);

	if (!def) {
		return null;
	}

	const name = `Testar ${def.name}`;

	if (def.family === 'saidas') {
		return {
			id: `testar-${def.id}`,
			name,
			description: `Energia → ${def.name}`,
			bench: {
				parts: [
					{ uid: 'energia', type: 'power', x: -45, y: 10, rot: 0 },
					{ uid: 'saida', type: def.id, x: 35, y: 0, rot: 0 },
				],
				cables: [cable('c1', ['energia', 'out'], ['saida', 'in'])],
			},
		};
	}

	if (def.family === 'entradas') {
		return {
			id: `testar-${def.id}`,
			name,
			description: `Energia → ${def.name} → LED Vermelho`,
			bench: {
				parts: [
					{ uid: 'energia', type: 'power', x: -90, y: 10, rot: 0 },
					{ uid: 'entrada', type: def.id, x: -10, y: 0, rot: 0 },
					{ uid: 'led', type: 'led-vermelho', x: 80, y: 0, rot: 0 },
				],
				cables: [cable('c1', ['energia', 'out'], ['entrada', 'in']), cable('c2', ['entrada', 'out'], ['led', 'in'])],
			},
		};
	}

	if (def.id === 'benjamim') {
		return {
			id: 'testar-benjamim',
			name,
			description: 'Energia → benjamim → LED Vermelho e Buzzer',
			bench: {
				parts: [
					// The benjamim plugs straight into the Energia; the LED and the buzzer stand above, one on each side.
					{ uid: 'energia', type: 'power', x: 0, y: 60, rot: 0 },
					{ uid: 'benjamim', type: 'benjamim', x: 0, y: 0, rot: 0, attach: { part: 'energia', jack: 'out' } },
					{ uid: 'led', type: 'led-vermelho', x: -50, y: -75, rot: 0 },
					{ uid: 'buzzer', type: 'buzzer', x: 63, y: -75, rot: 0 },
				],
				cables: [cable('c1', ['benjamim', 'a'], ['led', 'in']), cable('c2', ['benjamim', 'b'], ['buzzer', 'in'])],
			},
		};
	}

	return {
		id: 'testar-energia',
		name,
		description: 'Energia → LED Vermelho',
		bench: {
			parts: [
				{ uid: 'energia', type: 'power', x: -45, y: 10, rot: 0 },
				{ uid: 'led', type: 'led-vermelho', x: 35, y: 0, rot: 0 },
			],
			cables: [cable('c1', ['energia', 'out'], ['led', 'in'])],
		},
	};
}
