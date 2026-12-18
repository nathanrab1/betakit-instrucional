import type { AvatarConfig, AvatarManifest, AvatarPalette, ResolvedLayer } from './types';
import { optionById, validateConfig } from './validate';

const TONES = ['outline', 'shadow', 'base', 'highlight'] as const;

const images = new Map<string, Promise<HTMLImageElement>>();
const sourcePixels = new Map<string, ImageData>();
const recoloredSheets = new Map<string, HTMLCanvasElement>();

function fail(message: string): never {
	throw new Error(message);
}

function colorValue(hex: string): number {
	return Number.parseInt(hex.slice(1), 16);
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
	const context = canvas.getContext('2d', { willReadFrequently: true });

	if (!context) {
		fail('Canvas 2D is unavailable.');
	}

	context.imageSmoothingEnabled = false;
	return context;
}

function loadImage(url: string): Promise<HTMLImageElement> {
	const cached = images.get(url);

	if (cached) {
		return cached;
	}

	const pending = new Promise<HTMLImageElement>((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error(`Could not load avatar sprite ${url}.`));
		image.src = url;
	});

	images.set(url, pending);
	return pending;
}

export async function originalPixels(url: string, width: number, height: number): Promise<ImageData> {
	const cached = sourcePixels.get(url);

	if (cached) {
		return cached;
	}

	const image = await loadImage(url);

	if (image.naturalWidth !== width || image.naturalHeight !== height) {
		fail(`Avatar sprite is ${image.naturalWidth}×${image.naturalHeight}; expected ${width}×${height}.`);
	}

	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = context2d(canvas);
	context.drawImage(image, 0, 0);
	const pixels = context.getImageData(0, 0, width, height);
	sourcePixels.set(url, pixels);
	return pixels;
}

function replacementMap(palette: AvatarPalette, groupName: string, optionId: string): Map<number, number> {
	const group = palette.palettes[groupName];
	const destination = group?.options[optionId]?.ramp;

	if (!group || !destination) {
		fail(`Missing avatar palette ${groupName}/${optionId}.`);
	}

	const mapping = new Map<number, number>();

	for (const tone of TONES) {
		mapping.set(colorValue(group.reference[tone]), colorValue(destination[tone]));
	}

	return mapping;
}

function paintRecolored(source: ImageData, mapping: Map<number, number>): HTMLCanvasElement {
	const copy = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
	const data = copy.data;

	for (let index = 0; index < data.length; index += 4) {
		if (data[index + 3] === 0) {
			continue;
		}

		const key = (data[index] << 16) | (data[index + 1] << 8) | data[index + 2];
		const next = mapping.get(key);

		if (next === undefined) {
			continue;
		}

		data[index] = (next >> 16) & 255;
		data[index + 1] = (next >> 8) & 255;
		data[index + 2] = next & 255;
	}

	const canvas = document.createElement('canvas');
	canvas.width = source.width;
	canvas.height = source.height;
	context2d(canvas).putImageData(copy, 0, 0);
	return canvas;
}

async function layerSheet(
	manifest: AvatarManifest,
	palette: AvatarPalette,
	layer: ResolvedLayer,
	url: string,
): Promise<HTMLCanvasElement> {
	const pixels = await originalPixels(url, manifest.sheetWidth, manifest.sheetHeight);

	if (!layer.paletteGroup || !layer.paletteOption) {
		const plain = document.createElement('canvas');
		plain.width = pixels.width;
		plain.height = pixels.height;
		context2d(plain).putImageData(pixels, 0, 0);
		return plain;
	}

	const cacheKey = `${url}|${layer.paletteGroup}|${layer.paletteOption}`;
	const cached = recoloredSheets.get(cacheKey);

	if (cached) {
		return cached;
	}

	const sheet = paintRecolored(pixels, replacementMap(palette, layer.paletteGroup, layer.paletteOption));
	recoloredSheets.set(cacheKey, sheet);
	return sheet;
}

