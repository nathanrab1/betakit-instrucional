/** One piece in the 3D printer catalogue, as `scripts/prepare-print3d.mjs` writes it to `public/impressao3d/pieces.json`. */
export type PrintPiece = {
	id: string;
	label: string;
	/** The STL file name in `design/impressao3d/pecas/`. */
	source: string;
	/** The prepared binary STL in `public/impressao3d/`, its box starting at the origin. */
	file: string;
	/** Size in millimetres along x, y and z. */
	width: number;
	depth: number;
	height: number;
	triangles: number;
};

export type PrintCatalogue = { units: 'mm'; pieces: PrintPiece[] };

/** A piece on the bed: its triangles and where its box's corner lies, in millimetres from the bed's corner. */
export type PlacedMesh = { triangles: Float32Array; x: number; y: number };

/** The triangles of a binary STL, nine floats each (three vertices of x, y, z). */
export function readBinaryStl(buffer: ArrayBuffer): Float32Array {
	const view = new DataView(buffer);

	if (buffer.byteLength < 84) {
		throw new Error('STL file is too short.');
	}

	const count = view.getUint32(80, true);

	if (84 + count * 50 !== buffer.byteLength) {
		throw new Error('STL file is not binary.');
	}

	const values = new Float32Array(count * 9);

	for (let triangle = 0; triangle < count; triangle += 1) {
		for (let index = 0; index < 9; index += 1) {
			values[triangle * 9 + index] = view.getFloat32(84 + triangle * 50 + 12 + index * 4, true);
		}
	}

	return values;
}

/** The unit normal of one triangle (three vertices from `offset` in `values`), written into `out`. */
export function triangleNormal(values: Float32Array, offset: number, out: Float32Array | number[]): void {
	const ax = values[offset + 3] - values[offset];
	const ay = values[offset + 4] - values[offset + 1];
	const az = values[offset + 5] - values[offset + 2];
	const bx = values[offset + 6] - values[offset];
	const by = values[offset + 7] - values[offset + 1];
	const bz = values[offset + 8] - values[offset + 2];
	const nx = ay * bz - az * by;
	const ny = az * bx - ax * bz;
	const nz = ax * by - ay * bx;
	const length = Math.hypot(nx, ny, nz) || 1;
	out[0] = nx / length;
	out[1] = ny / length;
	out[2] = nz / length;
}

/** One binary STL with every piece where it lies on the bed, so the slicer gets the whole plate at once. */
export function bedToStl(placed: PlacedMesh[]): ArrayBuffer {
	const count = placed.reduce((sum, mesh) => sum + mesh.triangles.length / 9, 0);
	const buffer = new ArrayBuffer(84 + count * 50);
	const view = new DataView(buffer);
	const header = 'beta kit - mesa da impressora 3D';

	for (let index = 0; index < header.length; index += 1) {
		view.setUint8(index, header.charCodeAt(index));
	}

	view.setUint32(80, count, true);
	const normal = [0, 0, 0];
	let offset = 84;

	for (const mesh of placed) {
		const values = mesh.triangles;

		for (let start = 0; start < values.length; start += 9) {
			triangleNormal(values, start, normal);

			for (let axis = 0; axis < 3; axis += 1) {
				view.setFloat32(offset + axis * 4, normal[axis], true);
			}

			for (let index = 0; index < 9; index += 1) {
				const shift = index % 3 === 0 ? mesh.x : index % 3 === 1 ? mesh.y : 0;
				view.setFloat32(offset + 12 + index * 4, values[start + index] + shift, true);
			}

			offset += 50;
		}
	}

	return buffer;
}
