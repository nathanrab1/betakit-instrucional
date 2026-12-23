import type { AvatarPresence } from './avatarPresence';
import { Station, findItemArea, type StationRect, type StationState } from './station';

/**
 * The garden telescope beside the laser room (`design/jardim/propostas/9-telescopio-tripe.png`, variant A without the
 * strap): a blue tube with a purple mouth pointing at the sky on a wooden tripod, its eyepiece on the left, painted
 * into the tileset by `design/jardim/telescopio.py`.
 *
 * It is a station used from any side: "olhar no telescópio" keeps the avatar still and opens the constellation game
 * (`/telescopio/`) in a dialog; closing the dialog lets the avatar walk again (`close`). It only works at night (the
 * day/night switch): by day it is scenery, with no light and no button.
 */
export const GARDEN_TELESCOPE_ITEM = 'garden_telescope';
/** In pixels from the telescope's top tile, the line through the tripod's feet: an avatar whose feet are above it is behind. */
export const TELESCOPE_BASE = 60;
/** In pixels from the top tile's top, where the yellow marker's tip points: just above the tube's mouth. */
export const TELESCOPE_MARKER_TOP = 6;

export function findGardenTelescope(data: unknown): StationRect | null {
	return findItemArea(data, GARDEN_TELESCOPE_ITEM);
}

export class GardenTelescope {
	readonly station: Station;

	constructor(
		private readonly avatar: AvatarPresence,
		area: StationRect,
		onChange: (state: StationState) => void,
	) {
		this.station = new Station(
			avatar,
			area,
			() => {
				this.station.setBusy(true);
				avatar.suspend();
			},
			onChange,
			'around',
		);
	}

	/** The game's dialog closed: the avatar can walk again. */
	close(): void {
		if (!this.station.isBusy) {
			return;
		}

		this.station.setBusy(false);
		this.avatar.resume();
	}

	/** `night` false: the telescope does not count as near, so it neither lights up nor offers its button. */
	update(rivals: readonly Station[] = [], night = true): void {
		this.station.update(rivals, night);
	}

	destroy(): void {
		this.station.destroy();
	}
}
