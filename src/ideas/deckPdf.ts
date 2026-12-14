/**
 * The idea generator's deck as a printable PDF, made in the browser with no library: every card of the three decks,
 * nine to an A4 sheet in a centred 3 × 3 grid of playing-card size (63 × 88 mm), each sheet of fronts followed by a
 * sheet of backs. The backs are all the same and the grid is centred, so a sheet of backs lines up behind its fronts
 * whichever way the paper is turned for the second side. Each page is drawn on a canvas, with the page's fonts, and
 * embedded as a JPEG image filling the page.
 */

import { DECKS, type Deck } from './ideaLists';

const MM_PER_INCH = 25.4;
/** Pixels per inch of the page images. */
const DPI = 240;
const PAGE = { width: 210, height: 297 };
const CARD = { width: 63, height: 88 };
const GRID = { columns: 3, rows: 3 };
const PER_SHEET = GRID.columns * GRID.rows;

/** The PDF's pages: the fronts on the odd ones (1, 3, …) and the backs on the even ones (2, 4, …). */
export function deckPages(): { fronts: number[]; backs: number[] } {
	const sheets = Math.ceil(DECKS.reduce((count, deck) => count + deck.cards.length, 0) / PER_SHEET);
	const fronts = Array.from({ length: sheets }, (_, index) => index * 2 + 1);
	return { fronts, backs: fronts.map((page) => page + 1) };
}
/** Cut marks: how long, and how far from the grid they start. */
const MARK = { length: 5, gap: 1.5 };
/** The card's frame inside its cut line, so a cut a little off does not show on the drawing. */
const INSET = 3.5;

const INK = '#0D0E12';
const WHITE = '#FFFFFF';
const GUIDE = '#C9CCD3';

/** How a deck is printed: its colours, and how heavy the card's frame is (millimetres). */
type DeckStyle = {
	/** The frame and the line under the band. */
	frame: string;
	stroke: number;
	bands: Record<Deck['id'], string>;
	/** The category's name on its band, the card's word, the small line at the foot. */
	title: string;
	word: string;
	foot: string;
	/** The back: its fill (null leaves the paper white), its inner line and its question mark. */
	back: string | null;
	backLine: string;
	mark: string;
};

/** In colour: the categories' red, blue and green, ink lines, purple backs with a yellow question mark. */
const COLOUR: DeckStyle = {
	frame: INK,
	stroke: 0.8,
	bands: { material: '#E2363A', modulo: '#0254FF', objetivo: '#2E9E57' },
	title: WHITE,
	word: INK,
	foot: '#5A5862',
	back: '#6D18FF',
	backLine: WHITE,
	mark: '#FAD01D',
};

/**
 * To save toner: light greys, each category a step darker (from very light to a mid grey), titles and words in dark
 * grey rather than black, thin grey lines, and backs left white with only a grey line and question mark.
 */
const SAVER: DeckStyle = {
	frame: '#9A98A2',
	stroke: 0.4,
	bands: { material: '#EDEDF1', modulo: '#DCDCE3', objetivo: '#C9C9D2' },
	title: '#3E3C44',
	word: '#3E3C44',
	foot: '#9A98A2',
	back: null,
	backLine: '#C9C9D2',
	mark: '#B4B4BE',
};

type Card = { deck: Deck; word: string };

const px = (mm: number) => (mm / MM_PER_INCH) * DPI;

/** Where the grid starts on the page, in millimetres: centred both ways. */
function gridOrigin(): { x: number; y: number } {
	return {
		x: (PAGE.width - CARD.width * GRID.columns) / 2,
		y: (PAGE.height - CARD.height * GRID.rows) / 2,
	};
}

function newPage(): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(px(PAGE.width));
	canvas.height = Math.round(px(PAGE.height));
	const context = canvas.getContext('2d')!;
	context.fillStyle = WHITE;
	context.fillRect(0, 0, canvas.width, canvas.height);
	return { canvas, context };
}

