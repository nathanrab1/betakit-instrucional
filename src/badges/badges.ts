/**
 * The 20 badges of the Copa's fridge (`design/copa/propostas/1-insignias.png`): each is earned by doing something in the
 * makerspace for the first time, or by a challenge in one of its games, and shows on the fridge's door as a magnet of
 * its own shape. A badge may need several things done (`parts`); each part is marked once, wherever it happens.
 */

export type BadgePart =
	| 'coffee'
	| 'cat'
	| 'dog'
	| 'birds'
	| 'tree'
	| 'flowers'
	| 'coin'
	| 'rooms'
	| 'tutorial'
	| 'paint'
	| 'hang'
	| 'beat-download'
	| 'embroidery'
	| 'wear'
	| 'light'
	| 'tv'
	| 'ideas'
	| 'modules'
	| 'notes'
	| 'marble'
	| 'print3d'
	| 'laser'
	| 'bench'
	| 'loop'
	| 'bubbles-round3'
	| 'kite-60'
	| 'balance-8'
	| 'constellation'
	| 'lamps';

export type Badge = {
	id: string;
	/** Its name and how it is earned, as the fridge shows them (pt-BR). */
	name: string;
	how: string;
	parts: readonly BadgePart[];
	/** The magnet's main colour: the pixel the map's fridge shows for it once earned. */
	color: string;
};

/** In the order of the board and of the door; the magnets sheet (`public/badges/magnets.png`) has them in this order. */
export const BADGES: readonly Badge[] = [
	{ id: 'coffee', name: 'Cafezinho', how: 'tomar um café', parts: ['coffee'], color: '#E2363A' },
	{ id: 'animals', name: 'Amigo dos bichos', how: 'fazer carinho na gata, jogar bolinha para o cachorro e dar comida aos passarinhos', parts: ['cat', 'dog', 'birds'], color: '#D68C3E' },
	{ id: 'gardener', name: 'Jardineiro', how: 'regar a árvore e cheirar as flores', parts: ['tree', 'flowers'], color: '#2A9D4B' },
	{ id: 'wish', name: 'Desejo', how: 'jogar uma moedinha na fonte', parts: ['coin'], color: '#E8AA14' },
	{ id: 'explorer', name: 'Explorador', how: 'visitar todas as salas', parts: ['rooms'], color: '#0254FF' },
	{ id: 'first-steps', name: 'Primeiros passos', how: 'ver o tutorial até o fim', parts: ['tutorial'], color: '#162050' },
	{ id: 'artist', name: 'Artista', how: 'pintar um quadro e pendurar na parede', parts: ['paint', 'hang'], color: '#C9A46A' },
	{ id: 'dj', name: 'DJ', how: 'fazer uma batida e baixar', parts: ['beat-download'], color: '#3A3842' },
	{ id: 'sewing', name: 'Costura', how: 'bordar e vestir a blusa', parts: ['embroidery', 'wear'], color: '#F49AC1' },
	{ id: 'light', name: 'Luz', how: 'usar a mesa de luz', parts: ['light'], color: '#FAD01D' },
	{ id: 'gamer', name: 'Gamer', how: 'jogar videogame na TV', parts: ['tv'], color: '#9B6BE0' },
	{ id: 'ideas', name: 'Ideias', how: 'usar o gerador de ideias, as cartas de módulos e o mural de recados', parts: ['ideas', 'modules', 'notes'], color: '#FAD01D' },
	{ id: 'offline', name: 'Brincadeira offline', how: 'montar a pista de bolinha de gude e empilhar as 8 formas', parts: ['marble', 'balance-8'], color: '#7FC8F8' },
	{ id: 'fabrication', name: 'Fabricação digital', how: 'imprimir em 3D e cortar no laser', parts: ['print3d', 'laser'], color: '#0254FF' },
	{ id: 'circuit', name: 'Circuito', how: 'usar a bancada de eletrônica', parts: ['bench'], color: '#E2363A' },
	{ id: 'loop', name: 'Looping', how: 'dar um loop no balanço', parts: ['loop'], color: '#6D18FF' },
	{ id: 'archer', name: 'Arqueiro', how: 'chegar à rodada 3 das bolhas', parts: ['bubbles-round3'], color: '#E2363A' },
	{ id: 'kite', name: 'Pipa', how: 'deixar a pipa 30 segundos no ar', parts: ['kite-60'], color: '#FAD01D' },
	{ id: 'programmer', name: 'Programador', how: 'programar todas as luminárias', parts: ['lamps'], color: '#6D18FF' },
	{ id: 'astronomer', name: 'Astrônomo', how: 'guardar uma constelação no céu', parts: ['constellation'], color: '#FAD01D' },
];

/** The size of one magnet in the sheet, its shadow included (logical pixels). */
export const MAGNET_SIZE = 28;
