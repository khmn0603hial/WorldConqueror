import type { ConstructionContext, ConstructionState } from '../types/construction';
import { restoreConstruction } from '../engine/construction/persistence';

export function readConstructionSave(
  context: ConstructionContext,
  key: string,
  previous?: string | string[],
) {
  try {
    const hashes = Array.isArray(previous) ? previous : previous ? [previous] : [];
    const raw = [key, ...hashes.map((hash) => 'iron-and-ink:construction:v1:' + hash)]
      .map((id) => localStorage.getItem(id))
      .find((value) => value !== null);
    if (!raw) return;
    const state = restoreConstruction(raw, context),
      data = JSON.parse(raw);
    const elapsedHours =
      Number.isFinite(data.elapsedHours) && data.elapsedHours >= 0 && data.elapsedHours < 6
        ? data.elapsedHours
        : 0;
    return { state, elapsedHours, speed: [1, 2, 3, 4, 5].includes(data.speed) ? data.speed : 3 };
  } catch {
    // Corrupt or unavailable storage still allows a fresh game.
    return undefined;
  }
}

export function writeConstructionSave(
  key: string,
  state: ConstructionState,
  elapsedHours: number,
  speed: number,
  allocation: number,
) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...state, elapsedHours, speed, allocation }));
  } catch {
    // Storage can be disabled.
  }
}