/** Short lines outside the grid on every cut, and a light line on each card's edge. */
function drawCutMarks(context: CanvasRenderingContext2D): void {
	const origin = gridOrigin();
	const right = origin.x + CARD.width * GRID.columns;
	const bottom = origin.y + CARD.height * GRID.rows;
	context.strokeStyle = INK;
	context.lineWidth = px(0.2);
	context.beginPath();

	for (let column = 0; column <= GRID.columns; column += 1) {
		const x = px(origin.x + column * CARD.width);
		context.moveTo(x, px(origin.y - MARK.gap - MARK.length));
		context.lineTo(x, px(origin.y - MARK.gap));
		context.moveTo(x, px(bottom + MARK.gap));
		context.lineTo(x, px(bottom + MARK.gap + MARK.length));
	}

	for (let row = 0; row <= GRID.rows; row += 1) {
		const y = px(origin.y + row * CARD.height);
		context.moveTo(px(origin.x - MARK.gap - MARK.length), y);
		context.lineTo(px(origin.x - MARK.gap), y);
		context.moveTo(px(right + MARK.gap), y);
		context.lineTo(px(right + MARK.gap + MARK.length), y);
	}

	context.stroke();
}

/** Splits `text` into lines no wider than `width` at the context's font. */
function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
	const lines: string[] = [];
	let line = '';

	for (const word of text.split(' ')) {
		const next = line ? `${line} ${word}` : word;

		if (line && context.measureText(next).width > width) {
			lines.push(line);
			line = word;
		} else {
			line = next;
		}
	}

	if (line) {
		lines.push(line);
	}

	return lines;
}

function drawFront(context: CanvasRenderingContext2D, x: number, y: number, card: Card, style: DeckStyle): void {
	const left = px(x);
	const top = px(y);
	const width = px(CARD.width);
	const height = px(CARD.height);
	// The cut line.
	context.strokeStyle = GUIDE;
	context.lineWidth = px(0.2);
	context.strokeRect(left, top, width, height);
	// The frame, with the category's band on top.
	const inset = px(INSET);
	const frame = { x: left + inset, y: top + inset, width: width - inset * 2, height: height - inset * 2 };
	const band = px(13);
	const stroke = px(style.stroke);
	context.fillStyle = style.frame;
	context.fillRect(frame.x, frame.y, frame.width, frame.height);
	context.fillStyle = WHITE;
	context.fillRect(frame.x + stroke, frame.y + stroke, frame.width - stroke * 2, frame.height - stroke * 2);
	context.fillStyle = style.bands[card.deck.id];
	context.fillRect(frame.x + stroke, frame.y + stroke, frame.width - stroke * 2, band);
	context.fillStyle = style.frame;
	context.fillRect(frame.x, frame.y + stroke + band, frame.width, stroke);

	context.textAlign = 'center';
	context.textBaseline = 'middle';
	context.fillStyle = style.title;
	context.font = `700 ${px(3.6)}px Montserrat, sans-serif`;
	context.fillText(card.deck.title.toUpperCase(), frame.x + frame.width / 2, frame.y + stroke + band / 2);

	// The word, as large as fits: up to four lines across the frame.
	const room = { width: frame.width - px(8), height: frame.height - band - px(18) };
	let size = px(8);
	let lines: string[] = [];

	for (; size > px(3.5); size -= px(0.25)) {
		context.font = `700 ${size}px Montserrat, sans-serif`;
		lines = wrap(context, card.word, room.width);

		if (lines.length * size * 1.2 <= room.height && lines.every((line) => context.measureText(line).width <= room.width)) {
			break;
		}
	}

	context.fillStyle = style.word;
	const middle = frame.y + stroke * 2 + band + (frame.height - band - stroke * 2 - px(8)) / 2;
	lines.forEach((line, index) => {
		context.fillText(line, frame.x + frame.width / 2, middle + (index - (lines.length - 1) / 2) * size * 1.2);
	});

	context.font = `400 ${px(2.6)}px Montserrat, sans-serif`;
	context.fillStyle = style.foot;
	context.fillText('gerador de ideias · beta kit', frame.x + frame.width / 2, frame.y + frame.height - px(5));
}

/**
 * The back, the same on every card: in colour purple to the cut with a white line inside and a yellow question mark;
 * to save toner, white with a light line and a grey question mark.
 */
function drawBack(context: CanvasRenderingContext2D, x: number, y: number, style: DeckStyle): void {
	const left = px(x);
	const top = px(y);
	const width = px(CARD.width);
	const height = px(CARD.height);

	if (style.back) {
		context.fillStyle = style.back;
		context.fillRect(left, top, width, height);
	} else {
		context.strokeStyle = GUIDE;
		context.lineWidth = px(0.2);
		context.strokeRect(left, top, width, height);
	}

	const inset = px(INSET + 1);
	context.strokeStyle = style.backLine;
	context.lineWidth = px(1);
	context.strokeRect(left + inset, top + inset, width - inset * 2, height - inset * 2);
	// Centred on its drawn shape, not on the font's line, so it sits in the middle whichever way the card is turned.
	context.textAlign = 'left';
	context.textBaseline = 'alphabetic';
	context.fillStyle = style.mark;
	context.font = `400 ${px(40)}px Virgil, cursive`;
	const mark = context.measureText('?');
	const markWidth = mark.actualBoundingBoxLeft + mark.actualBoundingBoxRight;
	const markHeight = mark.actualBoundingBoxAscent + mark.actualBoundingBoxDescent;
	context.fillText(
		'?',
		left + (width - markWidth) / 2 + mark.actualBoundingBoxLeft,
		top + (height - markHeight) / 2 + mark.actualBoundingBoxAscent,
	);
}

function jpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (!blob) {
					reject(new Error('Could not draw a page of the deck.'));
					return;
				}

				void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)));
			},
			'image/jpeg',
			0.92,
		);
	});
}

type PageImage = { data: Uint8Array; width: number; height: number };

/** A PDF whose every page is one JPEG filling an A4 sheet; `pages` are indices into `images`, so a page repeats for free. */
function pdfOfImages(images: PageImage[], pages: number[]): Blob {
	const encoder = new TextEncoder();
	const chunks: Uint8Array[] = [];
	const offsets: number[] = [];
	let length = 0;
	const push = (chunk: Uint8Array | string) => {
		const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
		chunks.push(bytes);
		length += bytes.length;
	};
	const object = (id: number, body: () => void) => {
		offsets[id] = length;
		push(`${id} 0 obj\n`);
		body();
		push('\nendobj\n');
	};
	const pageWidth = ((PAGE.width / MM_PER_INCH) * 72).toFixed(2);
	const pageHeight = ((PAGE.height / MM_PER_INCH) * 72).toFixed(2);
	// Objects: 1 catalog, 2 page tree, the images, then per page its page and content.
	const imageId = (index: number) => 3 + index;
	const pageId = (index: number) => 3 + images.length + index * 2;

	push('%PDF-1.4\n%âãÏÓ\n');
	object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
	object(2, () =>
		push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${pageId(index)} 0 R`).join(' ')}] >>`),
	);
	images.forEach((image, index) => {
		object(imageId(index), () => {
			push(
				`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.data.length} >>\nstream\n`,
			);
			push(image.data);
			push('\nendstream');
		});
	});
	pages.forEach((image, index) => {
		const id = pageId(index);
		const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Im0 Do Q`;
		object(id, () =>
			push(
				`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 ${imageId(image)} 0 R >> >> /Contents ${id + 1} 0 R >>`,
			),
		);
		object(id + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
	});
	const count = 3 + images.length + pages.length * 2;
	const xref = length;
	push(`xref\n0 ${count}\n0000000000 65535 f \n`);

	for (let id = 1; id < count; id += 1) {
		push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
	}

	push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
	return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

/**
 * Every card of the three decks, as a PDF: sheets of nine fronts, each followed by a sheet of nine backs; `saveToner`
 * (the “Preto e branco” button) prints them in light greys with white backs.
 */
export async function deckPdf(saveToner = false): Promise<Blob> {
	const style = saveToner ? SAVER : COLOUR;
	await Promise.all([
		document.fonts.load(`700 40px Montserrat`),
		document.fonts.load(`400 40px Montserrat`),
		document.fonts.load(`400 40px Virgil`),
	]);
	const cards: Card[] = DECKS.flatMap((deck) => deck.cards.map((word) => ({ deck, word })));
	const perSheet = PER_SHEET;
	const origin = gridOrigin();
	const at = (slot: number) => ({
		x: origin.x + (slot % GRID.columns) * CARD.width,
		y: origin.y + Math.floor(slot / GRID.columns) * CARD.height,
	});

	const back = newPage();

	for (let slot = 0; slot < perSheet; slot += 1) {
		drawBack(back.context, at(slot).x, at(slot).y, style);
	}

	drawCutMarks(back.context);
	// The sheet of backs is stored once and shown after every sheet of fronts.
	const images: PageImage[] = [{ data: await jpeg(back.canvas), width: back.canvas.width, height: back.canvas.height }];
	const pages: number[] = [];

	for (let start = 0; start < cards.length; start += perSheet) {
		const front = newPage();
		cards.slice(start, start + perSheet).forEach((card, slot) => drawFront(front.context, at(slot).x, at(slot).y, card, style));
		drawCutMarks(front.context);
		images.push({ data: await jpeg(front.canvas), width: front.canvas.width, height: front.canvas.height });
		pages.push(images.length - 1, 0);
	}

	return pdfOfImages(images, pages);
}
