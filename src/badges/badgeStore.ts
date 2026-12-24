/**
 * What the participant has done toward the fridge's badges, kept in this browser's localStorage so the magnets stay on
 * the door, like the paintings, the beat and the constellations: the parts marked, and the badges they complete. Games
 * shown in the map's dialogs mark parts from their own frame; the map hears it through the `storage` event, and its own
 * marks through `BADGE_EVENT`. A missing or broken record counts as nothing done, and a browser that refuses storage only
 * loses the keeping.
 */
import { BADGES, type Badge, type BadgePart } from './badges';

const KEY = 'betakit.badges.v1';
/** Sent on the window when a mark in this page completes badges; `detail` is their ids. */
export const BADGE_EVENT = 'betakit:badges';

type Stored = { version: 1; parts: BadgePart[] };

const PARTS = new Set<string>(BADGES.flatMap((badge) => badge.parts));

export function readParts(): Set<BadgePart> {
	try {
		const raw = localStorage.getItem(KEY);
		const stored = raw ? (JSON.parse(raw) as Partial<Stored>) : null;

		if (stored?.version !== 1 || !Array.isArray(stored.parts)) {
			return new Set();
		}

		return new Set(stored.parts.filter((part): part is BadgePart => typeof part === 'string' && PARTS.has(part)));
	} catch {
		return new Set();
	}
}

/** The ids of the badges whose parts are all done. */
export function earnedBadges(parts: Set<BadgePart> = readParts()): Set<string> {
	return new Set(BADGES.filter((badge) => badge.parts.every((part) => parts.has(part))).map((badge) => badge.id));
}

/** Marks a part done; returns the badges it completes, if any, and tells this page about them. */
export function markPart(part: BadgePart): Badge[] {
	const parts = readParts();

	if (parts.has(part)) {
		return [];
	}

	const before = earnedBadges(parts);
	parts.add(part);
	const stored: Stored = { version: 1, parts: [...parts] };

	try {
		localStorage.setItem(KEY, JSON.stringify(stored));
	} catch {
		// Storage refused: the badge is not kept.
		return [];
	}

	const after = earnedBadges(parts);
	const earned = BADGES.filter((badge) => after.has(badge.id) && !before.has(badge.id));

	if (earned.length > 0) {
		const detail = earned.map((badge) => badge.id);
		window.dispatchEvent(new CustomEvent(BADGE_EVENT, { detail }));

		// A game in one of the map's dialogs tells the map itself: the `storage` event does not always reach the page
		// around a frame (phone browsers miss it), and the map's notice must show for every badge.
		try {
			if (window.parent !== window) {
				window.parent.dispatchEvent(new (window.parent as Window & typeof globalThis).CustomEvent(BADGE_EVENT, { detail }));
			}
		} catch {
			// A parent from another site: it hears the `storage` event, if anything.
		}
	}

	return earned;
}

/**
 * Calls `listener` with the badges earned from now on, in this page or in another of this site, such as a game in one of
 * the map's dialogs. Returns a function that stops listening.
 */
export function onBadgesEarned(listener: (badges: Badge[]) => void): () => void {
	let known = earnedBadges();

	const check = () => {
		const now = earnedBadges();
		const earned = BADGES.filter((badge) => now.has(badge.id) && !known.has(badge.id));
		known = now;

		if (earned.length > 0) {
			listener(earned);
		}
	};

	const onStorage = (event: StorageEvent) => {
		if (event.key === KEY || event.key === null) {
			check();
		}
	};

	// A last check whenever the page comes back into view or gets focus back from a frame, for a missed event.
	const onVisible = () => {
		if (document.visibilityState === 'visible') {
			check();
		}
	};

	window.addEventListener(BADGE_EVENT, check);
	window.addEventListener('storage', onStorage);
	window.addEventListener('focus', check);
	document.addEventListener('visibilitychange', onVisible);
	return () => {
		window.removeEventListener(BADGE_EVENT, check);
		window.removeEventListener('storage', onStorage);
		window.removeEventListener('focus', check);
		document.removeEventListener('visibilitychange', onVisible);
	};
}
