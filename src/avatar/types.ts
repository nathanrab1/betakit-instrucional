export interface AvatarConfig {
	[categoryId: string]: string;
}

export interface AvatarLayer {
	id: string;
	order: number;
	styleCategory?: string;
	fixedAsset?: string;
	paletteGroup: string | null;
	colorFrom: string | null;
}

export interface AvatarOption {
	id: string;
	label: string;
	assets?: Record<string, string>;
	paletteOption?: string;
	noImage?: boolean;
	hidesLayers?: string[];
}

export interface AvatarCategory {
	kind: string;
	label: string;
	paletteGroup?: string;
	options: AvatarOption[];
}

export interface AvatarAnimation {
	frames: number[];
	frameRate: number;
	repeat: number;
	cycleMs?: number;
}

export interface AvatarManifest {
	frameWidth: number;
	frameHeight: number;
	sheetWidth: number;
	sheetHeight: number;
	columns: number;
	rows: number;
	frameCount: number;
	anchor: { x: number; y: number };
	directionOrder: string[];
	paletteFile?: string;
	layers: AvatarLayer[];
	categories: Record<string, AvatarCategory>;
	compositionRules: {
		layerOrder: string[];
		hidesBottom: string[];
	};
	defaultAvatar: AvatarConfig;
	animations: {
		/**
		 * `pet`: kneeling, stroking the house cat; `sit`: sitting on the garden swing, legs tucked then stretched. Both
		 * drawn for the side views, idle in the others.
		 */
		frames: Record<string, { idle: number; walk: number[]; pet?: number[]; sit?: number[] }>;
		definitions: Record<string, AvatarAnimation>;
	};
}

export interface PaletteRamp {
	outline: string;
	shadow: string;
	base: string;
	highlight: string;
}

export interface PaletteGroup {
	reference: PaletteRamp;
	options: Record<string, { ramp: PaletteRamp }>;
}

export interface AvatarPalette {
	palettes: Record<string, PaletteGroup>;
}

export interface ResolvedLayer {
	path: string;
	paletteGroup: string | null;
	paletteOption: string | null;
}
