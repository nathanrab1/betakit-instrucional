import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'design/laser');
const outputDir = path.join(root, 'public/laser');
/** Entities that carry no cut line: Illustrator writes a HATCH fill beside each outlined shape. */
const IGNORED = new Set(['HATCH']);
const CLOSE_TOLERANCE = 0.01;
const SAMPLES_PER_SEGMENT = 16;
/** Outlines smaller than this (mm²) are slivers that Illustrator leaves at slot mouths, not pieces. */
const SLIVER_AREA = 1;
/** How far (mm) a sliver may reach past the box of the piece it belongs to. */
const SLIVER_REACH = 0.5;

function fail(message) {
	console.error(`prepare-laser: ${message}`);
	process.exit(1);
}

function groupPairs(text) {
	const lines = text.replace(/\r\n?/g, '\n').split('\n');
	const pairs = [];

	for (let index = 0; index + 1 < lines.length; index += 2) {
		pairs.push([lines[index].trim(), lines[index + 1].trim()]);
	}

	return pairs;
}

function readEntities(pairs) {
	const entities = [];
	let section = '';

	for (let index = 0; index < pairs.length; index += 1) {
		const [code, value] = pairs[index];

		if (code === '0' && value === 'SECTION') {
			section = pairs[index + 1]?.[1] ?? '';
			continue;
		}

		if (section !== 'ENTITIES' || code !== '0' || value === 'ENDSEC' || value === 'EOF') {
			continue;
		}

		const body = [];
		let next = index + 1;

		while (next < pairs.length && pairs[next][0] !== '0') {
			body.push(pairs[next]);
			next += 1;
		}

		entities.push({ type: value, body });
		index = next - 1;
	}

	return entities;
}

/**
 * A closed cubic SPLINE whose knots form Bézier segments, as Illustrator exports paths:
 * [x0, y0, c1x, c1y, c2x, c2y, x1, y1, ...]. Illustrator sets the periodic flag on some circles while still
 * writing clamped Bézier knots; those knots, checked below, define the curve, so the flag is not needed.
 */
function readBezierSpline(body, label) {
	let degree = 0;
	const knots = [];
	const points = [];
	let pendingX = null;
	let weighted = false;
	let fitPoints = 0;

	for (const [code, value] of body) {
		if (code === '71') degree = Number(value);
		else if (code === '40') knots.push(Number(value));
		else if (code === '41') weighted ||= Number(value) !== 1;
		else if (code === '11') fitPoints += 1;
		else if (code === '10') pendingX = Number(value);
		else if (code === '20') {
			points.push([pendingX, Number(value)]);
			pendingX = null;
		}
	}

	if (degree !== 3) fail(`${label} has degree ${degree}; only cubic splines are supported.`);
	if (weighted) fail(`${label} is rational; only non-rational splines are supported.`);
	if (fitPoints > 0 && points.length === 0) fail(`${label} has fit points only; export control points.`);

	const segments = (points.length - 1) / 3;

	if (!Number.isInteger(segments) || segments < 1 || knots.length !== points.length + 4) {
		fail(`${label} does not have Bézier segments (${points.length} control points, ${knots.length} knots).`);
	}

	const same = (a, b) => Math.abs(a - b) < 1e-9;
	const bezierKnots =
		knots.slice(0, 4).every((knot) => same(knot, knots[0])) &&
		knots.slice(-4).every((knot) => same(knot, knots[knots.length - 1])) &&
		Array.from({ length: segments - 1 }, (_, segment) => knots.slice(4 + segment * 3, 7 + segment * 3)).every(
			(group) => same(group[0], group[1]) && same(group[1], group[2]),
		);

	if (!bezierKnots) fail(`${label} has knots that are not Bézier segments.`);

	const [first, last] = [points[0], points[points.length - 1]];

	if (Math.hypot(first[0] - last[0], first[1] - last[1]) > CLOSE_TOLERANCE) {
		fail(`${label} is open; every cut outline must be closed.`);
	}

	return points.flat();
}

function sample(contour) {
	const out = [];

	for (let index = 0; index + 7 < contour.length; index += 6) {
		const [x0, y0, x1, y1, x2, y2, x3, y3] = contour.slice(index, index + 8);

		for (let step = 0; step < SAMPLES_PER_SEGMENT; step += 1) {
			const t = step / SAMPLES_PER_SEGMENT;
			const u = 1 - t;
			out.push([
				u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
				u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
			]);
		}
	}

	return out;
}

