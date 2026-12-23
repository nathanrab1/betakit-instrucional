import type Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import type { NightTime } from './nightTime';
import { Station, findItemArea, type StationRect, type StationState } from './station';
import { StationHighlight } from './stationHighlight';

/**
 * The day/night switch beside the entrance (`design/jardim/propostas/11-interruptor.png`, design 1): a white plate on
 * the wall's line with a purple rocker, painted into the tileset by `design/jardim/interruptor.py`, its rocker up in
 * tile 334 (day) and down in tile 335 (night). It is a station used from any side, from the garden or from inside the
 * house: "mudar para noite" turns night on (`NightTime`) and "mudar para dia" turns it off, and the tile follows.
 */
export const DAY_NIGHT_SWITCH_ITEM = 'day_night_switch';
const DAY_TILE = 334;
const NIGHT_TILE = 335;
/** In pixels from the tile's top, where the yellow marker's tip points: just above the plate. */
const MARKER_TOP = 2;

export function findDayNightSwitch(data: unknown): StationRect | null {
	return findItemArea(data, DAY_NIGHT_SWITCH_ITEM);
}

export class DayNightSwitch {
	readonly station: Station;
	/** The plate lightened as the rocker stands now: up by day, down at night. */
	private readonly glows: { day: StationHighlight; night: StationHighlight };
	private state: StationState = { near: false, busy: false };
	private readonly firstGid: number;

	constructor(
		scene: Phaser.Scene,
		private readonly map: Phaser.Tilemaps.Tilemap,
		private readonly area: StationRect,
		avatar: AvatarPresence,
		highlightDepth: number,
		private readonly night: NightTime,
		onChange: (state: StationState, night: boolean) => void,
	) {
		this.firstGid = map.getTileset('furniture')?.firstgid ?? 0;
		// Each lightened copy is taken from the tile as it looks in that position.
		const day = new StationHighlight(scene, map, area, highlightDepth, 'day-night-switch-day');
		this.putTile(NIGHT_TILE);
		const nightGlow = new StationHighlight(scene, map, area, highlightDepth, 'day-night-switch-night');
		this.putTile(DAY_TILE);
		this.glows = { day, night: nightGlow };

		for (const glow of [day, nightGlow]) {
			glow.placeMarker(area.x + area.width / 2, area.y + MARKER_TOP);
		}

		this.station = new Station(
			avatar,
			area,
			() => {
				this.night.setNight(!this.night.isNight);
				this.putTile(this.night.isNight ? NIGHT_TILE : DAY_TILE);
				this.light();
				onChange(this.state, this.night.isNight);
			},
			(state) => {
				this.state = state;
				this.light();
				onChange(state, this.night.isNight);
			},
			'around',
		);
	}

	get highlights(): StationHighlight[] {
		return [this.glows.day, this.glows.night];
	}

	update(rivals: readonly Station[] = []): void {
		this.station.update(rivals);
	}

	destroy(): void {
		this.station.destroy();
	}

	private light(): void {
		const night = this.night.isNight;
		this.glows.day.setActive(this.state.near && !night);
		this.glows.night.setActive(this.state.near && night);
	}

	private putTile(tile: number): void {
		this.map.putTileAt(this.firstGid + tile, Math.floor(this.area.x / this.map.tileWidth), Math.floor(this.area.y / this.map.tileHeight), true, 'Furniture');
	}
}
