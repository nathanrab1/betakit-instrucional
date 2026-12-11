import { Buffer } from 'node:buffer';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'design/impressao3d/pecas');
const outputDir = path.join(root, 'public/impressao3d');

function fail(message) {
	console.error(`prepare-print3d: ${message}`);
	process.exit(1);
}

/** Triangles of a binary STL, as nine floats each (three vertices), or null when the file is not binary. */
function readBinary(buffer) {
	if (buffer.length < 84) {
		return null;
	}

	const count = buffer.readUInt32LE(80);

	if (84 + count * 50 !== buffer.length) {
		return null;
	}

	const values = new Float32Array(count * 9);

	for (let triangle = 0; triangle < count; triangle += 1) {
		for (let index = 0; index < 9; index += 1) {
			values[triangle * 9 + index] = buffer.readFloatLE(84 + triangle * 50 + 12 + index * 4);
		}
	}

	return values;
}

/** Triangles of an ASCII STL: every `vertex x y z` line, three to a facet. */
function readAscii(buffer) {
	const text = buffer.toString('utf8');

	if (!/^\s*solid/i.test(text)) {
		return null;
	}

	const numbers = [];

	for (const match of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)) {
		numbers.push(Number(match[1]), Number(match[2]), Number(match[3]));
	}

	if (numbers.length === 0 || numbers.length % 9 !== 0 || numbers.some((value) => !Number.isFinite(value))) {
		return null;
	}

	return Float32Array.from(numbers);
}

/** A binary STL holding the given triangles; the normals are left at zero, which every slicer recomputes. */
function writeBinary(values, header) {
	const count = values.length / 9;
	const buffer = Buffer.alloc(84 + count * 50);
	buffer.write(header.slice(0, 80), 0, 'ascii');
	buffer.writeUInt32LE(count, 80);

	for (let triangle = 0; triangle < count; triangle += 1) {
		for (let index = 0; index < 9; index += 1) {
			buffer.writeFloatLE(values[triangle * 9 + index], 84 + triangle * 50 + 12 + index * 4);
		}
	}

	return buffer;
}

function slug(text) {
	return (
		text
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || 'peca'
	);
}

const round = (value) => Math.round(value * 100) / 100;

let entries;

try {
	entries = (await readdir(sourceDir)).filter((entry) => entry.toLowerCase().endsWith('.stl')).sort((a, b) => a.localeCompare(b, 'pt-BR'));
} catch {
	fail(`Missing folder design/impressao3d/pecas/.`);
}

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const usedIds = new Set();
const pieces = [];

for (const entry of entries) {
	const buffer = await readFile(path.join(sourceDir, entry));
	const values = readBinary(buffer) ?? readAscii(buffer);

	if (!values || values.length === 0) {
		fail(`${entry} is not a readable STL file.`);
	}

	const min = [Infinity, Infinity, Infinity];
	const max = [-Infinity, -Infinity, -Infinity];

	for (let index = 0; index < values.length; index += 1) {
		const axis = index % 3;
		min[axis] = Math.min(min[axis], values[index]);
		max[axis] = Math.max(max[axis], values[index]);
	}

	// Each piece is moved so that its box starts at the origin: it lies on the bed, at its corner.
	for (let index = 0; index < values.length; index += 1) {
		values[index] -= min[index % 3];
	}

	const label = path.basename(entry, path.extname(entry)).trim();
	let id = slug(label);

	for (let suffix = 2; usedIds.has(id); suffix += 1) {
		id = `${slug(label)}-${suffix}`;
	}

	usedIds.add(id);
	const file = `${id}.stl`;
	await writeFile(path.join(outputDir, file), writeBinary(values, `beta kit ${id}`));
	pieces.push({
		id,
		label,
		source: entry,
		file,
		width: round(max[0] - min[0]),
		depth: round(max[1] - min[1]),
		height: round(max[2] - min[2]),
		triangles: values.length / 9,
	});
}

await writeFile(path.join(outputDir, 'pieces.json'), `${JSON.stringify({ units: 'mm', pieces })}\n`);

console.log(`prepare-print3d: ${pieces.length} STL pieces -> public/impressao3d/pieces.json`);
console.log(
	`prepare-print3d: ${pieces.map((piece) => `${piece.label} (${piece.width}×${piece.depth}×${piece.height} mm, ${piece.triangles} triangles)`).join('; ')}`,
);