function bounds(points) {
	const xs = points.map((point) => point[0]);
	const ys = points.map((point) => point[1]);
	return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function area(points) {
	let sum = 0;

	for (let index = 0; index < points.length; index += 1) {
		const [x1, y1] = points[index];
		const [x2, y2] = points[(index + 1) % points.length];
		sum += x1 * y2 - x2 * y1;
	}

	return Math.abs(sum) / 2;
}

function contains(polygon, [x, y]) {
	let inside = false;

	for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
		const [x1, y1] = polygon[index];
		const [x2, y2] = polygon[previous];

		if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) {
			inside = !inside;
		}
	}

	return inside;
}

/** Pieces sit edge to edge in the source, so a hole must lie strictly inside its piece's box. */
function strictlyInside(inner, outer) {
	const margin = 0.01;
	return (
		inner.minX > outer.minX + margin &&
		inner.maxX < outer.maxX - margin &&
		inner.minY > outer.minY + margin &&
		inner.maxY < outer.maxY - margin
	);
}

function within(inner, outer, reach) {
	return (
		inner.minX >= outer.minX - reach &&
		inner.maxX <= outer.maxX + reach &&
		inner.minY >= outer.minY - reach &&
		inner.maxY <= outer.maxY + reach
	);
}

/** Control points relative to the piece centre, optionally turned 180°. */
function relativePoints(piece, turned) {
	const cx = (piece.box.minX + piece.box.maxX) / 2;
	const cy = (piece.box.minY + piece.box.maxY) / 2;
	const points = [];

	for (const outline of piece.outlines) {
		for (let index = 0; index < outline.contour.length; index += 2) {
			const dx = outline.contour[index] - cx;
			const dy = outline.contour[index + 1] - cy;
			points.push(turned ? [-dx, -dy] : [dx, dy]);
		}
	}

	return points;
}

/** Equal shapes, wherever they sit and also when one is turned 180°: every control point has a partner within 0.05 mm. */
function sameShape(a, b) {
	const tolerance = 0.05;
	const target = relativePoints(b, false);

	if (a.outlines.length !== b.outlines.length) {
		return false;
	}

	return [false, true].some((turned) => {
		const source = relativePoints(a, turned);
		return (
			source.length === target.length &&
			source.every(([x, y]) => target.some(([u, v]) => Math.abs(x - u) <= tolerance && Math.abs(y - v) <= tolerance)) &&
			target.every(([u, v]) => source.some(([x, y]) => Math.abs(x - u) <= tolerance && Math.abs(y - v) <= tolerance))
		);
	});
}

/**
 * The kit's own files name its pieces "Régua", "Quadrado", "Círculo" and "Triângulo". The outer outline's
 * proportions and how much of its box it fills tell these apart; any other shape is a "peça".
 */
function shapeName(width, height, outerArea) {
	const long = Math.max(width, height);
	const short = Math.min(width, height);
	const fill = outerArea / (width * height);
	const square = short / long > 0.95;

	if (short / long < 0.6 && fill > 0.85) return 'régua';
	if (square && fill > 0.85) return 'quadrado';
	if (square && Math.abs(fill - Math.PI / 4) < 0.05) return 'círculo';
	if (short / long > 0.8 && fill > 0.3 && fill < 0.65) return 'triângulo';
	return 'peça';
}

function slug(text) {
	return text
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/gi, '-')
		.replace(/^-|-$/g, '')
		.toLowerCase();
}

