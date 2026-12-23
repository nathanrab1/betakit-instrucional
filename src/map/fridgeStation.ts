import Phaser from 'phaser';
import { BADGES } from '../badges/badges';
import { earnedBadges, onBadgesEarned } from '../badges/badgeStore';
import type { AvatarPresence } from './avatarPresence';
import { Station, type StationRect, type StationState } from './station';

/**
 * The Copa's fridge, at the end of the counter: its door carries the participant's badges as magnets. It is a station:
 * "ver a geladeira" keeps the avatar still and opens the door up close (`/geladeira/`) in a dialog; closing the dialog
 * lets the avatar walk again (`close`). Its top door shows a pixel for each badge earned, in the magnet's main colour, in
 * the order of the door up close: five across, four down.
 */
export const FRIDGE_ITEM = 'fridge';
/** In pixels from the fridge's top, the line through its base, on the counter's line: an avatar whose feet are above it is behind. */
export const FRIDGE_BASE = 60;
/** In pixels from the fridge's top, where the yellow marker's tip points: just above it. */
export const FRIDGE_MARKER_TOP = 2;
/** On the top door, from the fridge's top-left corner: the first badge's pixel, and the step between two. */
const BADGE_DOTS = { x: 7, y: 8, step: 3, columns: 5 };

export class FridgeStation {
	readonly station: Station;
	private readonly dots: Phaser.GameObjects.Graphics;
	private readonly stopListening: () => void;

	constructor(
		scene: Phaser.Scene,
		private readonly avatar: AvatarPresence,
		private readonly area: StationRect,
		onChange: (state: StationState) => void,
	) {
		this.dots = scene.add.graphics();
		this.drawDots();
		// A badge earned on the map or in a game in one of its dialogs shows on the door at once.
		this.stopListening = onBadgesEarned(() => this.drawDots());
		this.station = new Station(
			avatar,
			area,
			() => {
				this.station.setBusy(true);
				avatar.suspend();
			},
			onChange,
		);
	}

	/** The door's dialog closed: the avatar can walk again. */
	close(): void {
		if (!this.station.isBusy) {
			return;
		}

		this.station.setBusy(false);
		this.avatar.resume();
	}

	/** Puts the badges' pixels above the fridge's image and its glow, as they are sorted against the avatar. */
	setDepth(depth: number): void {
		this.dots.setDepth(depth + 0.003);
	}

	update(rivals: readonly Station[] = []): void {
		this.station.update(rivals);
	}

	destroy(): void {
		this.stopListening();
		this.dots.destroy();
		this.station.destroy();
	}

	private drawDots(): void {
		const earned = earnedBadges();
		this.dots.clear();

		BADGES.forEach((badge, index) => {
			if (!earned.has(badge.id)) {
				return;
			}

			const x = this.area.x + BADGE_DOTS.x + (index % BADGE_DOTS.columns) * BADGE_DOTS.step;
			const y = this.area.y + BADGE_DOTS.y + Math.floor(index / BADGE_DOTS.columns) * BADGE_DOTS.step;
			this.dots.fillStyle(Phaser.Display.Color.HexStringToColor(badge.color).color, 1);
			this.dots.fillRect(x, y, 1, 1);
		});
	}
}