export function resolveLayers(
	manifest: AvatarManifest,
	palette: AvatarPalette,
	config: AvatarConfig,
): ResolvedLayer[] {
	validateConfig(manifest, palette, config);

	const hidden = new Set<string>();
	const top = optionById(manifest.categories.top, config.top);

	if (manifest.compositionRules.hidesBottom.includes(config.top)) {
		hidden.add('bottom');
	}

	for (const layerId of top.hidesLayers ?? []) {
		hidden.add(layerId);
	}

	const layers = [...manifest.layers].sort((left, right) => left.order - right.order);
	const resolved: ResolvedLayer[] = [];

	for (const layer of layers) {
		if (hidden.has(layer.id)) {
			continue;
		}

		let asset = layer.fixedAsset;

		if (!asset) {
			const category = manifest.categories[layer.styleCategory ?? ''];
			const option = optionById(category, config[layer.styleCategory ?? '']);
			asset = option.assets?.[layer.id];
		}

		if (!asset) {
			continue;
		}

		let paletteOption: string | null = null;

		if (layer.paletteGroup && layer.colorFrom) {
			const selected = optionById(manifest.categories[layer.colorFrom], config[layer.colorFrom]);
			paletteOption = selected.paletteOption ?? selected.id;
		}

		resolved.push({
			path: asset,
			paletteGroup: layer.paletteGroup,
			paletteOption,
		});
	}

	return resolved;
}

/**
 * Draws the avatar's sheet, layer by layer. `layerSheetFor`, when given, may draw a layer itself instead (it gets the
 * layer and the url of its source sheet, and returns null to keep the usual recolouring), as for the knit top worn
 * from the mannequin.
 */
export async function composeAvatar(
	manifest: AvatarManifest,
	palette: AvatarPalette,
	config: AvatarConfig,
	resolveUrl: (relativePath: string) => string,
	layerSheetFor?: (layer: ResolvedLayer, url: string) => Promise<HTMLCanvasElement | null>,
): Promise<HTMLCanvasElement> {
	const canvas = document.createElement('canvas');
	canvas.width = manifest.sheetWidth;
	canvas.height = manifest.sheetHeight;
	const context = context2d(canvas);
	context.clearRect(0, 0, canvas.width, canvas.height);

	for (const layer of resolveLayers(manifest, palette, config)) {
		const url = resolveUrl(layer.path);
		const sheet = (await layerSheetFor?.(layer, url)) ?? (await layerSheet(manifest, palette, layer, url));
		context.drawImage(sheet, 0, 0);
	}

	return canvas;
}

export function animationFor(manifest: AvatarManifest, direction: string, motion: 'idle' | 'walk') {
	const animation = manifest.animations.definitions[`${motion}-${direction}`];

	if (!animation || animation.frames.length === 0) {
		fail(`Missing avatar animation ${motion}-${direction}.`);
	}

	return animation;
}

export function drawFrame(
	target: HTMLCanvasElement,
	sheet: HTMLCanvasElement,
	manifest: AvatarManifest,
	frame: number,
): void {
	const column = frame % manifest.columns;
	const row = Math.floor(frame / manifest.columns);
	const width = manifest.frameWidth;
	const height = manifest.frameHeight;

	if (target.width !== width) {
		target.width = width;
	}

	if (target.height !== height) {
		target.height = height;
	}

	const context = context2d(target);
	context.clearRect(0, 0, width, height);
	context.drawImage(
		sheet,
		column * width,
		row * height,
		width,
		height,
		0,
		0,
		width,
		height,
	);
}

export function drawSheet(target: HTMLCanvasElement, sheet: HTMLCanvasElement): void {
	if (target.width !== sheet.width) {
		target.width = sheet.width;
	}

	if (target.height !== sheet.height) {
		target.height = sheet.height;
	}

	const context = context2d(target);
	context.clearRect(0, 0, target.width, target.height);
	context.drawImage(sheet, 0, 0);
}
