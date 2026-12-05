import type { ConstructionState } from '../types/construction';
import type { EconomyPoint } from '../types/economy';

export const ECONOMY_HISTORY_DAYS = 365;

export function economyPoint(state: ConstructionState, id: string): EconomyPoint {
  const nation = state.nations[id];
  return {
    day: Math.floor(state.tick / 4),
    unemployment: nation?.unemployment ?? 0,
    treasury: state.resources?.nations[id]?.treasury ?? 0,
    civilian: nation?.buildingCounts.CIVILIAN_COMPLEX ?? 0,
    military: nation?.buildingCounts.MILITARY_ARSENAL ?? 0,
  };
}

export function recordEconomicHistory(state: ConstructionState, id: string) {
  const economy = state.economy?.[id];
  if (!economy) return state;
  const point = economyPoint(state, id);
  const history = (economy.history ?? []).filter(
    (entry) => entry.day < point.day && entry.day > point.day - ECONOMY_HISTORY_DAYS,
  );
  return { ...state, economy: { ...state.economy, [id]: { ...economy, history: [...history, point] } } };
}

export function restoreEconomicHistory(raw: unknown, day: number) {
  if (!Array.isArray(raw)) return undefined;
  const valid = (value: unknown, max: number): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
  const points = new Map<number, EconomyPoint>();
  for (const point of raw.slice(-ECONOMY_HISTORY_DAYS)) {
    if (
      !point ||
      !valid(point.day, day) ||
      !Number.isInteger(point.day) ||
      point.day <= day - ECONOMY_HISTORY_DAYS ||
      !valid(point.unemployment, 100) ||
      !valid(point.treasury, 1e9) ||
      !valid(point.civilian, 1e6) ||
      !valid(point.military, 1e6)
    )
      continue;
    points.set(point.day, point);
  }
  return [...points.values()].sort((a, b) => a.day - b.day);
}
