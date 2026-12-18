import { composeAvatar } from './compose';
import { readAvatarSession } from './session';
import type { AvatarConfig, AvatarManifest, AvatarPalette } from './types';
import { defaultConfig, validateConfig, validateManifest, validatePalette } from './validate';
import { publicUrl } from '../lib/publicUrl';

export type ParticipantAvatar = {
	manifest: AvatarManifest;
	palette: AvatarPalette;
	config: AvatarConfig;
	sheet: HTMLCanvasElement;
	/** Resolves a sprite path from the manifest, to compose the sheet again (as with the knit top worn from the mannequin). */
	assetUrl: (relativePath: string) => string;
};

function assetUrl(relativePath: string): string {
	const manifestUrl = new URL(publicUrl('avatars/manifest.json'), window.location.href);
	return new URL(relativePath, manifestUrl).href;
}

/** Load the session avatar, or the manifest default when the session is missing or invalid. */
export async function loadParticipantAvatar(): Promise<ParticipantAvatar> {
	const manifestUrl = publicUrl('avatars/manifest.json');
	const manifestResponse = await fetch(manifestUrl);

	if (!manifestResponse.ok) {
		throw new Error(`Manifest request failed with ${manifestResponse.status}.`);
	}

	const manifest = validateManifest(await manifestResponse.json());
	const paletteUrl = new URL(manifest.paletteFile ?? 'palette.json', new URL(manifestUrl, window.location.href));
	const paletteResponse = await fetch(paletteUrl);

	if (!paletteResponse.ok) {
		throw new Error(`Palette request failed with ${paletteResponse.status}.`);
	}

	const palette = validatePalette(await paletteResponse.json());
	const config = readAvatarSession(manifest, palette) ?? defaultConfig(manifest);
	validateConfig(manifest, palette, config);
	const sheet = await composeAvatar(manifest, palette, config, assetUrl);

	return { manifest, palette, config, sheet, assetUrl };
}