/** Outlines of one DXF file grouped into pieces: an outer outline, its holes, and the slivers on its edge. */
function readPieces(sourceName, text) {
	const outlines = [];
	let ignored = 0;

	readEntities(groupPairs(text)).forEach((entity, index) => {
		if (IGNORED.has(entity.type)) {
			ignored += 1;
			return;
		}

		if (entity.type !== 'SPLINE') {
			fail(`${sourceName}: entity ${index} is a ${entity.type}; only SPLINE outlines (and HATCH fills, which are skipped) are supported.`);
		}

		const contour = readBezierSpline(entity.body, `${sourceName}: SPLINE ${index}`);
		const points = sample(contour);
		outlines.push({ contour, points, box: bounds(points), area: area(points), parent: null });
	});

	if (outlines.length === 0) {
		fail(`${sourceName} has no SPLINE outlines.`);
	}

	for (const outline of outlines) {
		for (const other of outlines) {
			if (
				other === outline ||
				other.area < SLIVER_AREA ||
				!strictlyInside(outline.box, other.box) ||
				!outline.points.every((point) => contains(other.points, point))
			) {
				continue;
			}

			if (!outline.parent || other.area < outline.parent.area) {
				outline.parent = other;
			}
		}
	}

	const tops = outlines.filter((outline) => !outline.parent);
	const outers = tops.filter((outline) => outline.area >= SLIVER_AREA);
	let skipped = 0;

	for (const sliver of tops.filter((outline) => outline.area < SLIVER_AREA)) {
		const hosts = outers.filter((outer) => within(sliver.box, outer.box, SLIVER_REACH));

		if (hosts.length === 0) {
			console.warn(`prepare-laser: ${sourceName}: skipped a stray ${sliver.area.toFixed(3)} mm² outline outside every piece.`);
			skipped += 1;
			continue;
		}

		sliver.parent = hosts.reduce((best, host) => (host.area < best.area ? host : best));
	}

	const topOf = (outline) => (outline.parent ? topOf(outline.parent) : outline);
	const pieces = outers.map((outer) => ({
		source: sourceName,
		box: outer.box,
		outerArea: outer.area,
		outlines: [outer, ...outlines.filter((outline) => outline !== outer && outline.parent && topOf(outline) === outer)],
	}));
	const slivers = pieces.reduce((count, piece) => count + piece.outlines.filter((outline) => outline.area < SLIVER_AREA).length, 0);

	console.log(
		`prepare-laser: ${sourceName}: ${outlines.length} outlines (${slivers} edge slivers kept with their piece${skipped ? `, ${skipped} stray skipped` : ''}), ${ignored} fills skipped, ${pieces.length} pieces`,
	);
	return pieces;
}

const entries = (await readdir(sourceDir)).filter((entry) => entry.toLowerCase().endsWith('.dxf')).sort();

if (entries.length === 0) {
	fail('Expected at least one .dxf file in design/laser/.');
}

const shapes = [];

for (const sourceName of entries) {
	for (const piece of readPieces(sourceName, await readFile(path.join(sourceDir, sourceName), 'utf8'))) {
		const match = shapes.find((shape) => sameShape(piece, shape.piece));

		if (match) {
			match.count += 1;
		} else {
			shapes.push({ piece, count: 1 });
		}
	}
}

const round = (value) => Math.round(value * 1000) / 1000;
const usedIds = new Set();
const pieces = shapes
	.map(({ piece, count }) => {
		const { minX, maxX, maxY, minY } = piece.box;
		const width = round(maxX - minX);
		const height = round(maxY - minY);
		const name = shapeName(width, height, piece.outerArea);
		const size = Math.round(Math.max(width, height));
		const label = name === 'peça' ? `peça ${Math.round(width)} × ${Math.round(height)} mm` : `${name} ${size} mm`;
		// Screen coordinates: origin at the piece's top-left corner, y down.
		const contours = piece.outlines.map((outline) =>
			outline.contour.map((value, index) => round(index % 2 === 0 ? value - minX : maxY - value)),
		);
		return { label, source: piece.source, width, height, contours, copiesInSource: count };
	})
	.sort((a, b) => entries.indexOf(a.source) - entries.indexOf(b.source) || a.width - b.width || a.height - b.height)
	.map((piece) => {
		let id = slug(piece.label);

		for (let suffix = 2; usedIds.has(id); suffix += 1) {
			id = `${slug(piece.label)}-${suffix}`;
		}

		usedIds.add(id);
		return { id, ...piece };
	});

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
await writeFile(path.join(outputDir, 'pieces.json'), `${JSON.stringify({ sources: entries, units: 'mm', pieces })}\n`);

console.log(`prepare-laser: ${pieces.length} distinct shapes -> public/laser/pieces.json`);
console.log(
	`prepare-laser: ${pieces.map((piece) => `${piece.label} (${piece.width}×${piece.height} mm, ${piece.contours.length} outlines, ${piece.copiesInSource} in ${piece.source})`).join('; ')}`,
);
