import { triangleNormal } from './stl';

/**
 * A small WebGL view of the 3D printer's bed and the pieces on it, written for this page with no library: a square
 * plate with a millimetre grid, flat-shaded pieces, and a camera that turns around the bed (pan) and leans over it
 * (tilt). At zoom 1 the whole bed fits the view; zooming in, up to `MAX_ZOOM`, can aim at any spot of the bed.
 */

type Rgb = [number, number, number];
type Mesh = { buffer: WebGLBuffer; count: number };
type Lines = { buffer: WebGLBuffer; count: number; color: Rgb };

export type ViewAngles = { pan: number; tilt: number };
export type PlacedPiece = { id: string; x: number; y: number; color: Rgb };

/** Seen from the front, leaning 50° over the bed. */
export const DEFAULT_VIEW: ViewAngles = { pan: 0, tilt: (50 * Math.PI) / 180 };
/** How close the camera can come: this many times closer than the view that fits the whole bed. */
export const MAX_ZOOM = 8;
const MIN_TILT = (8 * Math.PI) / 180;
const MAX_TILT = (89 * Math.PI) / 180;
/** Vertical field of view of the camera. */
const FOV = (32 * Math.PI) / 180;
/** Thickness of the plate drawn under the bed's top, in millimetres. */
const PLATE = 4;
/** From the front, above and a little to the left, so the faces of a piece read apart. */
const LIGHT = normalise([-0.45, -0.7, 0.85]);
const FILL = normalise([0.6, 0.5, 0.3]);

