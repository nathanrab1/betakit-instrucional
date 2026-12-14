/**
 * The idea generator's three decks: a material, a beta kit module and an objective, one card drawn at random from
 * each. The modules come from the electronics bench's catalog (its inputs and outputs), so the deck follows the kit.
 */

import { MODULES } from '../bench/catalog';

export type Deck = { id: 'material' | 'modulo' | 'objetivo'; title: string; cards: string[] };

const MATERIALS = [
	'papelão',
	'feltro',
	'garrafa PET',
	'tampinhas',
	'palitos de picolé',
	'retalhos de tecido',
	'rolos de papel higiênico',
	'CD velho',
	'lã',
	'EVA',
	'latinha',
	'canudos',
];

/** Each LED colour is its own module in the kit; the deck holds one LED card, so they do not crowd it. */
const MODULE_CARDS = [
	...new Set(
		MODULES.filter((module) => module.family === 'entradas' || module.family === 'saidas').map((module) =>
			module.art === 'led' ? 'LED' : module.name,
		),
	),
];

/** Read after "faça": “Com papelão e o módulo Buzzer, faça algo que voa.” */
const OBJECTIVES = [
	'algo que voa',
	'algo que brilha no escuro',
	'um instrumento musical',
	'um brinquedo para um gato',
	'um alarme contra monstros',
	'algo que dança',
	'um robô de estimação',
	'um chapéu que avisa quando chove',
	'uma caixa de segredos',
	'algo que acorda um dinossauro',
	'um jogo para dois',
	'uma luminária maluca',
];

export const DECKS: Deck[] = [
	{ id: 'material', title: 'material', cards: MATERIALS },
	{ id: 'modulo', title: 'módulo beta kit', cards: MODULE_CARDS },
	{ id: 'objetivo', title: 'objetivo', cards: OBJECTIVES },
];

/** A card from the deck at random, never the one drawn just before when the deck has another. */
export function drawCard(deck: Deck, previous: string | null): string {
	const choices = deck.cards.length > 1 ? deck.cards.filter((card) => card !== previous) : deck.cards;
	return choices[Math.floor(Math.random() * choices.length)];
}

/** The idea as one sentence. */
export function ideaSentence(material: string, module: string, objective: string): string {
	return `Com ${material} e o módulo ${module}, faça ${objective}.`;
}
