import Phaser from 'phaser';
import type { AvatarPresence } from './avatarPresence';
import { Station, findItemTile, type StationRect, type StationState } from './station';

/** Value of the `item` tile property that marks the coffee machine in the Tiled furniture tileset. */
export const COFFEE_MACHINE_ITEM = 'coffee_machine';

/**
 * How long drinking a coffee lasts. While it runs the station reports `busy`, and the page plays the big cup
 * animation over the map (`src/map/coffeeCup.ts`).
 */
export const COFFEE_MS = 3200;

export function findCoffeeMachine(data: unknown): StationRect | null {
	return findItemTile(data, COFFEE_MACHINE_ITEM);
}

/** The coffee machine on the Copa counter. Its station offers "tomar um café", which lasts `COFFEE_MS`. */
export class CoffeeStation {
	readonly station: Station;
	private timer: Phaser.Time.TimerEvent | undefined;
	private removed = false;

	constructor(
		private readonly scene: Phaser.Scene,
		machine: StationRect,
		avatar: AvatarPresence,
		onChange: (state: StationState) => void,
	) {
		this.station = new Station(avatar, machine, () => this.drink(), onChange);
		scene.events.once('shutdown', () => {
			this.destroy();
		});
	}

	update(rivals: readonly Station[] = []): void {
		if (!this.removed) {
			this.station.update(rivals);
		}
	}

	destroy(): void {
		if (this.removed) {
			return;
		}

		this.removed = true;
		this.station.destroy();
		this.timer?.remove(false);
	}

	private drink(): void {
		this.station.setBusy(true);
		this.timer = this.scene.time.delayedCall(COFFEE_MS, () => {
			this.timer = undefined;
			this.station.setBusy(false);
		});
	}
}
