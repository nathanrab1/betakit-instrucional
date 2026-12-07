/**
 * Reads the module cards' Markdown (`src/editorial/eletronica/fichas-modulos.md`): a `# ` title and an intro, then
 * one `## <module id>` per card, each with `### ` sections of plain paragraphs. HTML comments are skipped. The
 * module's name, family and drawing come from the bench catalogue, not from this text.
 *
 * A `### Partes` section is not shown as text: its list lines, `- <spot>: <title> — <note>`, label the drawing's
 * parts with arrows. The spot names a place in `src/bench/moduleSpots.ts`; the note is optional.
 */
export type CardSection = { title: string; paragraphs: string[] };
export type CardPart = { spot: string; title: string; note: string };
export type ModuleCard = { id: string; sections: CardSection[]; parts: CardPart[] };

const PARTS_TITLE = 'Partes';

function parts(lines: string[]): CardPart[] {
	return lines
		.map((line) => /^\s*-\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(line))
		.filter((match) => match !== null)
		.map((match) => {
			const [title, note = ''] = match[2].split(/\s+—\s+/, 2);
			return { spot: match[1], title: title.trim(), note: note.trim() };
		});
}
export type ModuleCardBook = { title: string; intro: string[]; cards: ModuleCard[] };

function paragraphs(lines: string[]): string[] {
	return lines
		.join('\n')
		.split(/\n\s*\n/)
		.map((block) => block.replace(/\s*\n\s*/g, ' ').trim())
		.filter((block) => block.length > 0);
}

export function parseModuleCards(markdown: string): ModuleCardBook {
	const lines = markdown.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/);
	const book: ModuleCardBook = { title: '', intro: [], cards: [] };
	let card: ModuleCard | null = null;
	let section: CardSection | null = null;
	let buffer: string[] = [];

	const flush = () => {
		if (section?.title === PARTS_TITLE && card) {
			card.parts = parts(buffer);
		} else if (section) {
			section.paragraphs = paragraphs(buffer);
		} else if (!card) {
			book.intro = paragraphs(buffer);
		}

		buffer = [];
	};

	for (const line of lines) {
		if (line.startsWith('### ')) {
			flush();
			section = { title: line.slice(4).trim(), paragraphs: [] };

			if (section.title !== PARTS_TITLE) {
				card?.sections.push(section);
			}
		} else if (line.startsWith('## ')) {
			flush();
			section = null;
			card = { id: line.slice(3).trim(), sections: [], parts: [] };
			book.cards.push(card);
		} else if (line.startsWith('# ')) {
			flush();
			book.title = line.slice(2).trim();
		} else {
			buffer.push(line);
		}
	}

	flush();
	return book;
}