const VERTEX = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uMvp;
uniform vec3 uOffset;
varying vec3 vNormal;
void main() {
	vNormal = aNormal;
	gl_Position = uMvp * vec4(aPos + uOffset, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec3 vNormal;
uniform vec3 uColor;
uniform float uLit;
uniform vec3 uLight;
uniform vec3 uFill;
void main() {
	vec3 n = normalize(vNormal);
	float shade = 0.5 + 0.42 * max(dot(n, uLight), 0.0) + 0.16 * max(dot(n, uFill), 0.0);
	gl_FragColor = vec4(uColor * mix(1.0, shade, uLit), 1.0);
}`;

export function hexColor(hex: string): Rgb {
	const value = Number.parseInt(hex.replace('#', ''), 16);
	return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

const BED_TOP = hexColor('#FFFFFF');
const BED_SIDE = hexColor('#C9CCD3');
const GRID_MINOR = hexColor('#E6E2D6');
const GRID_MAJOR = hexColor('#C8C2B2');
const INK = hexColor('#0D0E12');

export class BedViewer {
	private readonly gl: WebGLRenderingContext;
	private readonly program: WebGLProgram;
	private readonly at: { pos: number; normal: number };
	private readonly uniforms: Record<'mvp' | 'offset' | 'color' | 'lit' | 'light' | 'fill', WebGLUniformLocation | null>;
	private readonly meshes = new Map<string, Mesh>();
	private readonly background: Rgb;
	private bed: { top: Mesh; sides: Mesh; lines: Lines[] } | null = null;
	private placed: PlacedPiece[] = [];
	private view: ViewAngles = { ...DEFAULT_VIEW };
	/** What the camera turns around, and the radius of the sphere it keeps in view. */
	private target: [number, number, number] = [0, 0, 0];
	private radius = 1;
	/** Where the camera looks at zoom 1, and how far a zoomed view may wander from it. */
	private home: [number, number, number] = [0, 0, 0];
	private reach = 0;
	private zoom = 1;
	private frame = 0;

	constructor(
		private readonly canvas: HTMLCanvasElement,
		background: string,
		preserveDrawingBuffer = false,
	) {
		const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer, alpha: false });

		if (!gl) {
			throw new Error('WebGL is not available.');
		}

		this.gl = gl;
		this.background = hexColor(background);
		this.program = linkProgram(gl, VERTEX, FRAGMENT);
		this.at = { pos: gl.getAttribLocation(this.program, 'aPos'), normal: gl.getAttribLocation(this.program, 'aNormal') };
		this.uniforms = {
			mvp: gl.getUniformLocation(this.program, 'uMvp'),
			offset: gl.getUniformLocation(this.program, 'uOffset'),
			color: gl.getUniformLocation(this.program, 'uColor'),
			lit: gl.getUniformLocation(this.program, 'uLit'),
			light: gl.getUniformLocation(this.program, 'uLight'),
			fill: gl.getUniformLocation(this.program, 'uFill'),
		};
	}

	/** Draws a square bed of `side` millimetres, with a line every 10 mm and a stronger one every 50 mm. */
	setBed(side: number): void {
		const gl = this.gl;
		const top = solid(gl, box(0, 0, -0.01, side, side, 0).filter((_, face) => face === 0));
		const sides = solid(gl, box(0, 0, -PLATE, side, side, -0.01).filter((_, face) => face > 1));
		const minor: number[] = [];
		const major: number[] = [];

		for (let value = 0; value <= side + 1e-6; value += 10) {
			const into = value % 50 === 0 ? major : minor;
			into.push(value, 0, 0, value, side, 0, 0, value, 0, side, value, 0);
		}

		const edge = [0, 0, 0, side, 0, 0, side, 0, 0, side, side, 0, side, side, 0, 0, side, 0, 0, side, 0, 0, 0, 0];
		this.bed = {
			top,
			sides,
			lines: [lines(gl, minor, GRID_MINOR), lines(gl, major, GRID_MAJOR), lines(gl, edge, INK)],
		};
		this.target = [side / 2, side / 2, 0];
		this.home = [...this.target];
		this.reach = side / 2;
		// The bed's corners and a little room above it for the pieces stay in view at every angle.
		this.radius = Math.hypot(side / 2, side / 2) * 1.04;
		this.requestRender();
	}

	/** Keeps the camera on one piece alone, for its thumbnail; a shared `radius` draws every piece at one scale. */
	frameMesh(width: number, depth: number, height: number, radius = Math.hypot(width, depth, height) / 2): void {
		this.target = [width / 2, depth / 2, height / 2];
		this.radius = radius;
		this.requestRender();
	}

	/** Uploads a piece's triangles once; every copy on the bed draws from them. */
	addMesh(id: string, triangles: Float32Array): void {
		if (this.meshes.has(id)) {
			return;
		}

		const data = new Float32Array((triangles.length / 9) * 18);
		const normal = new Float32Array(3);

		for (let start = 0, out = 0; start < triangles.length; start += 9) {
			triangleNormal(triangles, start, normal);

			for (let vertex = 0; vertex < 3; vertex += 1) {
				data.set(triangles.subarray(start + vertex * 3, start + vertex * 3 + 3), out);
				data.set(normal, out + 3);
				out += 6;
			}
		}

		this.meshes.set(id, upload(this.gl, data));
		this.requestRender();
	}

	setPlaced(placed: PlacedPiece[]): void {
		this.placed = placed;
		this.requestRender();
	}

	getView(): ViewAngles {
		return { ...this.view };
	}

	/** Turns the camera around the bed (pan, any angle) and leans it over the bed (tilt, from low to straight down). */
	getZoom(): number {
		return this.zoom;
	}

	/** Back to the first view: from the front, the whole bed in sight. */
	reset(view: ViewAngles): void {
		this.zoom = 1;
		this.target = [...this.home];
		this.setView(view);
	}

	/**
	 * Multiplies the zoom by `factor`, between 1 and `MAX_ZOOM`. Zooming in keeps the bed spot under `at` (CSS pixels
	 * in the canvas; its middle when left out) where it is on screen, so the view closes in on it. Zooming out takes
	 * the view back toward the bed's middle, reaching it at zoom 1.
	 */
	zoomBy(factor: number, at?: { x: number; y: number }): void {
		const before = this.zoom;
		const after = Math.min(MAX_ZOOM, Math.max(1, before * factor));

		if (after === before) {
			return;
		}

		if (after > before) {
			const hit = at ? this.bedPoint(at.x, at.y) : null;

			if (hit) {
				const keep = before / after;
				this.target = [
					hit[0] + (this.target[0] - hit[0]) * keep,
					hit[1] + (this.target[1] - hit[1]) * keep,
					this.target[2],
				];
			}
		} else {
			const keep = before > 1 ? (after - 1) / (before - 1) : 0;
			this.target = this.target.map((value, axis) => this.home[axis] + (value - this.home[axis]) * keep) as [number, number, number];
		}

		// The view never wanders past the bed's edges.
		for (const axis of [0, 1]) {
			this.target[axis] = Math.min(this.home[axis] + this.reach, Math.max(this.home[axis] - this.reach, this.target[axis]));
		}

		this.zoom = after;
		this.requestRender();
	}

	setView(view: ViewAngles): void {
		const turn = Math.PI * 2;
		this.view = {
			pan: ((view.pan % turn) + turn) % turn,
			tilt: Math.min(MAX_TILT, Math.max(MIN_TILT, view.tilt)),
		};
		this.requestRender();
	}

	requestRender(): void {
		if (this.frame) {
			return;
		}

		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			this.render();
		});
	}

	/** Draws at once; a thumbnail reads the canvas right after. */
	render(): void {
		const gl = this.gl;
		const ratio = window.devicePixelRatio || 1;
		const width = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
		const height = Math.max(1, Math.round(this.canvas.clientHeight * ratio));

		if (this.canvas.width !== width || this.canvas.height !== height) {
			this.canvas.width = width;
			this.canvas.height = height;
		}

		gl.viewport(0, 0, width, height);
		gl.clearColor(...this.background, 1);
		gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		gl.enable(gl.DEPTH_TEST);
		gl.useProgram(this.program);
		gl.uniformMatrix4fv(this.uniforms.mvp, false, this.matrix(width / height));
		gl.uniform3fv(this.uniforms.light, LIGHT);
		gl.uniform3fv(this.uniforms.fill, FILL);

		if (this.bed) {
			// The top is pushed back a little so the grid lines on it are never hidden by it.
			gl.enable(gl.POLYGON_OFFSET_FILL);
			gl.polygonOffset(1, 1);
			this.draw(this.bed.top, BED_TOP, false, [0, 0, 0]);
			gl.disable(gl.POLYGON_OFFSET_FILL);
			this.draw(this.bed.sides, BED_SIDE, true, [0, 0, 0]);

			for (const set of this.bed.lines) {
				this.draw(set, set.color, false, [0, 0, 0], gl.LINES);
			}
		}

		for (const piece of this.placed) {
			const mesh = this.meshes.get(piece.id);

			if (mesh) {
				this.draw(mesh, piece.color, true, [piece.x, piece.y, 0]);
			}
		}
	}

	/** A still image of the canvas as it was last drawn. */
	snapshot(): string {
		this.render();
		return this.canvas.toDataURL('image/png');
	}

	destroy(): void {
		cancelAnimationFrame(this.frame);
		this.gl.getExtension('WEBGL_lose_context')?.loseContext();
	}

	private draw(mesh: Mesh, color: Rgb, lit: boolean, offset: [number, number, number], mode?: number): void {
		const gl = this.gl;
		gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
		gl.enableVertexAttribArray(this.at.pos);
		gl.vertexAttribPointer(this.at.pos, 3, gl.FLOAT, false, 24, 0);

		if (this.at.normal >= 0) {
			gl.enableVertexAttribArray(this.at.normal);
			gl.vertexAttribPointer(this.at.normal, 3, gl.FLOAT, false, 24, 12);
		}

		gl.uniform3fv(this.uniforms.offset, offset);
		gl.uniform3fv(this.uniforms.color, color);
		gl.uniform1f(this.uniforms.lit, lit ? 1 : 0);
		gl.drawArrays(mode ?? gl.TRIANGLES, 0, mesh.count);
	}

	private camera(aspect: number): { eye: [number, number, number]; up: [number, number, number]; distance: number } {
		const { pan, tilt } = this.view;
		const horizontal = 2 * Math.atan(Math.tan(FOV / 2) * aspect);
		const distance = ((this.radius / Math.sin(Math.min(FOV, horizontal) / 2)) * 1.02) / this.zoom;
		const [tx, ty, tz] = this.target;
		const eye: [number, number, number] = [
			tx + distance * Math.cos(tilt) * Math.sin(pan),
			ty - distance * Math.cos(tilt) * Math.cos(pan),
			tz + distance * Math.sin(tilt),
		];
		// Looking straight down, "up" on screen is the bed's far side, turned with the pan.
		const up: [number, number, number] = [-Math.sin(pan) * Math.sin(tilt), Math.cos(pan) * Math.sin(tilt), Math.cos(tilt)];
		return { eye, up, distance };
	}

	private matrix(aspect: number): Float32Array {
		const { eye, up, distance } = this.camera(aspect);
		const near = Math.max(0.5, distance - this.radius * 2);
		const far = distance + this.radius * 2;
		return multiply(perspective(FOV, aspect, near, far), lookAt(eye, this.target, up));
	}

	/** The point of the bed's top under a spot of the canvas (CSS pixels), or null where the ray misses it. */
	private bedPoint(x: number, y: number): [number, number, number] | null {
		const width = this.canvas.clientWidth;
		const height = this.canvas.clientHeight;

		if (width <= 0 || height <= 0) {
			return null;
		}

		const aspect = width / height;
		const { eye, up } = this.camera(aspect);
		const forward = normalise([this.target[0] - eye[0], this.target[1] - eye[1], this.target[2] - eye[2]]);
		const right = normalise([
			forward[1] * up[2] - forward[2] * up[1],
			forward[2] * up[0] - forward[0] * up[2],
			forward[0] * up[1] - forward[1] * up[0],
		]);
		const upward = [
			right[1] * forward[2] - right[2] * forward[1],
			right[2] * forward[0] - right[0] * forward[2],
			right[0] * forward[1] - right[1] * forward[0],
		];
		const spread = Math.tan(FOV / 2);
		const sx = ((x / width) * 2 - 1) * spread * aspect;
		const sy = (1 - (y / height) * 2) * spread;
		const ray = [0, 1, 2].map((axis) => forward[axis] + right[axis] * sx + upward[axis] * sy);

		if (ray[2] >= -1e-6) {
			return null;
		}

		const along = -eye[2] / ray[2];
		const hit: [number, number, number] = [eye[0] + ray[0] * along, eye[1] + ray[1] * along, 0];
		const inside = [0, 1].every((axis) => Math.abs(hit[axis] - this.home[axis]) <= this.reach);
		return inside ? hit : null;
	}
}

/**
 * A thumbnail of one piece, seen from above and the front, as a PNG data URL. Given the radius of the largest piece,
 * every thumbnail shares one scale, so a small piece looks small beside a large one.
 */
export function pieceThumbnail(
	triangles: Float32Array,
	size: { width: number; depth: number; height: number },
	radius: number,
	color: Rgb,
	background: string,
	pixels: { width: number; height: number },
): string {
	const canvas = document.createElement('canvas');
	canvas.style.width = `${pixels.width}px`;
	canvas.style.height = `${pixels.height}px`;
	canvas.style.position = 'fixed';
	canvas.style.left = '-10000px';
	document.body.append(canvas);

	try {
		const viewer = new BedViewer(canvas, background, true);
		viewer.addMesh('piece', triangles);
		viewer.frameMesh(size.width, size.depth, size.height, radius);
		viewer.setView({ pan: -Math.PI / 6, tilt: (35 * Math.PI) / 180 });
		viewer.setPlaced([{ id: 'piece', x: 0, y: 0, color }]);
		const image = viewer.snapshot();
		viewer.destroy();
		return image;
	} finally {
		canvas.remove();
	}
}

function linkProgram(gl: WebGLRenderingContext, vertex: string, fragment: string): WebGLProgram {
	const program = gl.createProgram();

	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type);

		if (!shader) {
			throw new Error('Could not create a shader.');
		}

		gl.shaderSource(shader, source);
		gl.compileShader(shader);

		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
			throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed to compile.');
		}

		gl.attachShader(program, shader);
	}

	gl.linkProgram(program);

	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(gl.getProgramInfoLog(program) ?? 'Program failed to link.');
	}

	return program;
}

function upload(gl: WebGLRenderingContext, data: Float32Array): Mesh {
	const buffer = gl.createBuffer();

	if (!buffer) {
		throw new Error('Could not create a buffer.');
	}

	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
	return { buffer, count: data.length / 6 };
}

/** Line segments (pairs of points) lying just above the bed, so the top never covers them. */
function lines(gl: WebGLRenderingContext, points: number[], color: Rgb): Lines {
	const data = new Float32Array((points.length / 3) * 6);

	for (let index = 0; index < points.length / 3; index += 1) {
		data.set([points[index * 3], points[index * 3 + 1], points[index * 3 + 2] + 0.02, 0, 0, 1], index * 6);
	}

	return { ...upload(gl, data), color };
}

/** Faces of a box as triangles with their normals, six floats a vertex: top, bottom, then the four sides. */
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number[][] {
	const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => [
		...a, ...n, ...b, ...n, ...c, ...n, ...a, ...n, ...c, ...n, ...d, ...n,
	];
	return [
		quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]),
		quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1]),
		quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]),
		quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [0, 1, 0]),
		quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [-1, 0, 0]),
		quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]),
	];
}

function solid(gl: WebGLRenderingContext, faces: number[][]): Mesh {
	return upload(gl, Float32Array.from(faces.flat()));
}

function normalise(vector: number[]): Float32Array {
	const length = Math.hypot(...vector);
	return Float32Array.from(vector.map((value) => value / length));
}

function perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
	const f = 1 / Math.tan(fov / 2);
	const range = 1 / (near - far);
	return Float32Array.from([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * range, -1, 0, 0, 2 * far * near * range, 0]);
}

function lookAt(eye: number[], target: number[], up: number[]): Float32Array {
	const z = normalise([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
	const x = normalise([up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]);
	const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
	const dot = (a: ArrayLike<number>) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
	return Float32Array.from([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1]);
}

function multiply(a: Float32Array, b: Float32Array): Float32Array {
	const out = new Float32Array(16);

	for (let column = 0; column < 4; column += 1) {
		for (let row = 0; row < 4; row += 1) {
			let sum = 0;

			for (let k = 0; k < 4; k += 1) {
				sum += a[k * 4 + row] * b[column * 4 + k];
			}

			out[column * 4 + row] = sum;
		}
	}

	return out;
}
